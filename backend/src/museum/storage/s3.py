import asyncio
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from museum.api.contracts import AppError
from museum.config import Settings

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client


@dataclass(frozen=True)
class ObjectInfo:
    size: int
    content_type: str
    version: str | None


class ObjectStorage(Protocol):
    async def presign(self, key: str, content_type: str, size: int) -> str: ...

    async def inspect(self, key: str) -> ObjectInfo: ...

    async def ready(self) -> None: ...


def s3_client(settings: Settings, endpoint: str) -> "S3Client":
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.storage_access_key.get_secret_value(),
        aws_secret_access_key=settings.storage_secret_key.get_secret_value(),
        region_name=settings.storage_region,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
            connect_timeout=5,
            read_timeout=15,
            retries={"max_attempts": 2, "mode": "standard"},
        ),
    )


class S3Storage:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = s3_client(settings, settings.storage_endpoint)
        # 签名使用公网 origin；内部校验使用容器地址，不能签名后替换 URL。
        self.signer = s3_client(settings, settings.storage_public_endpoint)

    def close(self) -> None:
        self.client.close()
        self.signer.close()

    async def presign(self, key: str, content_type: str, size: int) -> str:
        return await asyncio.to_thread(
            self.signer.generate_presigned_url,
            "put_object",
            Params={
                "Bucket": self.settings.storage_bucket,
                "Key": key,
                "ContentType": content_type,
                "ContentLength": size,
            },
            ExpiresIn=self.settings.upload_expiry_seconds,
        )

    async def inspect(self, key: str) -> ObjectInfo:
        try:
            obj = await asyncio.to_thread(
                self.client.head_object, Bucket=self.settings.storage_bucket, Key=key
            )
        except ClientError as exc:
            if exc.response["Error"].get("Code") in {"404", "NoSuchKey", "NotFound"}:
                raise AppError("UPLOAD_NOT_FOUND", "对象尚未上传完成", 409) from exc
            raise AppError("STORAGE_UNAVAILABLE", "对象存储暂不可用", 503) from exc
        except BotoCoreError as exc:
            raise AppError("STORAGE_UNAVAILABLE", "对象存储暂不可用", 503) from exc
        return ObjectInfo(obj["ContentLength"], obj.get("ContentType", ""), obj.get("VersionId"))

    async def ready(self) -> None:
        await asyncio.to_thread(self.client.head_bucket, Bucket=self.settings.storage_bucket)
