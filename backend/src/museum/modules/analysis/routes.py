from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from museum.modules.analysis.contracts import (
    PlaySegmentRequest,
    SearchSegmentsRequest,
    SearchSegmentsResponse,
    SegmentPlayback,
)
from museum.modules.analysis.service import SegmentService
from museum.modules.videos.contracts import CompleteUploadRequest
from museum.shared.http.contracts import ApiEnvelope
from museum.shared.http.identity import gateway_identity
from museum.shared.http.response import success_response

router = APIRouter(route_class=DishkaRoute, tags=["analysis"])


@router.post(
    "/segments/search",
    operation_id="searchSegments",
    response_model=ApiEnvelope[SearchSegmentsResponse],
)
async def search(
    body: SearchSegmentsRequest, request: Request, service: FromDishka[SegmentService]
) -> JSONResponse:
    gateway_identity(request)
    return success_response(
        await service.search(body), response_model=ApiEnvelope[SearchSegmentsResponse]
    )


@router.post(
    "/segments/playback", operation_id="playSegment", response_model=ApiEnvelope[SegmentPlayback]
)
async def playback(
    body: PlaySegmentRequest, request: Request, service: FromDishka[SegmentService]
) -> JSONResponse:
    gateway_identity(request)
    return success_response(
        await service.playback(body.segment_id), response_model=ApiEnvelope[SegmentPlayback]
    )


@router.post("/analysis/retry", operation_id="retryAnalysis", response_model=ApiEnvelope[None])
async def retry(
    body: CompleteUploadRequest, request: Request, service: FromDishka[SegmentService]
) -> JSONResponse:
    await service.retry(body.video_id, gateway_identity(request))
    return success_response(None, response_model=ApiEnvelope[None])
