from dataclasses import dataclass
from typing import TYPE_CHECKING

from botocore.exceptions import BotoCoreError, ClientError

from museum.shared.storage.errors import ObjectNotFoundError, StorageUnavailableError

if TYPE_CHECKING:
    from types_aiobotocore_s3 import S3Client


@dataclass(frozen=True)
class StoredPart:
    number: int
    size: int
    etag: str


async def list_parts(client: "S3Client", bucket: str, key: str, upload_id: str) -> list[StoredPart]:
    # 发布版 SDK 暂未暴露 ListParts。以存储端已接收的数据为准，可恢复响应丢失的 PUT。
    parts: list[StoredPart] = []
    try:
        pages = client.get_paginator("list_parts").paginate(
            Bucket=bucket, Key=key, UploadId=upload_id
        )
        async for page in pages:
            parts.extend(
                StoredPart(p["PartNumber"], p["Size"], p["ETag"]) for p in page.get("Parts", [])
            )
    except ClientError as exc:
        if exc.response["Error"].get("Code") == "NoSuchUpload":
            raise ObjectNotFoundError from exc
        raise StorageUnavailableError from exc
    except BotoCoreError as exc:
        raise StorageUnavailableError from exc
    return parts
