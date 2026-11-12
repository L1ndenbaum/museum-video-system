import json
import subprocess
import sys
import textwrap


def run_logging_script(script: str) -> str:
    # 日志配置属于进程边界；独立进程验证，避免覆盖 pytest 的捕获 Handler。
    result = subprocess.run(
        [sys.executable, "-"],
        input=textwrap.dedent(script),
        text=True,
        capture_output=True,
        check=True,
    )
    assert result.stderr == ""
    return result.stdout


def test_json_logging_redacts_fields_and_exception_payloads_without_duplicates():
    output = run_logging_script("""
        import logging
        from museum.config import Settings
        from museum.logging_config import configure_logging

        settings=Settings(log_format="json", log_level="DEBUG")
        configure_logging(settings, service="museum-test")
        configure_logging(settings, service="museum-test")
        logger=logging.getLogger("museum.service")
        logger.info("上传请求完成", extra={
            "request_id":"request-123", "password":"secret-password",
            "storage_secret_key":"secret-storage", "database_url":"secret-database",
            "upload_url":"https://objects.test/?X-Amz-Signature=secret-signature",
            "query":{"X-Amz-Signature":"secret-nested-signature"},
            "size_bytes":42,
        })
        try:
            try:
                raise ValueError("secret-cause")
            except ValueError as error:
                raise RuntimeError("secret-exception") from error
        except RuntimeError:
            logger.error("处理失败", exc_info=True)
            logging.getLogger("uvicorn.error").error("ASGI 请求失败", exc_info=True)
        logging.getLogger("botocore.auth").debug("secret-sdk-diagnostics")
        logging.getLogger("uvicorn.access").info("GET /?token=secret-query")
    """)
    records = [json.loads(line) for line in output.splitlines()]
    assert len(records) == 3
    event = records[0]
    assert event["service"] == "museum-test"
    assert event["environment"] == "local"
    assert event["request_id"] == "request-123"
    assert event["size_bytes"] == 42
    for key in ("password", "storage_secret_key", "database_url", "upload_url"):
        assert event[key] == "[REDACTED]"
    assert event["query"]["X-Amz-Signature"] == "[REDACTED]"
    for event in records[1:]:
        assert event["error_type"] == "RuntimeError"
        assert event["error_chain"] == ["RuntimeError", "ValueError"]
        assert event["stack_frames"]
        assert "exception" not in event
    assert "secret-" not in output


def test_local_default_is_readable_and_respects_level():
    output = run_logging_script("""
        import logging
        from museum.config import Settings
        from museum.logging_config import configure_logging
        configure_logging(Settings(log_level="WARNING"), service="museum-test")
        logging.getLogger("museum").info("应被过滤")
        logging.getLogger("museum").warning("本地可读日志")
    """)
    assert "本地可读日志" in output
    assert "museum-test" in output
    assert "应被过滤" not in output
    assert not output.startswith("{")


def test_production_default_is_json():
    output = run_logging_script("""
        import logging
        from pydantic import SecretStr
        from museum.config import Settings
        from museum.logging_config import configure_logging
        settings=Settings(environment="prod", storage_secret_key=SecretStr("test-only-secret"),
            storage_public_endpoint="https://objects.example.test", public_origin="https://example.test")
        configure_logging(settings, service="museum-test")
        logging.getLogger("museum").info("生产结构化日志")
    """)
    event = json.loads(output)
    assert event["environment"] == "prod"
    assert event["msg"] == "生产结构化日志"


def test_storage_initialization_module_uses_application_logger():
    output = run_logging_script("""
        import os
        import runpy
        from unittest.mock import patch
        os.environ["MUSEUM_LOG_FORMAT"]="json"
        with patch("boto3.client"):
            runpy.run_module("museum.storage.bootstrap", run_name="__main__")
    """)
    event = json.loads(output)
    assert event["service"] == "museum-storage-init"
    assert event["logger"] == "museum.storage.bootstrap"
    assert event["versioning"] == "Enabled"
