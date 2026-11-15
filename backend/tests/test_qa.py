import asyncio
import re
from contextlib import aclosing
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi.testclient import TestClient
from pydantic_ai.models.function import DeltaToolCall, FunctionModel
from starlette.applications import Starlette
from starlette.routing import Route

from museum.modules.analysis.contracts import SearchSegmentsResponse, SegmentHit
from museum.modules.qa.contracts import AnswerItem, AskQuestionRequest, QAStreamEvent
from museum.modules.qa.routes import ask
from museum.modules.qa.service import QuestionService, build_agent
from museum.shared.agent.protocol import TurnFailed
from museum.shared.http.contracts import AppError


def question_service(search, *answers):
    steps = iter((("search_segments", '{"query":"青铜', '器"}'), *answers))

    async def stream(_messages, _info):
        name, start, end = next(steps)
        yield {0: DeltaToolCall(name=name, json_args=start)}
        yield {0: DeltaToolCall(json_args=end)}

    return QuestionService(build_agent(FunctionModel(stream_function=stream)), search)


def read_events(service):
    response = asyncio.run(ask(AskQuestionRequest(question="介绍了什么？"), service))
    with TestClient(Starlette(routes=[Route("/", lambda _request: response)])) as client:
        frames = re.findall(r"^data: (.+)$", client.get("/").text, re.MULTILINE)
    return list(map(QAStreamEvent.model_validate_json, frames))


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
    frames = read_events(
        question_service(
            search,
            ("answer_question", '{"paragraphs":[{"text":"无效', '草稿","sources":[3]}]}'),
            ("answer_question", '{"paragraphs":[{"text":"失蜡', '法","sources":[2,2]}]}'),
        )
    )
    events = list(map(lambda f: f.event, frames))
    deltas = list(filter(lambda e: e.type == "item_delta", events))
    assert list(map(lambda e: e.text, deltas)) == ["无效", "草稿", "失蜡", "法"]
    reset = events[events.index(deltas[1]) + 1]
    assert reset.item == AnswerItem(id="answer", status="draft", paragraphs=[])
    search_item = events[2].item
    assert (search_item.query, search_item.hit_count) == ("青铜器", 2)
    final = events[-2].item
    assert final.status == "completed"
    assert final.paragraphs[0].citations == [hit]
    assert final.paragraphs[0].text == "失蜡法"
    assert events[-1].type == "turn_completed"
    assert list(map(lambda f: f.sequence, frames)) == list(range(1, len(frames) + 1))
    search.assert_awaited_once()


def test_exhausted_citation_retry_ends_with_failure():
    answer = ("answer_question", '{"paragraphs":[{"text":"无依据",', '"sources":[1]}]}')
    frames = read_events(
        question_service(AsyncMock(return_value=SearchSegmentsResponse(items=[])), answer, answer)
    )
    assert frames[-1].event == TurnFailed(
        code="QA_UNAVAILABLE", message="暂时无法生成有依据的回答，请重试"
    )


def test_insufficient_evidence_is_a_completed_empty_answer():
    frames = read_events(
        question_service(
            AsyncMock(return_value=SearchSegmentsResponse(items=[])),
            ("answer_question", '{"paragraphs":', "[]}"),
        )
    )
    assert frames[-2].event.item == AnswerItem(id="answer", status="completed", paragraphs=[])
    assert frames[-1].event.type == "turn_completed"


def test_search_failure_preserves_public_error():
    frames = read_events(
        question_service(
            AsyncMock(side_effect=AppError("SEARCH_MODEL_UNAVAILABLE", "检索失败", 503))
        )
    )
    assert frames[-1].event == TurnFailed(code="SEARCH_MODEL_UNAVAILABLE", message="检索失败")


def test_closing_stream_cancels_in_flight_search():
    async def verify():
        started, cancelled = asyncio.Event(), asyncio.Event()

        async def search(_query):
            started.set()
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.set()

        async with asyncio.timeout(5):
            async with aclosing(question_service(search).stream("问题")) as frames:
                await anext(frames)
                await anext(frames)
                await started.wait()
            await cancelled.wait()

    asyncio.run(verify())
