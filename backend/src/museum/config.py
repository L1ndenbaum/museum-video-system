from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="MUSEUM_", extra="ignore")

    environment: Literal["local", "prod"] = "local"
    log_format: Literal["auto", "pretty", "json"] = "auto"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    database_url: SecretStr = SecretStr(
        "postgresql+psycopg://museum:museum-local@localhost:5432/museum"
    )
    storage_endpoint: str = "http://localhost:9000"
    storage_public_endpoint: str = "http://localhost:18081"
    storage_region: str = "us-east-1"
    storage_bucket: str = Field(
        default="museum-media", pattern=r"^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$"
    )
    storage_access_key: SecretStr = SecretStr("museum-local")
    storage_secret_key: SecretStr = SecretStr("museum-local-change-me")
    public_origin: str = "http://localhost:18080"
    upload_max_bytes: int = Field(default=2 * 1024**3, ge=1, le=5 * 1024**3)
    upload_expiry_seconds: int = Field(default=3600, ge=60, le=3600)

    @model_validator(mode="after")
    def validate_endpoints(self) -> "Settings":
        for value in (self.storage_endpoint, self.storage_public_endpoint, self.public_origin):
            parsed = urlsplit(value)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.hostname
                or parsed.path not in {"", "/"}
                or parsed.query
                or parsed.fragment
                or parsed.username
            ):
                raise ValueError("服务地址必须是没有路径、凭据及查询参数的 HTTP(S) origin")
        if self.environment == "prod":
            if not all(
                value.startswith("https://")
                for value in (self.storage_public_endpoint, self.public_origin)
            ):
                raise ValueError("生产环境的浏览器访问地址必须使用 HTTPS")
            if "museum-local" in self.storage_secret_key.get_secret_value():
                raise ValueError("生产环境不能使用本地对象存储凭据")
        return self
