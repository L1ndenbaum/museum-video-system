import copy
import logging
import logging.config
import traceback
from typing import Any

from stellarmesh_logging import JSONFormatter, PrettyFormatter

from museum.shared.logging.config import LoggingConfig


class SafeExceptionFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> logging.LogRecord:
        result = copy.copy(record)
        if record.exc_info:
            error_type, error, stack = record.exc_info
            result.error_type = error_type.__name__ if error_type else "UnknownError"
            result.stack_frames = [
                {"file": frame.filename, "line": frame.lineno, "function": frame.name}
                for frame in traceback.extract_tb(stack, limit=12)
            ]
            chain: list[str] = []
            while error is not None and len(chain) < 5:
                chain.append(type(error).__name__)
                error = error.__cause__
            result.error_chain = chain
        # Formatter 不扫描异常正文；只保留类型和栈位置，避免 SDK cause 携带签名或凭据。
        result.exc_info = None
        result.exc_text = None
        result.stack_info = None
        return result


def logging_config(
    config: LoggingConfig, *, environment: str, service: str = "museum-backend"
) -> dict[str, Any]:
    use_json = config.format == "json" or (config.format == "auto" and environment == "prod")
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "stellarmesh": {
                "()": JSONFormatter if use_json else PrettyFormatter,
                "static_fields": {"service": service, "environment": environment},
                "extra_sensitive_keys": (
                    "database_url",
                    "storage_access_key",
                    "storage_secret_key",
                    "aws_access_key_id",
                    "aws_secret_access_key",
                    "aws_session_token",
                    "upload_url",
                    "presigned_url",
                    "x-amz-signature",
                    "x-amz-credential",
                    "x-amz-security-token",
                ),
            }
        },
        "filters": {"safe_exception": {"()": SafeExceptionFilter}},
        "handlers": {
            "stdout": {
                "class": "logging.StreamHandler",
                "stream": "ext://sys.stdout",
                "formatter": "stellarmesh",
                "filters": ["safe_exception"],
            }
        },
        "root": {"level": "WARNING", "handlers": ["stdout"]},
        "loggers": {
            name: {"level": level, "handlers": [], "propagate": name != "uvicorn.access"}
            for name, level in {
                "museum": config.level,
                "uvicorn": config.level,
                "uvicorn.error": config.level,
                # 请求访问记录由网关负责，避免 Uvicorn 将完整查询字符串写入消息正文。
                "uvicorn.access": "WARNING",
                "alembic": config.level,
                # 应用 DEBUG 不应打开存储 SDK 的请求头和签名诊断。
                "botocore": "WARNING",
                "aiobotocore": "WARNING",
                "boto3": "WARNING",
                "s3transfer": "WARNING",
                "urllib3": "WARNING",
                "aiohttp": "WARNING",
                "sqlalchemy.engine": "WARNING",
            }.items()
        },
    }


def configure_logging(config: LoggingConfig, *, environment: str, service: str) -> None:
    logging.config.dictConfig(logging_config(config, environment=environment, service=service))
