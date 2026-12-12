import json
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic_ai.messages import ModelRequest, ToolReturnPart
from pydantic_ai.models.function import DeltaThinkingPart, DeltaToolCall, FunctionModel
from starlette.applications import Starlette
from starlette.routing import Route
from uuid6 import uuid7

from museum.modules.analysis.contracts import SearchSegmentsResponse, SegmentHit
from museum.modules.qa.context import ui_messages
from museum.modules.qa.history import StartedQuestion
from museum.modules.qa.models import Run
from museum.modules.qa.service import QuestionService, build_agent
from museum.modules.qa.stream import QuestionResponse
from museum.shared.http.contracts import AppError


def search_step(query):
    return (
        {0: DeltaToolCall(name="search_segments", json_args='{"query":')},
        {0: DeltaToolCall(json_args=json.dumps(query, ensure_ascii=False) + "}")},
    )


def question_service(search, *answers):
    steps = iter((search_step("青铜器"), *answers))

    async def stream(_messages, _info):
        start, end = next(steps)
        yield start
        yield end

    return QuestionService(build_agent(FunctionModel(stream_function=stream)), search)


def read_events(service):
    start = StartedQuestion(uuid7(), uuid7(), [ModelRequest.user_text_prompt("介绍了什么？")])
    history = SimpleNamespace(
        active={}, save=AsyncMock(return_value=True), append_chunks=AsyncMock(return_value=True)
    )
    response = QuestionResponse(uuid4(), start, history, service)
    with TestClient(Starlette(routes=[Route("/", lambda _request: response)])) as client:
        result = client.get("/")
    assert result.headers["x-session-id"] == str(start.session_id)
    assert result.headers["x-vercel-ai-ui-message-stream"] == "v1"
    assert result.text.endswith("data: [DONE]\n\n")
    _, _, added, status, error = history.save.await_args.args
    row = Run(id=start.run_id, status=status, error=error)
    user, answer = ui_messages(row, start.history + list(added))
    assert user.parts[0].text == "介绍了什么？"
    assert str(start.run_id) == answer.id
    return result.text, answer, added


def test_retry_replaces_draft_and_publishes_only_verified_citations():
    hit = SegmentHit(
        id=uuid4(),
        video_id=uuid4(),
        filename="工艺.mp4",
        start_ms=30000,
        end_ms=60000,
        summary="讲解失蜡法",
        transcript="",
        category="工艺",
        tags=[],
    )
    other = hit.model_copy(update={"id": uuid4()})
    search = AsyncMock(return_value=SearchSegmentsResponse(items=[other, hit]))
    stream, answer, added = read_events(
        question_service(
            search,
            ("无效草稿", " [片段 3](#source-3)"),
            ("失蜡法", " [片段 2](#source-2)"),
        )
    )
    assert '"type":"data-model-response-rejected"' in stream
    assert '"type":"tool-output-available"' in stream
    assert '"type":"finish"' in stream
    assert answer.metadata.status == "completed"
    tool, body = answer.parts
    assert tool.output[1]["segment_id"] == str(hit.id)
    assert body.text == "失蜡法 [片段 2](#source-2)"
    assert isinstance(added[1].parts[0], ToolReturnPart)
    assert added[2].text == "无效草稿 [片段 3](#source-3)"
    search.assert_awaited_once()


def test_exhausted_citation_retry_hides_all_rejected_answers():
    answer = ("无依据", " [片段 1](#source-1)")
    stream, message, _ = read_events(
        question_service(AsyncMock(return_value=SearchSegmentsResponse(items=[])), answer, answer)
    )
    assert '"type":"error"' in stream
    assert message.metadata.error.code == "QA_UNAVAILABLE"
    assert "无依据" not in message.model_dump_json()


def test_answer_after_empty_lookup_can_explain_missing_evidence_without_links():
    _, answer, _ = read_events(
        question_service(
            AsyncMock(return_value=SearchSegmentsResponse(items=[])),
            ("馆藏中", "未找到这段讲解。"),
        )
    )
    assert answer.parts[-1].text == "馆藏中未找到这段讲解。"


@pytest.mark.parametrize(
    ("failure", "code", "message"),
    [
        (
            AppError("SEARCH_MODEL_UNAVAILABLE", "检索失败", 503),
            "SEARCH_MODEL_UNAVAILABLE",
            "检索失败",
        ),
        (RuntimeError("secret credentials"), "QA_UNAVAILABLE", "暂时无法生成回答，请重试"),
    ],
)
def test_search_failure_only_reports_public_error(failure, code, message):
    stream, answer, _ = read_events(question_service(AsyncMock(side_effect=failure)))
    assert "secret credentials" not in stream + answer.model_dump_json()
    assert message in stream
    assert answer.metadata.status == "failed"
    assert answer.metadata.error.code == code


def test_plain_answer_streams_without_search_or_citations():
    async def respond(_messages, _info):
        yield {0: DeltaThinkingPart(content="甲")}
        yield {0: DeltaThinkingPart(content="乙")}
        yield "直接"
        yield "回答"

    search = AsyncMock()
    stream, answer, _ = read_events(
        QuestionService(build_agent(FunctionModel(stream_function=respond)), search)
    )
    assert '"type":"reasoning-delta"' in stream
    assert '"type":"text-delta"' in stream
    assert answer.parts[0].text == "甲乙"
    assert answer.parts[1].text == "直接回答"
    search.assert_not_awaited()
