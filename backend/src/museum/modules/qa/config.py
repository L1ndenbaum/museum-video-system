from pydantic import BaseModel, Field


class QAConfig(BaseModel):
    model: str = Field(default="qwen3.8-flash", min_length=1)
