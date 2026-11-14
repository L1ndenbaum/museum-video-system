from uuid import UUID

from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from museum.modules.accounts.contracts import AccountCredentials, AccountInfo
from museum.modules.accounts.service import AccountService
from museum.shared.http.contracts import ApiEnvelope, AppError
from museum.shared.http.response import success_response

router = APIRouter(prefix="/auth", tags=["auth"], route_class=DishkaRoute)


def gateway_identity(request: Request) -> UUID:
    # 后端仅在内部网络提供服务，网关在转发前覆盖客户端传入的身份头。
    try:
        return UUID(request.headers.get("X-User-ID", ""))
    except ValueError as exc:
        raise AppError("SESSION_REQUIRED", "请先登录", 401) from exc


@router.post("/register", operation_id="registerAccount", response_model=ApiEnvelope[AccountInfo])
async def register(body: AccountCredentials, service: FromDishka[AccountService]) -> JSONResponse:
    return success_response(await service.register(body), response_model=ApiEnvelope[AccountInfo])


@router.post("/login", operation_id="login", response_model=ApiEnvelope[AccountInfo])
async def login(body: AccountCredentials, service: FromDishka[AccountService]) -> JSONResponse:
    account = await service.authenticate(body)
    response = success_response(account, response_model=ApiEnvelope[AccountInfo])
    # 仅校验通过的登录响应提供此内部头。网关消费它创建会话，并在对外响应前移除。
    response.headers["X-Museum-Login-User"] = str(account.id)
    return response


@router.post("/me", operation_id="currentAccount", response_model=ApiEnvelope[AccountInfo])
async def current(request: Request, service: FromDishka[AccountService]) -> JSONResponse:
    return success_response(
        await service.current(gateway_identity(request)), response_model=ApiEnvelope[AccountInfo]
    )


@router.post("/logout", operation_id="logout", response_model=ApiEnvelope[None])
async def logout(request: Request) -> JSONResponse:
    gateway_identity(request)
    # Redis 会话由网关维护；网关完成撤销后才向浏览器交付成功响应。
    return success_response(None, response_model=ApiEnvelope[None])
