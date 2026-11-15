from dishka.integrations.fastapi import DishkaRoute, FromDishka
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from museum.modules.qa.contracts import AskQuestionRequest, QuestionAnswer
from museum.modules.qa.service import QuestionService
from museum.shared.http.contracts import ApiEnvelope
from museum.shared.http.identity import gateway_identity
from museum.shared.http.response import success_response

router = APIRouter(
    prefix="/qa", route_class=DishkaRoute, tags=["qa"], dependencies=[Depends(gateway_identity)]
)


@router.post("/ask", operation_id="askQuestion", response_model=ApiEnvelope[QuestionAnswer])
async def ask(body: AskQuestionRequest, service: FromDishka[QuestionService]) -> JSONResponse:
    return success_response(
        await service.ask(body.question), response_model=ApiEnvelope[QuestionAnswer]
    )
