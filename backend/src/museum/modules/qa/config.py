from pydantic import BaseModel, Field


class QAConfig(BaseModel):
    model: str = Field(default="qwen-plus", min_length=1)
