from collections.abc import Mapping

from fastapi.responses import JSONResponse

from museum.shared.http.contracts import SUCCESS_CODE, SUCCESS_MESSAGE, ApiEnvelope


def success_response[T](
    data: T,
    *,
    code: str = SUCCESS_CODE,
    message: str = SUCCESS_MESSAGE,
    response_model: type[ApiEnvelope[T]] = ApiEnvelope,
) -> JSONResponse:
    # FastAPI 会直接发送 JSONResponse，按路由声明的模型校验并只输出契约字段。
    envelope = response_model(code=code, message=message, data=data)
    return JSONResponse(envelope.model_dump(mode="json", by_alias=True))


def error_response(
    code: str,
    message: str,
    data: object = None,
    *,
    status_code: int = 400,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    envelope = ApiEnvelope(code=code, message=message, data=data)
    return JSONResponse(
        envelope.model_dump(mode="json", by_alias=True), status_code=status_code, headers=headers
    )
