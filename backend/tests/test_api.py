import asyncio
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from dishka import Provider, Scope, make_async_container, provide
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from museum.api.contracts import AppError
from museum.app import SettingsProvider, create_app
from museum.config import Settings
from museum.db import Base, create_engine
from museum.providers import AppProvider
from museum.storage.s3 import ObjectInfo, ObjectStorage, UploadTicket
from museum.videos.models import Video


class FakeStorage:
    info = ObjectInfo(42, "video/mp4", "version-one")
    exists = False
    inspections = 0

    async def presign(self, key: str, content_type: str, size: int) -> UploadTicket:
        return UploadTicket(
            f"http://storage.test/museum-media/{key}?signature=example",
            {"Content-Type": content_type},
            datetime.now(UTC) + timedelta(hours=1),
        )

    async def inspect(self, key: str) -> ObjectInfo:
        self.inspections += 1
        if not self.exists:
            raise AppError("UPLOAD_NOT_FOUND", "对象尚未上传完成", 409)
        return self.info

    async def ready(self) -> None:
        pass


@pytest.fixture
def api(tmp_path) -> Iterator[tuple[TestClient, FakeStorage, Settings]]:
    settings = Settings(
        database_url=SecretStr(f"sqlite+aiosqlite:///{tmp_path / 'test.db'}"),
        upload_max_bytes=100,
    )
    storage = FakeStorage()

    class TestProvider(Provider):
        @provide(scope=Scope.APP, override=True)
        def object_storage(self) -> ObjectStorage:
            return storage

    async def prepare() -> None:
        engine = create_engine(settings)
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        await engine.dispose()

    asyncio.run(prepare())
    container = make_async_container(
        SettingsProvider(), AppProvider(), TestProvider(), context={Settings: settings}
    )
    with TestClient(create_app(settings, container), raise_server_exceptions=False) as client:
        yield client, storage, settings


def create_upload(client: TestClient, **overrides):
    return client.post(
        "/api/v1/uploads/create",
        json={"filename": "展品.mp4", "content_type": "video/mp4", "size_bytes": 42, **overrides},
    )


def test_upload_confirm_and_retry(api):
    client, storage, _ = api
    created = create_upload(client)
    assert created.status_code == 200
    assert set(created.json()) == {"code", "message", "data"}
    assert created.json()["code"] == "SUCCESS"
    session = created.json()["data"]
    assert session["upload_url"].startswith("http://storage.test/")
    body = {"video_id": session["video_id"]}
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 0
    missing = client.post("/api/v1/uploads/complete", json=body)
    assert missing.status_code == 409
    assert missing.json()["code"] == "UPLOAD_NOT_FOUND"
    storage.exists = True
    completed = client.post("/api/v1/uploads/complete", json=body)
    assert completed.status_code == 200
    assert completed.json()["data"]["status"] == "uploaded"
    storage.info = ObjectInfo(42, "video/mp4", "version-two")
    retried = client.post("/api/v1/uploads/complete", json=body)
    retried_data = retried.json()["data"]
    completed_data = completed.json()["data"]
    # SQLite 测试适配器不保留时区；比较同一时刻，PostgreSQL 集成验收比较原始响应。
    assert datetime.fromisoformat(retried_data.pop("uploaded_at")).replace(
        tzinfo=UTC
    ) == datetime.fromisoformat(completed_data.pop("uploaded_at")).replace(tzinfo=UTC)
    assert retried_data == completed_data
    assert storage.inspections == 2
    listed = client.post("/api/v1/videos/list", json={}).json()["data"]
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == session["video_id"]
    assert "object_key" not in listed["items"][0]


@pytest.mark.parametrize(
    ("overrides", "status", "code"),
    [
        ({"size_bytes": 101}, 413, "UPLOAD_TOO_LARGE"),
        ({"size_bytes": 0}, 422, "VALIDATION_ERROR"),
        ({"filename": "../secret.mp4"}, 422, "VALIDATION_ERROR"),
        ({"content_type": "text/plain"}, 422, "VALIDATION_ERROR"),
        ({"unknown": True}, 422, "VALIDATION_ERROR"),
    ],
)
def test_request_contract(api, overrides, status, code):
    response = create_upload(api[0], **overrides)
    assert response.status_code == status
    assert response.json() == {"code": code, "message": response.json()["message"], "data": None}


@pytest.mark.parametrize(
    ("info", "code"),
    [
        (ObjectInfo(41, "video/mp4", "v1"), "UPLOAD_MISMATCH"),
        (ObjectInfo(42, "text/plain", "v1"), "UPLOAD_MISMATCH"),
        (ObjectInfo(42, "video/mp4", None), "STORAGE_VERSIONING_REQUIRED"),
    ],
)
def test_confirmation_verifies_object(api, info, code):
    client, storage, _ = api
    storage.exists = True
    storage.info = info
    video_id = create_upload(client).json()["data"]["video_id"]
    response = client.post("/api/v1/uploads/complete", json={"video_id": video_id})
    assert response.json()["code"] == code
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 0


def test_expired_upload_and_unknown_video(api):
    client, storage, settings = api
    storage.exists = True
    video_id = create_upload(client).json()["data"]["video_id"]

    async def expire() -> None:
        engine = create_engine(settings)
        async with AsyncSession(engine) as session:
            video = await session.scalar(select(Video))
            video.expires_at = datetime.now(UTC) - timedelta(seconds=1)
            await session.commit()
        await engine.dispose()

    asyncio.run(expire())
    assert (
        client.post("/api/v1/uploads/complete", json={"video_id": video_id}).json()["code"]
        == "UPLOAD_EXPIRED"
    )
    response = client.post(
        "/api/v1/uploads/complete", json={"video_id": "00000000-0000-0000-0000-000000000000"}
    )
    assert response.status_code == 404


def test_openapi_and_error_envelope(api):
    client, _, _ = api
    schema = client.get("/api/openapi.json").json()
    operation = schema["paths"]["/api/v1/uploads/create"]["post"]
    assert operation["operationId"] == "createUpload"
    assert operation["responses"]["422"]["content"]["application/json"]["schema"]["$ref"].endswith(
        "/ErrorEnvelope"
    )
    response = client.get("/not-found")
    assert response.json() == {"code": "HTTP_404", "message": "请求无法处理", "data": None}
    assert client.get("/health/ready").status_code == 200
