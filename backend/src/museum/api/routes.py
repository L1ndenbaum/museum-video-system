from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.storage.s3 import ObjectStorage
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.routes import router as video_router
from museum.shared.http.contracts import DTO, ApiEnvelope, AppError, ErrorEnvelope

router = APIRouter(
    prefix="/api/v1",
    route_class=DishkaRoute,
    responses={status: {"model": ErrorEnvelope} for status in (400, 404, 409, 413, 422, 500, 503)},
)


class SystemInfo(DTO):
    name: str = "博物馆视频资料库"
    version: str = "0.1.0"
    upload_max_bytes: int
    analysis_enabled: bool = False


@router.post("/system/info", tags=["system"], operation_id="systemInfo")
async def system_info(config: FromDishka[UploadConfig]) -> ApiEnvelope[SystemInfo]:
    return ApiEnvelope(data=SystemInfo(upload_max_bytes=config.max_bytes))


router.include_router(video_router)


health_router = APIRouter(route_class=DishkaRoute, include_in_schema=False)


@health_router.get("/health/live")
async def live() -> ApiEnvelope[dict[str, str]]:
    return ApiEnvelope(data={"status": "ok"})


@health_router.get("/health/ready")
async def ready(
    session: FromDishka[AsyncSession], storage: FromDishka[ObjectStorage]
) -> ApiEnvelope[dict[str, str]]:
    try:
        await session.execute(text("SELECT 1"))
        await storage.ready()
    except Exception as exc:
        raise AppError("SERVICE_NOT_READY", "服务依赖尚未就绪", 503) from exc
    return ApiEnvelope(data={"status": "ok"})
