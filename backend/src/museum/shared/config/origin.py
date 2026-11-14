from typing import Annotated
from urllib.parse import urlsplit

from pydantic import AfterValidator


def validate_origin(value: str) -> str:
    parsed = urlsplit(value)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.fragment
        or parsed.username is not None
    ):
        raise ValueError("服务地址必须是没有路径、凭据及查询参数的 HTTP(S) origin")
    return value


HttpOrigin = Annotated[str, AfterValidator(validate_origin)]
