import asyncio
import json
import os
from contextlib import aclosing, asynccontextmanager
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from postgres_fixture import isolated_database
from pydantic_ai.models.function import DeltaToolCall, FunctionModel
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from uuid6 import uuid7

from museum.modules.accounts.models import Account
from museum.modules.analysis.contracts import SearchSegmentsResponse
from museum.modules.qa.context import message_history
from museum.modules.qa.contracts import AskQuestionRequest
from museum.modules.qa.history import QuestionHistory
from museum.modules.qa.models import ConversationItem, ConversationTurn
from museum.modules.qa.service import QuestionService, build_agent
from museum.modules.qa.stream import persisted_events
from museum.shared.agent.items import AgentMessageItem, ToolCallItem
from museum.shared.http.contracts import AppError

pytestmark = pytest.mark.skipif(not os.getenv("MUSEUM_TEST_DATABASE_URL"), reason="需要 PostgreSQL")


@asynccontextmanager
async def history_fixture():
    async with isolated_database() as engine:
        owner = uuid4()
        async with AsyncSession(engine) as db, db.begin():
            db.add(Account(id=owner, username="reader", password_hash="unused"))
        yield QuestionHistory(engine), owner


def test_duplicate_sends_share_one_turn_and_history_preserves_clip_for_followup():
    async def verify():
        async with history_fixture() as (history, owner):
            body = AskQuestionRequest(turn_id=uuid7(), question="工艺是什么？")
            first, duplicate = await asyncio.gather(
                history.start(owner, body), history.start(owner, body)
            )
            assert sorted([first.created, duplicate.created]) == [False, True]
            assert first.turn == duplicate.turn
            turn = first.turn
            segment = str(uuid4())
            result = json.dumps(
                [
                    {
                        "source": 1,
                        "segment_id": segment,
                        "filename": "蜡模.mp4",
                        "start_ms": 30000,
                        "end_ms": 46000,
                        "summary": "用蜡制作模型",
                    }
                ]
            )
            tool = ToolCallItem(
                id=uuid7(),
                tool_call_id="search",
                name="search_segments",
                arguments={},
                status="completed",
                result_text=result,
            )
            answer = AgentMessageItem(
                id=uuid7(), status="completed", text="失蜡法[片段](#source-1)"
            )
            await history.save(owner, turn, [(2, tool), (3, answer)], "completed")
            reopened = QuestionHistory(history.engine)
            page = await reopened.page(owner, turn.session_id, None)
            assert page.turns[0].items == [turn.items[0], tool, answer]
            followup = await reopened.start(
                owner,
                AskQuestionRequest(
                    session_id=turn.session_id, turn_id=uuid7(), question="刚才那段叫什么？"
                ),
            )
            assert (
                message_history(followup.previous)[1].parts[0].content
                == "失蜡法《蜡模.mp4》30000–46000 毫秒，用蜡制作模型"
            )
            stranger = uuid4()
            assert (await reopened.sessions(stranger, None)).items == []
            with pytest.raises(AppError, match="会话不存在"):
                await reopened.page(stranger, turn.session_id, None)
            with pytest.raises(AppError, match="会话不存在"):
                await reopened.delete(stranger, turn.session_id)

    asyncio.run(verify())


def test_session_deletion_and_late_tool_write_leave_no_children():
    async def verify():
        async with history_fixture() as (history, owner):
            turn = (
                await history.start(owner, AskQuestionRequest(turn_id=uuid7(), question="搜索"))
            ).turn
            tool = ToolCallItem(
                id=uuid7(),
                tool_call_id="search",
                name="search_segments",
                arguments={},
                status="running",
            )
            await asyncio.gather(
                history.save(owner, turn, [(2, tool)]), history.delete(owner, turn.session_id)
            )
            assert not await history.save(owner, turn, [(2, tool)])
            async with AsyncSession(history.engine) as db:
                assert await db.scalar(select(func.count()).select_from(ConversationItem)) == 0
                assert await db.scalar(select(func.count()).select_from(ConversationTurn)) == 0

    asyncio.run(verify())


@pytest.mark.parametrize("termination", ["stopped", "interrupted"])
def test_finished_turn_rejects_late_results(termination):
    async def verify():
        async with history_fixture() as (history, owner):
            turn = (
                await history.start(owner, AskQuestionRequest(turn_id=uuid7(), question="搜索"))
            ).turn
            tool = ToolCallItem(
                id=uuid7(),
                tool_call_id="search",
                name="search_segments",
                arguments={},
                status="running",
            )
            await history.save(owner, turn, [(2, tool)])
            await endings[termination](history, owner, turn)
            assert not await history.save(owner, turn, [], "completed")
            restored = (await history.page(owner, turn.session_id, None)).turns[0]
            assert restored.status == termination
            assert restored.items[1].status == "interrupted"

    async def stopped(history, owner, turn):
        await history.stop(owner, turn.session_id, turn.id)

    async def expired(history, owner, turn):
        async with history.engine.begin() as conn:
            await conn.execute(
                update(ConversationTurn)
                .where(ConversationTurn.id == turn.id)
                .values(deadline_at=func.now())
            )

    endings = {"stopped": stopped, "interrupted": expired}
    asyncio.run(verify())


def test_disconnect_keeps_tool_result_and_allows_another_turn():
    responses = iter(
        ({0: DeltaToolCall(name="search_segments", json_args='{"query":"陶器"}')}, "未找到片段")
    )

    async def verify():
        async with history_fixture() as (history, owner):
            start = await history.start(owner, AskQuestionRequest(turn_id=uuid7(), question="搜索"))
            search = AsyncMock(return_value=SearchSegmentsResponse(items=[]))
            model = FunctionModel(stream_function=search_stream)
            runner = QuestionService(build_agent(model), search)
            async with aclosing(persisted_events(owner, start, history, runner)) as stream:
                await anext(stream)
                await anext(stream)
                await anext(stream)
                result = await anext(stream)
                assert result.event.item.result_text == "[]"
            saved = (await history.page(owner, start.turn.session_id, None)).turns[0]
            assert saved.status == "interrupted"
            assert saved.items[1] == result.event.item
            following = await history.start(
                owner,
                AskQuestionRequest(
                    session_id=start.turn.session_id, turn_id=uuid7(), question="下一个问题"
                ),
            )
            assert following.created

    async def search_stream(_messages, _info):
        yield next(responses)

    asyncio.run(verify())
