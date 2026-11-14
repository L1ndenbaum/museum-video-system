import logging
import re

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from museum.shared.http.contracts import AppError, ErrorEnvelope
from museum.shared.storage.errors import StorageUnavailableError

logger = logging.getLogger(__name__)


def error_fields(request: Request, code: str) -> dict[str, object]:
    fields: dict[str, object] = {"code": code, "method": request.method}
    request_id = request.headers.get("x-request-id", "")
    if re.fullmatch(r"[A-Za-z0-9_-]{1,128}", request_id):
        fields["request_id"] = request_id
    route = request.scope.get("route")
    if route is not None:
        fields["route"] = route.path
    return fields


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(StorageUnavailableError)
    async def storage_unavailable(request: Request, exc: StorageUnavailableError) -> JSONResponse:
        code = "STORAGE_UNAVAILABLE"
        logger.error("服务依赖请求失败", extra=error_fields(request, code), exc_info=exc)
        return JSONResponse(
            ErrorEnvelope(code=code, message="对象存储暂不可用").model_dump(), status_code=503
        )

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError) -> JSONResponse:
        if exc.status >= 500:
            logger.error("服务依赖请求失败", extra=error_fields(request, exc.code), exc_info=exc)
        return JSONResponse(
            ErrorEnvelope(code=exc.code, message=exc.message).model_dump(), status_code=exc.status
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, _exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            ErrorEnvelope(code="VALIDATION_ERROR", message="请求参数不符合接口约定").model_dump(),
            status_code=422,
        )

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            ErrorEnvelope(code=f"HTTP_{exc.status_code}", message="请求无法处理").model_dump(),
            status_code=exc.status_code,
            headers=exc.headers,
        )

    @app.exception_handler(Exception)
    async def internal_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("请求处理失败", extra=error_fields(request, "INTERNAL_ERROR"), exc_info=exc)
        return JSONResponse(
            ErrorEnvelope(code="INTERNAL_ERROR", message="服务暂时无法处理请求").model_dump(),
            status_code=500,
        )
