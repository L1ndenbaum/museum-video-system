from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from museum.shared.http.contracts import ApiEnvelope, AppError
from museum.shared.http.response import success_response
from museum.shared.storage.s3 import ObjectStorage

router = APIRouter(prefix="/health", route_class=DishkaRoute, include_in_schema=False)


@router.get("/live")
async def live() -> JSONResponse:
    return success_response({"status": "ok"}, response_model=ApiEnvelope[dict[str, str]])


@router.get("/ready")
async def ready(
    session: FromDishka[AsyncSession], storage: FromDishka[ObjectStorage]
) -> JSONResponse:
    try:
        await session.execute(text("SELECT 1"))
        await storage.ready()
    except Exception as exc:
        raise AppError("SERVICE_NOT_READY", "服务依赖尚未就绪", 503) from exc
    return success_response({"status": "ok"}, response_model=ApiEnvelope[dict[str, str]])
