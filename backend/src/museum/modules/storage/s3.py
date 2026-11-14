from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

import aioboto3
from stellarmesh_objectstorage import AsyncClient, ClientConfig, NotFoundError, StorageError

from museum.modules.storage.config import StorageConfig
from museum.shared.http.contracts import AppError


@dataclass(frozen=True)
class ObjectInfo:
    size: int
    content_type: str
    version: str | None


@dataclass(frozen=True, repr=False)
class UploadTicket:
    url: str
    headers: dict[str, str]
    expires_at: datetime


class ObjectStorage(Protocol):
    async def presign(
        self, key: str, content_type: str, size: int, *, expires_in: int
    ) -> UploadTicket: ...

    async def inspect(self, key: str) -> ObjectInfo: ...

    async def ready(self) -> None: ...


@asynccontextmanager
async def open_storage(settings: StorageConfig) -> AsyncIterator[ObjectStorage]:
    config = ClientConfig(
        bucket=settings.bucket,
        region=settings.region,
        endpoint=settings.endpoint,
        presign_endpoint=settings.public_endpoint,
        use_path_style=True,
        connect_timeout=5,
        read_timeout=15,
        max_attempts=3,
    )
    session = aioboto3.Session(
        aws_access_key_id=settings.access_key.get_secret_value(),
        aws_secret_access_key=settings.secret_key.get_secret_value(),
    )
    # SDK 持有内部请求和公网签名两套连接；在同一事件循环内打开、复用并关闭。
    async with AsyncClient(config, session=session) as client:
        yield S3Storage(client)


class S3Storage:
    def __init__(self, client: AsyncClient) -> None:
        self.client = client

    async def presign(
        self, key: str, content_type: str, size: int, *, expires_in: int
    ) -> UploadTicket:
        try:
            request = await self.client.presign_put(
                key, content_type=content_type, size=size, expires_in=expires_in
            )
        except StorageError as exc:
            raise AppError("STORAGE_UNAVAILABLE", "对象存储暂不可用", 503) from exc
        # Content-Length 仍参与 SDK 签名，但由浏览器根据 File 请求体生成，不能交给 JS 设置。
        headers = {
            name: value
            for name, value in request.headers.items()
            if name.lower() != "content-length"
        }
        return UploadTicket(request.url, headers, request.expires_at)

    async def inspect(self, key: str) -> ObjectInfo:
        try:
            obj = await self.client.stat(key)
        except NotFoundError as exc:
            raise AppError("UPLOAD_NOT_FOUND", "对象尚未上传完成", 409) from exc
        except StorageError as exc:
            raise AppError("STORAGE_UNAVAILABLE", "对象存储暂不可用", 503) from exc
        return ObjectInfo(obj.size, obj.content_type or "", obj.version_id)

    async def ready(self) -> None:
        try:
            await self.client.check()
        except StorageError as exc:
            raise AppError("STORAGE_UNAVAILABLE", "对象存储暂不可用", 503) from exc
