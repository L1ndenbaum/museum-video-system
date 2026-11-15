from collections.abc import AsyncIterator
from contextlib import aclosing

from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Depends, Response
from fastapi.responses import StreamingResponse

from museum.modules.qa.contracts import AskQuestionRequest
from museum.modules.qa.service import QuestionService
from museum.shared.agent.events import TurnEvent
from museum.shared.http.identity import gateway_identity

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
async def ask(body: AskQuestionRequest, service: FromDishka[QuestionService]) -> StreamingResponse:
    async def frames() -> AsyncIterator[str]:
        async with aclosing(service.stream(body.question)) as events:
            async for event in events:
                data = event.model_dump_json()
                yield f"id: {event.sequence}\nevent: turn_event\ndata: {data}\n\n"

    return StreamingResponse(
        frames(), media_type="text/event-stream", headers={"Cache-Control": "no-store"}
    )
