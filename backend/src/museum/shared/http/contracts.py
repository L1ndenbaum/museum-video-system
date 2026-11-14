from pydantic import BaseModel, ConfigDict

SUCCESS_CODE = "SUCCESS"
SUCCESS_MESSAGE = "操作成功"


class DTO(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ApiEnvelope[T](BaseModel):
    code: str = SUCCESS_CODE
    message: str = SUCCESS_MESSAGE
    data: T


class ErrorEnvelope(ApiEnvelope[None]):
    data: None = None


class AppError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        self.code = code
        self.message = message
        self.status = status
        super().__init__(message)
