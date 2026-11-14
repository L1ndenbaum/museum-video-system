from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter

from museum.modules.videos.contracts import (
    CompleteUploadRequest,
    CreateUploadRequest,
    CreateUploadResponse,
    ListVideosRequest,
    ListVideosResponse,
    VideoResponse,
)
from museum.modules.videos.service import VideoService
from museum.shared.http.contracts import ApiEnvelope

router = APIRouter(route_class=DishkaRoute)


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
