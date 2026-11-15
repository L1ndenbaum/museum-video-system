from pydantic import BaseModel, SecretStr

from museum.shared.config.origin import HttpOrigin

# 这些值共同定义同一检索空间；改模型、采样或输入格式时必须建立新版本。
PIPELINE = "qwen-vl-v1"
DIMENSIONS = 1024
WINDOW_MS = 30_000
ASR_MODEL = "qwen3-asr-flash"
VISION_MODEL = "qwen3-vl-plus"
EMBED_MODEL = "qwen3-vl-embedding"


class AnalysisConfig(BaseModel):
    endpoint: HttpOrigin = "https://dashscope.aliyuncs.com"
    api_key: SecretStr = SecretStr("")

    @property
    def enabled(self) -> bool:
        return bool(self.api_key.get_secret_value().strip())
