from botocore.exceptions import ClientError

from museum.config import Settings
from museum.storage.s3 import s3_client


def main() -> None:
    settings = Settings()
    client = s3_client(settings, settings.storage_endpoint)
    bucket = settings.storage_bucket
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
                        "AllowedOrigins": [settings.public_origin],
                        "AllowedMethods": ["PUT", "GET", "HEAD"],
                        "AllowedHeaders": ["content-type"],
                        "ExposeHeaders": ["ETag", "x-amz-version-id"],
                        "MaxAgeSeconds": 600,
                    }
                ]
            },
        )
        print(f"存储桶 {bucket} 已就绪，版本控制已启用")
    finally:
        client.close()


if __name__ == "__main__":
    main()
