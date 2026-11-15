from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from museum.modules.videos.contracts import (
    CompleteUploadRequest,
    CreateUploadRequest,
    CreateUploadResponse,
    ListVideosRequest,
    ListVideosResponse,
    VideoResponse,
)
from museum.modules.videos.multipart_routes import router as multipart_router
from museum.modules.videos.service import VideoService
from museum.shared.http.contracts import ApiEnvelope
from museum.shared.http.response import success_response

router = APIRouter(route_class=DishkaRoute)
router.include_router(multipart_router)


@router.post(
    "/uploads/create",
    tags=["uploads"],
    operation_id="createUpload",
    deprecated=True,
    response_model=ApiEnvelope[CreateUploadResponse],
)
async def create_upload(
    body: CreateUploadRequest, service: FromDishka[VideoService]
) -> JSONResponse:
    return success_response(
        await service.create_upload(body), response_model=ApiEnvelope[CreateUploadResponse]
    )


@router.post(
    "/uploads/complete",
    tags=["uploads"],
    operation_id="completeUpload",
    deprecated=True,
    response_model=ApiEnvelope[VideoResponse],
)
async def complete_upload(
    body: CompleteUploadRequest, service: FromDishka[VideoService]
) -> JSONResponse:
    return success_response(
        await service.complete_upload(body), response_model=ApiEnvelope[VideoResponse]
    )


@router.post(
    "/videos/list",
    tags=["videos"],
    operation_id="listVideos",
    response_model=ApiEnvelope[ListVideosResponse],
)
async def list_videos(
    body: ListVideosRequest, request: Request, service: FromDishka[VideoService]
) -> JSONResponse:
    return success_response(
        await service.list_videos(body, request.headers.get("X-User-ID")),
        response_model=ApiEnvelope[ListVideosResponse],
    )
