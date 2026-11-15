from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from museum.modules.analysis.config import AnalysisConfig
from museum.modules.qa.config import QAConfig
from museum.modules.videos.config import UploadConfig
from museum.shared.config.origin import HttpOrigin
from museum.shared.db.config import DatabaseConfig
from museum.shared.logging.config import LoggingConfig
from museum.shared.storage.config import StorageConfig


class Settings(BaseSettings):
    # 只拆第一层：MUSEUM_STORAGE_PUBLIC_ENDPOINT 对应 storage.public_endpoint。
    model_config = SettingsConfigDict(
        env_prefix="MUSEUM_", env_nested_delimiter="_", env_nested_max_split=1, extra="ignore"
    )

    environment: Literal["local", "prod"] = "local"
    public_origin: HttpOrigin = "http://localhost:18080"
    database: DatabaseConfig = Field(default_factory=DatabaseConfig)
    log: LoggingConfig = Field(default_factory=LoggingConfig)
    storage: StorageConfig = Field(default_factory=StorageConfig)
    analysis: AnalysisConfig = Field(default_factory=AnalysisConfig)
    qa: QAConfig = Field(default_factory=QAConfig)
    upload: UploadConfig = Field(default_factory=UploadConfig)

    @model_validator(mode="after")
    def validate_production(self) -> "Settings":
        if self.environment == "prod":
            if not all(
                value.startswith("https://")
                for value in (self.storage.public_endpoint, self.public_origin)
            ):
                raise ValueError("生产环境的浏览器访问地址必须使用 HTTPS")
            if "museum-local" in self.storage.secret_key.get_secret_value():
                raise ValueError("生产环境不能使用本地对象存储凭据")
        return self
