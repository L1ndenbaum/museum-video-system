import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from museum.shared.http.contracts import AppError
from museum.shared.http.response import error_response
from museum.shared.http.utils import error_fields
from museum.shared.storage.errors import StorageUnavailableError

logger = logging.getLogger(__name__)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(StorageUnavailableError)
    async def storage_unavailable(request: Request, exc: StorageUnavailableError) -> JSONResponse:
        code = "STORAGE_UNAVAILABLE"
        logger.error("服务依赖请求失败", extra=error_fields(request, code), exc_info=exc)
        return error_response(code, "对象存储暂不可用", status_code=503)

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError) -> JSONResponse:
        if exc.status >= 500:
            logger.error("服务依赖请求失败", extra=error_fields(request, exc.code), exc_info=exc)
        return error_response(exc.code, exc.message, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, _exc: RequestValidationError) -> JSONResponse:
        return error_response("VALIDATION_ERROR", "请求参数不符合接口约定", status_code=422)

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException) -> JSONResponse:
        return error_response(
            f"HTTP_{exc.status_code}",
            "请求无法处理",
            status_code=exc.status_code,
            headers=exc.headers,
        )

    @app.exception_handler(Exception)
    async def internal_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("请求处理失败", extra=error_fields(request, "INTERNAL_ERROR"), exc_info=exc)
        return error_response("INTERNAL_ERROR", "服务暂时无法处理请求", status_code=500)
