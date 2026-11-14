from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from museum.modules.videos.contracts import (
    CompleteUploadRequest,
    MultipartPartRequest,
    MultipartSession,
    PartTicket,
    StartMultipartRequest,
    VideoResponse,
)
from museum.modules.videos.multipart import MultipartService
from museum.shared.http.contracts import ApiEnvelope
from museum.shared.http.identity import gateway_identity
from museum.shared.http.response import success_response

router = APIRouter(prefix="/uploads/multipart", tags=["uploads"], route_class=DishkaRoute)


@router.post("/start", operation_id="startMultipart", response_model=ApiEnvelope[MultipartSession])
async def start(
    request: Request, body: StartMultipartRequest, service: FromDishka[MultipartService]
) -> JSONResponse:
    state = await service.start(gateway_identity(request), body)
    return success_response(state, response_model=ApiEnvelope[MultipartSession])


@router.post("/part", operation_id="signUploadPart", response_model=ApiEnvelope[PartTicket])
async def sign(
    request: Request, body: MultipartPartRequest, service: FromDishka[MultipartService]
) -> JSONResponse:
    ticket = await service.sign(gateway_identity(request), body.video_id, body.part_number)
    return success_response(ticket, response_model=ApiEnvelope[PartTicket])


@router.post(
    "/complete", operation_id="completeMultipart", response_model=ApiEnvelope[VideoResponse]
)
async def complete(
    request: Request, body: CompleteUploadRequest, service: FromDishka[MultipartService]
) -> JSONResponse:
    video = await service.complete(gateway_identity(request), body.video_id)
    return success_response(video, response_model=ApiEnvelope[VideoResponse])


@router.post("/abort", operation_id="abortMultipart", response_model=ApiEnvelope[None])
async def abort(
    request: Request, body: CompleteUploadRequest, service: FromDishka[MultipartService]
) -> JSONResponse:
    await service.abort(gateway_identity(request), body.video_id)
    return success_response(None, response_model=ApiEnvelope[None])
