import asyncio
import json
import os
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from itertools import chain
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from anyio import create_memory_object_stream
from postgres_fixture import isolated_database
from pydantic_ai import Agent, CancellationToken
from pydantic_ai.capabilities import ProcessHistory
from pydantic_ai.messages import ModelRequest, ModelResponse, TextPart, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import DeltaThinkingPart, DeltaToolCall, FunctionModel
from pydantic_ai.ui.vercel_ai.response_types import TextDeltaChunk
from sqlalchemy import func, select, text, update
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from uuid6 import uuid7

from museum.modules.accounts.models import Account
from museum.modules.analysis.contracts import SearchSegmentsResponse
from museum.modules.qa.contracts import AskQuestionRequest
from museum.modules.qa.history import QuestionHistory
from museum.modules.qa.models import Checkpoint, Message, Run, StreamChunk
from museum.modules.qa.service import QuestionService, build_agent
from museum.modules.qa.stream import QuestionResponse, batches
from museum.shared.http.contracts import AppError

pytestmark = pytest.mark.skipif(not os.getenv("MUSEUM_TEST_DATABASE_URL"), reason="需要 PostgreSQL")


@asynccontextmanager
async def history_fixture():
    async with isolated_database() as engine:
        owner = uuid4()
        async with AsyncSession(engine) as db, db.begin():
            db.add(Account(id=owner, username="reader", password_hash="unused"))
        yield QuestionHistory(engine), owner


def prompt(session_id=None):
    return AskQuestionRequest(run_id=uuid7(), session_id=session_id, question="工艺是什么？")


def tool_messages():
    hit = {
        "source": 1,
        "segment_id": str(uuid4()),
        "filename": "蜡模.mp4",
        "start_ms": 30000,
        "end_ms": 46000,
        "summary": "用蜡制作模型",
    }
    return [
        ModelResponse(parts=[ToolCallPart("search_segments", {"query": "蜡模"}, "search")]),
        ModelRequest(parts=[ToolReturnPart("search_segments", [hit], "search")]),
    ]


def test_duplicate_sends_and_incremental_saves_preserve_message_identity_and_citations():
    async def verify():
        async with history_fixture() as (history, owner):
            body = prompt()
            first, duplicate = await asyncio.gather(
                history.start(owner, body), history.start(owner, body)
            )
            assert sorted([first.history is None, duplicate.history is None]) == [False, True]
            assert first.session_id == duplicate.session_id
            session = first.session_id
            replay = await history.start(owner, body)
            assert (
                await read(QuestionResponse(owner, replay, history, AsyncMock()))
                == "data: [DONE]\n\n"
            )
            with pytest.raises(AppError, match="标识已被使用"):
                await history.start(owner, body.model_copy(update={"question": "另一个问题"}))
            with pytest.raises(AppError, match="等待"):
                await history.start(owner, prompt(session))

            tools = tool_messages()
            assert await history.save(owner, first, tools, "running")
            rows = select(Message.id, Message.seq, Message.payload).order_by(Message.seq)
            async with AsyncSession(history.engine) as db:
                before = (await db.execute(rows)).all()
            assert len(before) == 3
            text = "失蜡法[片段 1](#source-1)"
            assert await history.save(
                owner, first, [*tools, ModelResponse(parts=[TextPart(text)])], "completed"
            )
            reopened = QuestionHistory(history.engine)
            user, answer = (await reopened.page(owner, session, None)).messages
            assert user.parts[0].text == body.question
            assert answer.parts[0].output == tools[1].parts[0].content
            assert answer.parts[1].text == text
            assert answer.metadata.status == "completed"
            followup = await reopened.start(owner, prompt(session))
            assert followup.history[1].text == "失蜡法《蜡模.mp4》30000–46000 毫秒，用蜡制作模型"
            assert (await reopened.page(owner, session, 5)).messages == [user, answer]
            async with AsyncSession(history.engine) as db:
                after = (await db.execute(rows)).all()
                assert before == after[:3]
                assert list(map(lambda row: row.seq, after)) == [1, 2, 3, 4, 5]
                assert after[4].payload["kind"] == "request"
            stranger = uuid4()
            assert (await reopened.sessions(stranger, None)).items == []
            with pytest.raises(AppError, match="会话不存在"):
                await reopened.page(stranger, session, None)
            with pytest.raises(AppError, match="会话不存在"):
                await reopened.delete(stranger, session)
            with pytest.raises(AppError, match="会话不存在"):
                await reopened.stop(stranger, session, followup.run_id)

    asyncio.run(verify())


def test_checkpoint_both_boundaries_belong_to_session_and_deletion_rejects_late_writes():
    async def checkpoint(history, session, trigger, covered):
        async with AsyncSession(history.engine) as db, db.begin():
            db.add(
                Checkpoint(
                    conversation_id=session,
                    triggered_at_seq=trigger,
                    covered_through_seq=covered,
                    summary={"text": "摘要"},
                    created_at=datetime.now(UTC),
                )
            )

    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            session = start.session_id
            tools = tool_messages()
            await history.save(owner, start, tools, "running")
            await checkpoint(history, session, 3, 1)
            other = await history.start(owner, prompt())
            with pytest.raises(IntegrityError):
                await checkpoint(history, other.session_id, 3, 1)
            with pytest.raises(IntegrityError):
                await checkpoint(history, session, 2, 3)
            assert not await history.append_chunks(uuid4(), other, 1, [{"type": "start"}])
            assert await history.append_chunks(owner, other, 1, [{"type": "start"}])
            await history.delete(owner, other.session_id)
            assert not await history.append_chunks(owner, other, 2, [{"type": "start-step"}])
            await asyncio.gather(
                history.save(owner, start, tools, "completed"), history.delete(owner, session)
            )
            assert not await history.save(owner, start, tools, "completed")
            async with AsyncSession(history.engine) as db:
                assert await db.scalar(select(func.count()).select_from(StreamChunk)) == 0
                assert await db.scalar(select(func.count()).select_from(Checkpoint)) == 0
                assert await db.scalar(select(func.count()).select_from(Message)) == 0
                assert await db.scalar(select(func.count()).select_from(Run)) == 0

    asyncio.run(verify())


@pytest.mark.parametrize("termination", ["stopped", "interrupted"])
def test_finished_run_rejects_late_results(termination):
    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            chunk = {"type": "text-delta", "id": "a", "delta": "部分内容"}
            assert await history.append_chunks(owner, start, 1, [chunk])
            await endings[termination](history, owner, start)
            assert not await history.append_chunks(owner, start, 2, [chunk])
            assert not await history.save(owner, start, tool_messages(), "completed")
            restored = (await history.page(owner, start.session_id, None)).messages[-1]
            assert restored.metadata.status == termination
            assert restored.stream_chunks == [chunk]
            assert not restored.parts
            following = await history.start(owner, prompt(start.session_id))
            assert len(following.history) == 1

    async def stopped(history, owner, start):
        await history.stop(owner, start.session_id, start.run_id)

    async def expired(history, owner, start):
        async with history.engine.begin() as conn:
            await conn.execute(
                update(Run).where(Run.id == start.run_id).values(deadline_at=func.now())
            )

    endings = {"stopped": stopped, "interrupted": expired}
    asyncio.run(verify())


def test_stop_before_final_commit_wins_over_late_success():
    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            history.active[start.run_id] = CancellationToken()
            await history.stop(owner, start.session_id, start.run_id)
            answer = ModelResponse(parts=[TextPart("迟到的结果")])
            assert not await history.save(owner, start, [answer], "completed")
            saved = (await history.page(owner, start.session_id, None)).messages[-1]
            assert saved.metadata.status == "stopped"
            assert not saved.parts

    asyncio.run(verify())


def test_disconnect_before_model_starts_releases_session():
    async def broken_connection(_frame):
        raise OSError("连接已断开")

    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            response = QuestionResponse(owner, start, history, AsyncMock())
            with pytest.raises(OSError):
                await response.stream_response(broken_connection)
            saved = (await history.page(owner, start.session_id, None)).messages[-1]
            assert saved.metadata.status == "interrupted"
            assert (await history.start(owner, prompt(start.session_id))).history

    asyncio.run(verify())


async def read(response):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=response), base_url="http://test"
    ) as client:
        return (await client.get("/")).text


def test_cancel_during_search_stops_model_and_releases_session():
    async def verify():
        async with asyncio.timeout(8), history_fixture() as (history, owner):
            started, cancelled = asyncio.Event(), asyncio.Event()

            async def search(_query):
                started.set()
                try:
                    await asyncio.Event().wait()
                finally:
                    cancelled.set()

            async def model(_messages, _info):
                yield {0: DeltaToolCall(name="search_segments", json_args='{"query":"陶器"}')}

            start = await history.start(owner, prompt())
            service = QuestionService(build_agent(FunctionModel(stream_function=model)), search)
            task = asyncio.create_task(read(QuestionResponse(owner, start, history, service)))
            await started.wait()
            await history.stop(owner, start.session_id, start.run_id)
            assert '"type":"abort"' in await task
            await cancelled.wait()
            result = (await history.page(owner, start.session_id, None)).messages[-1]
            assert result.metadata.status == "stopped"
            assert (await history.start(owner, prompt(start.session_id))).history

    asyncio.run(verify())


def test_disconnect_after_search_keeps_tool_output():
    async def verify():
        async with asyncio.timeout(8), history_fixture() as (history, owner):
            answering = asyncio.Event()

            async def search(_messages, _info):
                yield {0: DeltaToolCall(name="search_segments", json_args='{"query":"陶器"}')}

            async def answer(_messages, _info):
                answering.set()
                await asyncio.Event().wait()
                yield "回答"

            responses = iter((search, answer))

            def model(messages, info):
                return next(responses)(messages, info)

            start = await history.start(owner, prompt())
            service = QuestionService(
                build_agent(FunctionModel(stream_function=model)),
                AsyncMock(return_value=SearchSegmentsResponse(items=[])),
            )
            task = asyncio.create_task(read(QuestionResponse(owner, start, history, service)))
            await answering.wait()
            task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await task
            saved = (await history.page(owner, start.session_id, None)).messages[-1]
            assert saved.metadata.status == "interrupted"
            assert saved.parts[0].output == []
            assert (await history.start(owner, prompt(start.session_id))).history

    asyncio.run(verify())


def test_history_trimming_does_not_erase_tool_exchange_in_storage():
    async def verify():
        async with history_fixture() as (history, owner):
            steps = iter(({0: DeltaToolCall(name="lookup", json_args="{}")}, "回答"))

            async def model(_messages, _info):
                yield next(steps)

            agent = Agent(
                FunctionModel(stream_function=model),
                capabilities=[ProcessHistory(lambda messages: messages[-1:])],
            )

            @agent.tool_plain
            def lookup() -> str:
                return "证据"

            start = await history.start(owner, prompt())
            result = await read(
                QuestionResponse(owner, start, history, QuestionService(agent, AsyncMock()))
            )
            assert '"type":"finish"' in result
            async with AsyncSession(history.engine) as db:
                messages = (await db.scalars(select(Message.payload).order_by(Message.seq))).all()
            assert list(map(lambda msg: msg["parts"][0]["part_kind"], messages)) == [
                "user-prompt",
                "tool-call",
                "tool-return",
                "text",
            ]

    asyncio.run(verify())


def test_sse_is_backed_by_committed_chunks_until_atomic_handover():
    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            steps = iter(
                (
                    (
                        {0: DeltaThinkingPart(content="查找")},
                        {1: DeltaToolCall(name="search_segments", json_args='{"query":"蜡模"}')},
                    ),
                    ("使用", "失蜡法"),
                )
            )

            async def model(_messages, _info):
                first, second = next(steps)
                yield first
                yield second

            snapshots = {}

            async def send(frame):
                # 逐次在 ASGI 发送处开独立事务，不能靠流结束后的库状态推断发送时序。
                async with AsyncSession(history.engine) as db:
                    rows = await db.scalars(select(StreamChunk.payload).order_by(StreamChunk.seq))
                    saved = list(chain.from_iterable(rows))
                    status = await db.scalar(select(Run.status))
                    last = await db.scalar(
                        select(Message.payload).order_by(Message.seq.desc()).limit(1)
                    )
                snapshots[frame.get("body", b"")] = (saved, status, last)

            service = QuestionService(
                build_agent(FunctionModel(stream_function=model)),
                AsyncMock(return_value=SearchSegmentsResponse(items=[])),
            )
            await QuestionResponse(owner, start, history, service).stream_response(send)

            def at(kind):
                key = next(filter(lambda body: b'"type":"' + kind + b'"' in body, snapshots))
                return snapshots[key]

            reasoning = at(b"reasoning-delta")[0]
            assert (
                next(filter(lambda part: part["type"] == "reasoning-delta", reasoning))["delta"]
                == "查找"
            )
            assert at(b"tool-input-available")[0][-1]["input"] == {"query": "蜡模"}
            assert at(b"tool-output-available")[0][-1]["output"] == []
            saved, status, _ = at(b"text-end")
            assert status == "running"
            assert list(map(lambda part: part.get("delta"), saved[-3:])) == ["使用", "失蜡法", None]
            saved, status, last = at(b"finish")
            assert (saved, status, last["parts"][0]["content"]) == ([], "completed", "使用失蜡法")
            restored = (await history.page(owner, start.session_id, None)).messages[-1]
            assert restored.stream_chunks is None
            assert restored.parts[-1].text == "使用失蜡法"

    asyncio.run(verify())


@pytest.mark.parametrize(
    ("trigger", "published"),
    [
        (
            """AFTER INSERT ON museum_agent_stream_chunks
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
        WHEN (NEW.payload @> '[{"type":"text-delta"}]'::jsonb)""",
            False,
        ),
        (
            """AFTER UPDATE ON museum_agent_runs
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
        WHEN (NEW.status='completed')""",
            True,
        ),
    ],
)
def test_commit_failure_never_publishes_uncommitted_content_or_loses_previous_batches(
    trigger, published
):
    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, prompt())
            async with history.engine.begin() as db:
                # 延迟触发器让 INSERT/UPDATE 成功，直到 COMMIT 才报错。
                await db.execute(
                    text("""
                    CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$
                    BEGIN RAISE EXCEPTION 'commit rejected'; END; $$
                """)
                )
                await db.exec_driver_sql(
                    "CREATE CONSTRAINT TRIGGER fail_commit "
                    + trigger
                    + " EXECUTE FUNCTION fail_commit()"
                )

            async def model(_messages, _info):
                yield "partial-answer"

            service = QuestionService(
                build_agent(FunctionModel(stream_function=model)), AsyncMock()
            )
            sent = []

            async def send(frame):
                sent.append(frame.get("body", b""))

            with pytest.raises(DBAPIError, match="commit rejected"):
                await QuestionResponse(owner, start, history, service).stream_response(send)
            body = b"".join(sent)
            assert (b"partial-answer" in body) is published
            assert b'"type":"finish"' not in body
            assert b"[DONE]" not in body
            restored = (
                await QuestionHistory(history.engine).page(owner, start.session_id, None)
            ).messages[-1]
            assert restored.metadata.status == "interrupted"
            assert ("partial-answer" in json.dumps(restored.stream_chunks)) is published
            assert restored.stream_chunks[0]["type"] == "start"

    asyncio.run(verify())


def test_idle_stream_flushes_pending_deltas_without_cancelling_the_next_read():
    async def verify():
        output, source = create_memory_object_stream(3)
        first = TextDeltaChunk(id="first", delta="甲")
        second = TextDeltaChunk(id="first", delta="乙")
        async with asyncio.timeout(3), output, source:
            output.send_nowait(first)
            output.send_nowait(second)
            grouped = batches(source)
            assert await anext(grouped) == [first, second]
            large = TextDeltaChunk(id="first", delta="字" * 1400)
            output.send_nowait(large)
            output.send_nowait(first)
            assert await anext(grouped) == [large]
            await grouped.aclose()

    asyncio.run(verify())
