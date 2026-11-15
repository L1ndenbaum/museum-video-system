import asyncio
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
from dishka import Provider, Scope, make_async_container, provide
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession
from uuid6 import uuid7

from museum.app import create_app
from museum.modules.videos.models import Video
from museum.providers import AppProvider, SettingsProvider
from museum.shared.config.settings import Settings
from museum.shared.db.db import Base, DatabaseProvider, open_engine
from museum.shared.storage.errors import ObjectNotFoundError, StorageUnavailableError
from museum.shared.storage.parts import StoredPart
from museum.shared.storage.s3 import ObjectInfo, ObjectStorage, UploadTicket


class FakeStorage:
    def __init__(self) -> None:
        self.inspect = AsyncMock(side_effect=ObjectNotFoundError)

    async def presign(
        self, key: str, content_type: str, size: int, *, expires_in: int
    ) -> UploadTicket:
        return UploadTicket(
            f"http://storage.test/museum-media/{key}?signature=example",
            {"Content-Type": content_type},
            datetime.now(UTC) + timedelta(seconds=expires_in),
        )

    async def ready(self) -> None:
        pass


@pytest.fixture
def api(tmp_path, monkeypatch) -> Iterator[tuple[TestClient, FakeStorage, Settings]]:
    monkeypatch.setenv("MUSEUM_DATABASE_URL", f"sqlite+aiosqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setenv("MUSEUM_UPLOAD_MAX_BYTES", "100")
    settings = Settings()
    storage = FakeStorage()

    class TestProvider(Provider):
        @provide(scope=Scope.APP, override=True)
        def object_storage(self) -> ObjectStorage:
            return storage

        @provide(scope=Scope.APP, override=True)
        async def database_engine(self) -> AsyncIterator[AsyncEngine]:
            async with open_engine(settings.database) as engine:
                # SQLite 只用于隔离 HTTP 契约用例；生产路径使用 PostgreSQL 18 内置函数。
                @event.listens_for(engine.sync_engine, "connect")
                def register_uuidv7(connection, _record):
                    connection.create_function("uuidv7", 0, lambda: uuid7().hex)

                async with engine.begin() as connection:
                    await connection.run_sync(Base.metadata.create_all)
                yield engine

    container = make_async_container(
        SettingsProvider(),
        DatabaseProvider(),
        AppProvider(),
        TestProvider(),
        context={Settings: settings},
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
    assert UUID(session["video_id"]).version == 7
    assert session["upload_url"].startswith(
        f"http://storage.test/museum-media/videos/{session['video_id']}/source?"
    )
    body = {"video_id": session["video_id"]}
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 0
    missing = client.post("/api/v1/uploads/complete", json=body)
    assert missing.status_code == 409
    assert missing.json() == {
        "code": "UPLOAD_NOT_FOUND",
        "message": "对象尚未上传完成",
        "data": None,
    }
    storage.inspect.side_effect = None
    storage.inspect.return_value = ObjectInfo(42, "video/mp4", "version-one")
    completed = client.post("/api/v1/uploads/complete", json=body)
    assert completed.status_code == 200
    assert completed.json()["data"]["status"] == "uploaded"
    storage.inspect.return_value = ObjectInfo(42, "video/mp4", "version-two")
    retried = client.post("/api/v1/uploads/complete", json=body)
    retried_data = retried.json()["data"]
    completed_data = completed.json()["data"]
    # SQLite 测试适配器不保留时区；比较同一时刻，PostgreSQL 集成验收比较原始响应。
    assert datetime.fromisoformat(retried_data.pop("uploaded_at")).replace(
        tzinfo=UTC
    ) == datetime.fromisoformat(completed_data.pop("uploaded_at")).replace(tzinfo=UTC)
    assert retried_data == completed_data
    assert storage.inspect.await_count == 2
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
    storage.inspect.side_effect = None
    storage.inspect.return_value = info
    video_id = create_upload(client).json()["data"]["video_id"]
    response = client.post("/api/v1/uploads/complete", json={"video_id": video_id})
    assert response.json()["code"] == code
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 0


def test_confirmation_reports_storage_outage(api):
    client, storage, _ = api
    video_id = create_upload(client).json()["data"]["video_id"]
    storage.inspect.side_effect = StorageUnavailableError
    response = client.post("/api/v1/uploads/complete", json={"video_id": video_id})
    assert response.status_code == 503
    assert response.json() == {
        "code": "STORAGE_UNAVAILABLE",
        "message": "对象存储暂不可用",
        "data": None,
    }


def test_expired_upload_and_unknown_video(api):
    client, _, settings = api
    video_id = create_upload(client).json()["data"]["video_id"]

    async def expire() -> None:
        async with open_engine(settings.database) as engine, AsyncSession(engine) as session:
            video = await session.scalar(select(Video))
            video.expires_at = datetime.now(UTC) - timedelta(seconds=1)
            await session.commit()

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


def test_multipart_rejects_a_stale_account_before_allocating_storage(api):
    client, storage, _ = api
    storage.begin = AsyncMock()
    response = client.post(
        "/api/v1/uploads/multipart/start",
        headers={"X-User-ID": str(uuid4())},
        json={
            "request_id": str(uuid4()),
            "filename": "clip.mp4",
            "content_type": "video/mp4",
            "size_bytes": 42,
        },
    )
    assert response.status_code == 401
    assert response.json()["code"] == "ACCOUNT_NOT_FOUND"
    storage.begin.assert_not_awaited()


def test_multipart_recovers_merge_after_lost_storage_response(api):
    client, storage, _ = api
    account = client.post(
        "/api/v1/auth/register", json={"username": "uploader", "password": "test-password"}
    )
    headers = {"X-User-ID": account.json()["data"]["id"]}
    storage.begin = AsyncMock(return_value="upload-id")
    storage.parts = AsyncMock(side_effect=[[StoredPart(1, 42, '"etag"')], ObjectNotFoundError()])
    storage.merge = AsyncMock(side_effect=StorageUnavailableError)
    storage.inspect.side_effect = None
    storage.inspect.return_value = ObjectInfo(42, "video/mp4", "merged-version")
    declaration = {
        "request_id": str(uuid4()),
        "filename": "recover.mp4",
        "content_type": "video/mp4",
        "size_bytes": 42,
    }
    start = client.post("/api/v1/uploads/multipart/start", json=declaration, headers=headers)
    video_id = start.json()["data"]["video_id"]
    assert UUID(video_id).version == 7
    storage.begin.assert_awaited_once_with(f"videos/multipart/{video_id}/source", "video/mp4")
    body = {"video_id": video_id}
    uncertain = client.post("/api/v1/uploads/multipart/complete", json=body, headers=headers)
    assert uncertain.status_code == 503
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 0
    recovered = client.post("/api/v1/uploads/multipart/complete", json=body, headers=headers)
    assert recovered.json()["data"]["status"] == "uploaded"
    assert (
        client.post("/api/v1/videos/list", json={}).json()["data"]["items"][0]["analysis_status"]
        == "queued"
    )
    assert client.post("/api/v1/videos/list", json={}).json()["data"]["total"] == 1
    resumed = client.post("/api/v1/uploads/multipart/start", json=declaration, headers=headers)
    assert resumed.json()["data"]["video_id"] == video_id
    storage.merge.assert_awaited_once()


def test_question_without_session_is_rejected_before_model_setup(api):
    client, _, _ = api
    response = client.post(
        "/api/v1/qa/ask/stream", json={"question": "片段介绍了什么？", "turn_id": str(uuid7())}
    )
    assert response.status_code == 401
    assert response.json()["code"] == "SESSION_REQUIRED"


def test_question_without_key_reports_service_unavailable(api):
    client, _, settings = api
    settings.analysis.api_key = SecretStr("")
    response = client.post(
        "/api/v1/qa/ask/stream",
        headers={"X-User-ID": str(uuid4())},
        json={"question": "片段介绍了什么？", "turn_id": str(uuid7())},
    )
    assert response.status_code == 503
    assert response.json()["code"] == "ANALYSIS_NOT_CONFIGURED"
