from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter
from fastapi.responses import JSONResponse

from museum.modules.analysis.config import AnalysisConfig
from museum.modules.videos.config import UploadConfig
from museum.shared.http.contracts import DTO, ApiEnvelope
from museum.shared.http.response import success_response

router = APIRouter(prefix="/system", tags=["system"], route_class=DishkaRoute)


class SystemInfo(DTO):
    name: str = "博物馆视频资料库"
    version: str = "0.1.0"
    upload_max_bytes: int
    analysis_enabled: bool = False


@router.post("/info", operation_id="systemInfo", response_model=ApiEnvelope[SystemInfo])
async def system_info(
    config: FromDishka[UploadConfig], analysis: FromDishka[AnalysisConfig]
) -> JSONResponse:
    return success_response(
        SystemInfo(upload_max_bytes=config.max_bytes, analysis_enabled=analysis.enabled),
        response_model=ApiEnvelope[SystemInfo],
    )
