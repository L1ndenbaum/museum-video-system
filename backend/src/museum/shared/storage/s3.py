from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Protocol

import aioboto3
from aiobotocore.config import AioConfig
from stellarmesh_objectstorage import (
    AsyncClient,
    ClientConfig,
    CompletedPart,
    InvalidRequestError,
    NotFoundError,
    StorageError,
)

from museum.shared.storage.config import StorageConfig
from museum.shared.storage.errors import (
    InvalidPartsError,
    ObjectNotFoundError,
    StorageUnavailableError,
)
from museum.shared.storage.parts import StoredPart, list_parts

if TYPE_CHECKING:
    from types_aiobotocore_s3 import S3Client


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
    async def download(self, key: str, version: str, path: Path) -> None: ...
    async def put_preview(self, key: str, path: Path) -> str: ...
    async def playback_url(self, key: str, version: str) -> str: ...

    async def begin(self, key: str, content_type: str) -> str: ...
    async def sign_part(self, key: str, upload_id: str, number: int, ttl: int) -> UploadTicket: ...
    async def parts(self, key: str, upload_id: str) -> list[StoredPart]: ...
    async def merge(self, key: str, upload_id: str, parts: list[StoredPart]) -> None: ...
    async def abort(self, key: str, upload_id: str) -> None: ...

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
    async with (
        AsyncClient(config, session=session) as client,
        session.client(
            "s3",
            region_name=settings.region,
            endpoint_url=settings.endpoint,
            config=AioConfig(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                connect_timeout=5,
                read_timeout=15,
            ),
        ) as part_reader,
    ):
        yield S3Storage(client, part_reader, settings.bucket)


class S3Storage:
    def __init__(self, client: AsyncClient, part_reader: "S3Client", bucket: str) -> None:
        self.client = client
        self.part_reader = part_reader
        self.bucket = bucket

    async def download(self, key: str, version: str, path: Path) -> None:
        try:
            await self.client.download_file(key, path, version_id=version)
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def put_preview(self, key: str, path: Path) -> str:
        try:
            result = await self.client.upload_file(key, path, content_type="video/mp4")
        except StorageError as exc:
            raise StorageUnavailableError from exc
        if not result.version_id or result.version_id == "null":
            raise StorageUnavailableError
        return result.version_id

    async def playback_url(self, key: str, version: str) -> str:
        try:
            return (await self.client.presign_get(key, version_id=version, expires_in=3600)).url
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def begin(self, key: str, content_type: str) -> str:
        try:
            return (await self.client.create_multipart(key, content_type=content_type)).upload_id
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def sign_part(self, key: str, upload_id: str, number: int, ttl: int) -> UploadTicket:
        try:
            request = await self.client.presign_part(key, upload_id, number, expires_in=ttl)
            return UploadTicket(request.url, dict(request.headers), request.expires_at)
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def parts(self, key: str, upload_id: str) -> list[StoredPart]:
        return await list_parts(self.part_reader, self.bucket, key, upload_id)

    async def merge(self, key: str, upload_id: str, parts: list[StoredPart]) -> None:
        try:
            await self.client.complete_multipart(
                key, upload_id, [CompletedPart(p.number, p.etag) for p in parts]
            )
        except InvalidRequestError as exc:
            raise InvalidPartsError from exc
        except NotFoundError as exc:
            raise ObjectNotFoundError from exc
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def abort(self, key: str, upload_id: str) -> None:
        try:
            await self.client.abort_multipart(key, upload_id)
        except NotFoundError:
            pass
        except StorageError as exc:
            raise StorageUnavailableError from exc

    async def presign(
        self, key: str, content_type: str, size: int, *, expires_in: int
    ) -> UploadTicket:
        try:
            request = await self.client.presign_put(
                key, content_type=content_type, size=size, expires_in=expires_in
            )
        except StorageError as exc:
            raise StorageUnavailableError from exc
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
            raise ObjectNotFoundError from exc
        except StorageError as exc:
            raise StorageUnavailableError from exc
        return ObjectInfo(obj.size, obj.content_type or "", obj.version_id)

    async def ready(self) -> None:
        try:
            await self.client.check()
        except StorageError as exc:
            raise StorageUnavailableError from exc
