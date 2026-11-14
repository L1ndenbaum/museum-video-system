from pydantic import BaseModel, Field, SecretStr

from museum.shared.config.origin import HttpOrigin


class StorageConfig(BaseModel):
    endpoint: HttpOrigin = "http://localhost:9000"
    public_endpoint: HttpOrigin = "http://localhost:18081"
    region: str = "us-east-1"
    bucket: str = Field(default="museum-media", pattern=r"^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$")
    access_key: SecretStr = SecretStr("museum-local")
    secret_key: SecretStr = SecretStr("museum-local-change-me")
