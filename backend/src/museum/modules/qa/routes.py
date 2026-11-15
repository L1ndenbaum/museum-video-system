from collections.abc import AsyncIterator
from contextlib import aclosing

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
    StopTurnRequest,
)
from museum.modules.qa.history import QuestionHistory
from museum.modules.qa.service import QuestionService
from museum.modules.qa.stream import persisted_events
from museum.shared.agent.events import TurnEvent
from museum.shared.agent.turn import Turn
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
    response_model=TurnEvent,
    responses={
        200: {
            "description": "每个 SSE data 字段为一个 TurnEvent，轮次终态后关闭",
            "content": {
                "text/event-stream": {"schema": {"$ref": "#/components/schemas/TurnEvent"}}
            },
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

    async def frames() -> AsyncIterator[str]:
        async with aclosing(persisted_events(owner, start, history, service)) as events:
            async for event in events:
                data = event.model_dump_json()
                yield f"id: {event.sequence}\nevent: turn_event\ndata: {data}\n\n"

    return StreamingResponse(
        frames(), media_type="text/event-stream", headers={"Cache-Control": "no-store"}
    )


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


@router.post("/turns/stop", operation_id="stopQuestionTurn", response_model=ApiEnvelope[Turn])
async def stop(
    body: StopTurnRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    result = await history.stop(gateway_identity(request), body.session_id, body.turn_id)
    return success_response(result, response_model=ApiEnvelope[Turn])


@router.post(
    "/sessions/delete", operation_id="deleteQuestionSession", response_model=ApiEnvelope[None]
)
async def delete_session(
    body: SessionRequest, request: Request, history: FromDishka[QuestionHistory]
) -> JSONResponse:
    await history.delete(gateway_identity(request), body.session_id)
    return success_response(None, response_model=ApiEnvelope[None])
