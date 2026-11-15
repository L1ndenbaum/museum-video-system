import asyncio
import json
import re
from contextlib import aclosing
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi.testclient import TestClient
from pydantic_ai.messages import ToolReturnPart
from pydantic_ai.models.function import DeltaThinkingPart, DeltaToolCall, FunctionModel
from starlette.applications import Starlette
from starlette.routing import Route

from museum.modules.analysis.contracts import SearchSegmentsResponse, SegmentHit
from museum.modules.qa.contracts import (
    AnswerItem,
    AskQuestionRequest,
    QAItem,
    QAStreamEvent,
    QATurn,
)
from museum.modules.qa.routes import ask
from museum.modules.qa.service import QuestionService, build_agent
from museum.shared.agent.events import TurnFailed
from museum.shared.agent.session import Session
from museum.shared.http.contracts import AppError


def question_service(search, *answers, on_request=lambda messages: None):
    steps = iter((("search_segments", '{"query":"青铜', '器"}'), *answers))

    async def stream(messages, _info):
        on_request(messages)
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
    assert reset.item == AnswerItem(id=events[-2].item.id, status="draft", text="")
    search_item = events[3].item
    assert search_item.arguments == {"query": "青铜器"}
    assert len(json.loads(search_item.result_text)) == 2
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
    assert frames[-1].event == TurnFailed(code="QA_UNAVAILABLE", message="暂时无法生成回答，请重试")


def test_insufficient_evidence_is_a_completed_empty_answer():
    frames = read_events(
        question_service(
            AsyncMock(return_value=SearchSegmentsResponse(items=[])),
            ("answer_question", '{"paragraphs":', "[]}"),
        )
    )
    assert frames[-2].event.item == AnswerItem(
        id=frames[-2].event.item.id, status="completed", text="", paragraphs=[]
    )
    assert frames[-1].event.type == "turn_completed"


def test_search_failure_preserves_public_error():
    frames = read_events(
        question_service(
            AsyncMock(side_effect=AppError("SEARCH_MODEL_UNAVAILABLE", "检索失败", 503))
        )
    )
    tool = frames[-2].event.item
    assert (tool.status, tool.error.code, tool.result_text) == (
        "failed",
        "SEARCH_MODEL_UNAVAILABLE",
        None,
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
                await anext(frames)
                await started.wait()
            await cancelled.wait()

    asyncio.run(verify())


def test_plain_answer_streams_without_search_or_citations():
    async def respond(_messages, _info):
        yield {0: DeltaThinkingPart(content="甲")}
        yield {0: DeltaThinkingPart(content="乙")}
        yield "直接"
        yield "回答"

    search = AsyncMock()
    frames = read_events(
        QuestionService(build_agent(FunctionModel(stream_function=respond)), search)
    )
    events = list(map(lambda f: f.event, frames))
    thought = events[2].item
    assert (thought.kind, thought.text, thought.status) == ("reasoning", "甲", "draft")
    assert (events[3].item_id, events[3].text) == (thought.id, "乙")
    assert events[4].item == thought.model_copy(update={"text": "甲乙", "status": "completed"})
    assert events[-2].item == AnswerItem(id=events[-2].item.id, status="completed", text="直接回答")
    search.assert_not_awaited()


def test_turn_round_trip_preserves_model_tool_results_and_only_selected_citations():
    first = SegmentHit(
        id=uuid4(),
        video_id=uuid4(),
        filename="片.mp4",
        start_ms=0,
        end_ms=30000,
        summary="",
        transcript="",
        category="展览",
        tags=[],
    )
    second = first.model_copy(update={"id": uuid4(), "start_ms": 30000, "end_ms": 46000})
    search = AsyncMock(
        side_effect=[
            SearchSegmentsResponse(items=[first]),
            SearchSegmentsResponse(items=[second, first]),
        ]
    )
    requests = []
    frames = read_events(
        question_service(
            search,
            ("search_segments", '{"query":', '"铸造"}'),
            ("search_segments", '{"query":', '"青铜器"}'),
            ("search_segments", '{"query":', '"铸造"}'),
            ("answer_question", '{"paragraphs":[{"text":"工艺",', '"sources":[2]}]}'),
            on_request=requests.append,
        )
    )
    assert search.await_count == 2
    updates = filter(lambda e: e.type == "item_updated", map(lambda f: f.event, frames))
    snapshots = dict(map(lambda update: (update.item.id, update.item), updates))
    turn = QATurn(
        id=frames[0].turn_id,
        session_id=frames[0].event.turn.session_id,
        status="completed",
        items=list(snapshots.values()),
    )
    restored = QATurn.model_validate_json(turn.model_dump_json())
    session = Session[QAItem](id=restored.session_id, turns=[restored])
    assert (
        Session[QAItem].model_validate_json(session.model_dump_json()).turns[0].items
        == restored.items
    )
    question, initial, revised, repeat_initial, repeat_revised, answer = restored.items
    assert (question.kind, question.text) == ("user_message", "介绍了什么？")
    assert (initial.arguments, revised.arguments) == ({"query": "青铜器"}, {"query": "铸造"})
    assert (repeat_initial.result_text, repeat_revised.result_text) == (
        initial.result_text,
        revised.result_text,
    )
    model_returns = list(
        filter(lambda part: isinstance(part, ToolReturnPart), requests[-1][-1].parts)
    )
    assert (repeat_revised.tool_call_id, repeat_revised.result_text) == (
        model_returns[0].tool_call_id,
        model_returns[0].model_response_str(),
    )
    assert json.loads(initial.result_text)[0]["segment_id"] == str(first.id)
    candidates = json.loads(revised.result_text)
    cited, uncited = candidates
    assert (cited["source"], uncited["source"], uncited["segment_id"]) == (2, 1, str(first.id))
    assert answer.paragraphs[0].citations == [second]
    reference = answer.paragraphs[0].citations[0]
    assert (cited["segment_id"], cited["start_ms"], cited["end_ms"]) == (
        str(reference.id),
        reference.start_ms,
        reference.end_ms,
    )


def test_model_can_search_and_return_plain_text():
    search = AsyncMock(return_value=SearchSegmentsResponse(items=[]))
    outputs = iter(
        (
            {1: DeltaToolCall(name="search_segments", json_args='{"query":"蜡模"}')},
            "还可以换个词试试。",
        )
    )

    async def respond(_messages, _info):
        yield {0: DeltaThinkingPart(content="一段思考")}
        yield next(outputs)

    frames = read_events(
        QuestionService(build_agent(FunctionModel(stream_function=respond)), search)
    )
    thoughts = list(
        filter(
            lambda f: (
                f.event.type == "item_updated"
                and f.event.item.kind == "reasoning"
                and f.event.item.status == "completed"
            ),
            frames,
        )
    )
    assert len(thoughts) == 2
    assert thoughts[0].event.item.id != thoughts[1].event.item.id
    search.assert_awaited_once()
    assert frames[-2].event.item == AnswerItem(
        id=frames[-2].event.item.id, status="completed", text="还可以换个词试试。"
    )


def test_paragraphs_may_omit_sources_without_lookup():
    async def respond(_messages, _info):
        yield {
            0: DeltaToolCall(
                name="answer_question", json_args='{"paragraphs":[{"text":"整理后的回答"}]}'
            )
        }

    search = AsyncMock()
    frames = read_events(
        QuestionService(build_agent(FunctionModel(stream_function=respond)), search)
    )
    search.assert_not_awaited()
    assert frames[-2].event.item.text == "整理后的回答"
    assert frames[-2].event.item.paragraphs[0].citations == []
    assert frames[-1].event.type == "turn_completed"
