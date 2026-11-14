import logging
from typing import TYPE_CHECKING

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from museum.shared.config.settings import Settings
from museum.shared.logging.setup import configure_logging
from museum.shared.storage.config import StorageConfig

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client
    from mypy_boto3_s3.type_defs import LifecycleRuleTypeDef

# 作为 python -m 入口时 __name__ 是 __main__，仍使用应用命名空间以遵循配置级别。
logger = logging.getLogger("museum.storage.bootstrap")


def admin_client(settings: StorageConfig) -> "S3Client":
    # SDK 明确不管理桶。只有初始化命令使用管理 API，HTTP 服务只通过 SDK 操作对象。
    return boto3.client(
        "s3",
        endpoint_url=settings.endpoint,
        aws_access_key_id=settings.access_key.get_secret_value(),
        aws_secret_access_key=settings.secret_key.get_secret_value(),
        region_name=settings.region,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
            connect_timeout=5,
            read_timeout=15,
            retries={"total_max_attempts": 3, "mode": "standard"},
        ),
    )


def configure_multipart_cleanup(client: "S3Client", bucket: str) -> None:
    rule_id = "museum-abort-incomplete-video-parts"
    try:
        existing = client.get_bucket_lifecycle_configuration(Bucket=bucket).get("Rules", [])
    except ClientError as exc:
        if exc.response["Error"].get("Code") != "NoSuchLifecycleConfiguration":
            raise
        existing = []
    # 仅清理未合并的分片。保留其他桶规则、已完成对象及其历史版本。
    rule: LifecycleRuleTypeDef = {
        "ID": rule_id,
        "Filter": {"Prefix": "videos/multipart/"},
        "Status": "Enabled",
        "AbortIncompleteMultipartUpload": {"DaysAfterInitiation": 8},
    }
    if rule in existing:
        return
    client.put_bucket_lifecycle_configuration(
        Bucket=bucket,
        LifecycleConfiguration={
            "Rules": [*[item for item in existing if item.get("ID") != rule_id], rule]
        },
    )


def main() -> None:
    settings = Settings()
    configure_logging(settings.log, environment=settings.environment, service="museum-storage-init")
    try:
        bootstrap(settings.storage, settings.public_origin)
    except Exception:
        logger.error("对象存储初始化失败", exc_info=True)
        raise SystemExit(1) from None


def bootstrap(settings: StorageConfig, public_origin: str) -> None:
    client = admin_client(settings)
    bucket = settings.bucket
    try:
        try:
            client.head_bucket(Bucket=bucket)
        except ClientError as exc:
            if exc.response["Error"].get("Code") not in {"404", "NoSuchBucket", "NotFound"}:
                raise
            client.create_bucket(Bucket=bucket)
        client.put_bucket_versioning(Bucket=bucket, VersioningConfiguration={"Status": "Enabled"})
        client.put_bucket_cors(
            Bucket=bucket,
            CORSConfiguration={
                "CORSRules": [
                    {
                        "AllowedOrigins": [public_origin],
                        "AllowedMethods": ["PUT", "GET", "HEAD"],
                        "AllowedHeaders": ["content-type"],
                        "ExposeHeaders": ["ETag", "x-amz-version-id"],
                        "MaxAgeSeconds": 600,
                    }
                ]
            },
        )
        configure_multipart_cleanup(client, bucket)
        logger.info("存储桶已就绪", extra={"bucket": bucket, "versioning": "Enabled"})
    finally:
        client.close()


if __name__ == "__main__":
    main()
