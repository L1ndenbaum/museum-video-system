from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from museum.api.contracts import DTO, ApiEnvelope, AppError, ErrorEnvelope
from museum.config import Settings
from museum.storage.s3 import ObjectStorage
from museum.videos.contracts import (
    CompleteUploadRequest,
    CreateUploadRequest,
    CreateUploadResponse,
    ListVideosRequest,
    ListVideosResponse,
    VideoResponse,
)
from museum.videos.service import VideoService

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
async def system_info(settings: FromDishka[Settings]) -> ApiEnvelope[SystemInfo]:
    return ApiEnvelope(data=SystemInfo(upload_max_bytes=settings.upload_max_bytes))


@router.post("/uploads/create", tags=["uploads"], operation_id="createUpload")
async def create_upload(
    body: CreateUploadRequest, service: FromDishka[VideoService]
) -> ApiEnvelope[CreateUploadResponse]:
    return ApiEnvelope(data=await service.create_upload(body))


@router.post("/uploads/complete", tags=["uploads"], operation_id="completeUpload")
async def complete_upload(
    body: CompleteUploadRequest, service: FromDishka[VideoService]
) -> ApiEnvelope[VideoResponse]:
    return ApiEnvelope(data=await service.complete_upload(body))


@router.post("/videos/list", tags=["videos"], operation_id="listVideos")
async def list_videos(
    body: ListVideosRequest, service: FromDishka[VideoService]
) -> ApiEnvelope[ListVideosResponse]:
    return ApiEnvelope(data=await service.list_videos(body))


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
