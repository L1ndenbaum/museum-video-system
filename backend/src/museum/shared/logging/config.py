from typing import Literal

from pydantic import BaseModel


class LoggingConfig(BaseModel):
    format: Literal["pretty", "json"] = "pretty"
    level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
