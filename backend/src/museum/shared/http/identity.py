from uuid import UUID

from fastapi import Request

from museum.shared.http.contracts import AppError


def gateway_identity(request: Request) -> UUID:
    # 后端仅在内部网络提供服务，网关在转发前覆盖客户端传入的身份头。
    try:
        return UUID(request.headers.get("X-User-ID", ""))
    except ValueError as exc:
        raise AppError("SESSION_REQUIRED", "请先登录", 401) from exc
