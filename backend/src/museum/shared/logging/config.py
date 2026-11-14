from typing import Literal

from pydantic import BaseModel


class LoggingConfig(BaseModel):
    format: Literal["auto", "pretty", "json"] = "auto"
    level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
