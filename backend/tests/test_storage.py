import asyncio
from datetime import UTC, datetime
from unittest.mock import AsyncMock
from urllib.parse import parse_qs, urlsplit

import pytest
from pydantic import ValidationError
from stellarmesh_objectstorage import (
    AsyncClient,
    ForbiddenError,
    NotFoundError,
    UnavailableError,
)
from stellarmesh_objectstorage import (
    ObjectInfo as SDKObjectInfo,
)

from museum.modules.storage.config import StorageConfig
from museum.modules.storage.s3 import S3Storage, open_storage
from museum.modules.videos.config import UploadConfig
from museum.shared.http.contracts import AppError


def test_sdk_presign_uses_public_endpoint_and_browser_safe_headers():
    async def run():
        settings = StorageConfig(
            endpoint="http://storage.internal:9000",
            public_endpoint="https://objects.example.test",
        )
        before = datetime.now(UTC)
        async with open_storage(settings) as storage:
            ticket = await storage.presign("videos/资料/source", "video/mp4", 42, expires_in=600)
            parsed = urlsplit(ticket.url)
            query = parse_qs(parsed.query)
            assert parsed.netloc == "objects.example.test"
            assert parsed.path.startswith("/museum-media/videos/")
            assert query["X-Amz-Expires"] == ["600"]
            assert set(query["X-Amz-SignedHeaders"][0].split(";")) == {
                "host",
                "content-type",
                "content-length",
            }
            assert ticket.headers == {"Content-Type": "video/mp4"}
            assert 599 <= (ticket.expires_at - before).total_seconds() <= 605
        with pytest.raises(AppError) as error:
            await storage.presign("videos/after-close/source", "video/mp4", 42, expires_in=600)
        assert error.value.code == "STORAGE_UNAVAILABLE"

    asyncio.run(run())


def test_sdk_metadata_preserves_confirmed_version():
    async def run():
        client = AsyncMock(spec=AsyncClient)
        client.stat.return_value = SDKObjectInfo(
            key="videos/id/source", size=42, content_type="video/mp4", version_id="stored-version"
        )
        info = await S3Storage(client).inspect("videos/id/source")
        assert (info.size, info.content_type, info.version) == (42, "video/mp4", "stored-version")

    asyncio.run(run())


@pytest.mark.parametrize(
    ("exception", "code", "status"),
    [
        (NotFoundError(), "UPLOAD_NOT_FOUND", 409),
        (ForbiddenError(), "STORAGE_UNAVAILABLE", 503),
        (UnavailableError(), "STORAGE_UNAVAILABLE", 503),
    ],
)
def test_sdk_errors_keep_business_contract(exception, code, status):
    async def run():
        client = AsyncMock(spec=AsyncClient)
        client.stat.side_effect = exception
        with pytest.raises(AppError) as error:
            await S3Storage(client).inspect("videos/id/source")
        assert (error.value.code, error.value.status) == (code, status)

    asyncio.run(run())


def test_sdk_cancellation_is_not_converted_to_business_error():
    async def run():
        client = AsyncMock(spec=AsyncClient)
        client.stat.side_effect = asyncio.CancelledError
        with pytest.raises(asyncio.CancelledError):
            await S3Storage(client).inspect("videos/id/source")

    asyncio.run(run())


@pytest.mark.parametrize("ttl", [59, 3601])
def test_settings_reject_ttl_outside_sdk_contract(ttl):
    with pytest.raises(ValidationError):
        UploadConfig(expiry_seconds=ttl)
