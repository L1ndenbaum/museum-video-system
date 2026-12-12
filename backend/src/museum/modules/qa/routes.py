from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse

from museum.modules.qa.contracts import (
    AskQuestionRequest,
    ListSessionsRequest,
    SessionHistory,
    SessionHistoryRequest,
    SessionList,
    SessionRequest,
    StopRunRequest,
)
from museum.modules.qa.history import QuestionHistory
from museum.modules.qa.service import QuestionService
from museum.modules.qa.stream import QuestionResponse
from museum.shared.http.contracts import ApiEnvelope
from museum.shared.http.identity import gateway_identity
from museum.shared.http.response import success_response

router = APIRouter(
    prefix="/qa", route_class=DishkaRoute, tags=["qa"], dependencies=[Depends(gateway_identity)]
)


@router.post(
    "/ask/stream",
    operation_id="streamQuestion",
    response_class=Response,
    responses={
        200: {
            "description": "AI SDK UI Message Stream v1，重发后重新获取会话历史",
            "headers": {"X-Session-Id": {"schema": {"type": "string", "format": "uuid"}}},
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
        }
    },
)
async def ask(
    body: AskQuestionRequest,
    request: Request,
    service: FromDishka[QuestionService],
    history: FromDishka[QuestionHistory],
) -> StreamingResponse:
    owner = gateway_identity(request)
    start = await history.start(owner, body)

    return QuestionResponse(owner, start, history, service)


@router.post(
    "/sessions/list", operation_id="listQuestionSessions", response_model=ApiEnvelope[SessionList]
)
async def sessions(
    body: ListSessionsRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    result = await history.sessions(gateway_identity(request), body.before)
    return success_response(result, response_model=ApiEnvelope[SessionList])


@router.post(
    "/sessions/history",
    operation_id="getQuestionHistory",
    response_model=ApiEnvelope[SessionHistory],
)
async def session_history(
    body: SessionHistoryRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    result = await history.page(gateway_identity(request), body.session_id, body.before_position)
    return success_response(result, response_model=ApiEnvelope[SessionHistory])


@router.post("/runs/stop", operation_id="stopQuestionRun", response_model=ApiEnvelope[None])
async def stop(
    body: StopRunRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    await history.stop(gateway_identity(request), body.session_id, body.run_id)
    return success_response(None, response_model=ApiEnvelope[None])


@router.post(
    "/sessions/delete", operation_id="deleteQuestionSession", response_model=ApiEnvelope[None]
)
async def delete_session(
    body: SessionRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    await history.delete(gateway_identity(request), body.session_id)
    return success_response(None, response_model=ApiEnvelope[None])
