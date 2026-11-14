import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dishka import AsyncContainer, make_async_container
from dishka.integrations.fastapi import setup_dishka
from fastapi import FastAPI

from museum.api.health import router as health_router
from museum.api.router import router as api_router
from museum.providers import AppProvider, SettingsProvider
from museum.shared.config.settings import Settings
from museum.shared.db.db import DatabaseProvider
from museum.shared.http.handlers import install_error_handlers
from museum.shared.storage.s3 import ObjectStorage

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None, container: AsyncContainer | None = None
) -> FastAPI:
    settings = settings or Settings()
    container = container or make_async_container(
        SettingsProvider(), DatabaseProvider(), AppProvider(), context={Settings: settings}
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
    app.include_router(api_router)
    app.include_router(health_router)
    setup_dishka(container, app)

    install_error_handlers(app)
    return app
