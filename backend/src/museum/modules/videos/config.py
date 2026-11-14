from pydantic import BaseModel, Field


class UploadConfig(BaseModel):
    max_bytes: int = Field(default=2 * 1024**3, ge=1, le=5 * 1024**3)
    expiry_seconds: int = Field(default=3600, ge=60, le=3600)
