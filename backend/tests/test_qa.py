import asyncio
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from pydantic_ai import ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from museum.modules.analysis.contracts import SearchSegmentsResponse, SegmentHit
from museum.modules.qa.service import QuestionService, build_agent
from museum.shared.http.contracts import AppError


def question_service(hits: list[SegmentHit], *responses: ToolCallPart) -> QuestionService:
    script = iter((ToolCallPart("search_segments", {"query": "青铜器"}), *responses))

    def respond(_messages: list[ModelMessage], _info: AgentInfo) -> ModelResponse:
        return ModelResponse(parts=[next(script)])

    return QuestionService(
        build_agent(FunctionModel(respond)),
        AsyncMock(return_value=SearchSegmentsResponse(items=hits)),
    )


def test_answer_uses_only_the_selected_catalogue_record():
    hit = SegmentHit(
        id=uuid4(),
        video_id=uuid4(),
        filename="青铜器.mp4",
        start_ms=30000,
        end_ms=60000,
        summary="讲解失蜡法。",
        transcript="",
        category="工艺",
        tags=[],
    )
    other = hit.model_copy(update={"id": uuid4(), "start_ms": 0, "end_ms": 30000})
    answer = ToolCallPart(
        "answer_question", {"paragraphs": [{"text": "介绍了失蜡法。", "sources": [2, 2]}]}
    )
    result = asyncio.run(question_service([other, hit], answer).ask("介绍了什么工艺？"))
    assert result.paragraphs[0].citations == [hit]


def test_ungrounded_citation_cannot_be_returned():
    fake = ToolCallPart("answer_question", {"paragraphs": [{"text": "无依据", "sources": [1]}]})
    with pytest.raises(AppError) as error:
        asyncio.run(question_service([], fake, fake).ask("展品是什么年代的？"))
    assert error.value.code == "QA_UNAVAILABLE"


def test_insufficient_evidence_is_an_empty_answer():
    answer = ToolCallPart("answer_question", {"paragraphs": []})
    assert asyncio.run(question_service([], answer).ask("展品是什么年代的？")).paragraphs == []
