import logging
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dishka import AsyncContainer, Provider, Scope, from_context, make_async_container
from dishka.integrations.fastapi import setup_dishka
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from museum.api.contracts import AppError, ErrorEnvelope
from museum.api.routes import health_router, router
from museum.config import Settings
from museum.providers import AppProvider
from museum.storage.s3 import ObjectStorage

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


class SettingsProvider(Provider):
    settings = from_context(provides=Settings, scope=Scope.APP)


def create_app(
    settings: Settings | None = None, container: AsyncContainer | None = None
) -> FastAPI:
    settings = settings or Settings()
    container = container or make_async_container(
        SettingsProvider(), AppProvider(), context={Settings: settings}
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        try:
            try:
                await app.state.dishka_container.get(ObjectStorage)
            except Exception:
                logger.error("服务资源初始化失败", exc_info=True)
                # Starlette 会把生命周期异常格式化为消息正文，先隔离底层敏感诊断。
                raise RuntimeError("服务资源初始化失败") from None
            yield
        finally:
            try:
                await app.state.dishka_container.close()
            except Exception:
                logger.error("服务资源释放失败", exc_info=True)
                raise RuntimeError("服务资源释放失败") from None

    app = FastAPI(
        title="Museum Video API",
        version="0.1.0",
        lifespan=lifespan,
        openapi_url="/api/openapi.json" if settings.environment == "local" else None,
        docs_url="/api/docs" if settings.environment == "local" else None,
        redoc_url=None,
    )
    app.include_router(router)
    app.include_router(health_router)
    setup_dishka(container, app)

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

    return app
