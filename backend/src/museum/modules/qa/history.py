from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from pydantic_ai import CancellationToken
from pydantic_ai.messages import ModelMessage, ModelMessagesTypeAdapter, ModelRequest
from sqlalchemy import delete, func, select, tuple_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from museum.modules.accounts.models import Account
from museum.modules.qa.context import message_history, question_text, ui_messages
from museum.modules.qa.contracts import (
    AskQuestionRequest,
    RunError,
    SessionCursor,
    SessionHistory,
    SessionList,
    SessionSummary,
)
from museum.modules.qa.models import Checkpoint, Conversation, Message, Run, StreamChunk
from museum.shared.http.contracts import AppError

MODEL_TIMEOUT = 55
PAGE_SIZE = 24
INTERRUPTED = RunError(code="QA_INTERRUPTED", message="回答已中断，可以重新提问")


@dataclass
class StartedQuestion:
    session_id: UUID
    run_id: UUID
    history: list[ModelMessage] | None  # 重发只读历史，不再启动模型。


async def find_and_lock_session(
    db: AsyncSession, owner: UUID, session_id: UUID
) -> Conversation | None:
    return await db.scalar(
        select(Conversation)
        .where(Conversation.id == session_id, Conversation.account_id == owner)
        .with_for_update()
    )


async def locked_session(db: AsyncSession, owner: UUID, session_id: UUID) -> Conversation:
    row = await find_and_lock_session(db, owner, session_id)
    if row is None:
        raise AppError("QA_SESSION_NOT_FOUND", "会话不存在", 404)
    return row


async def load_messages(db: AsyncSession, runs: Sequence[Run]) -> dict[UUID, list[ModelMessage]]:
    if not runs:
        return {}
    rows = await db.execute(
        select(Message.run_id, Message.payload)
        .where(
            Message.conversation_id == runs[0].conversation_id,
            Message.run_id.in_([r.id for r in runs]),
        )
        .order_by(Message.seq)
    )
    groups: dict[UUID, list[dict[str, object]]] = defaultdict(list)
    for run_id, payload in rows:
        groups[run_id].append(payload)
    return {r.id: ModelMessagesTypeAdapter.validate_python(groups[r.id]) for r in runs}


def finish(row: Run, status: str, error: RunError | None = None) -> None:
    row.status = status
    row.error = error.model_dump() if error else None
    row.finished_at = datetime.now(UTC)


async def expire(db: AsyncSession, session_id: UUID) -> None:
    row = await db.scalar(
        select(Run).where(
            Run.conversation_id == session_id,
            Run.status == "running",
            Run.deadline_at <= func.now(),
        )
    )
    if row:
        finish(row, "interrupted", INTERRUPTED)
        await db.flush()


class QuestionHistory:
    def __init__(self, engine: AsyncEngine) -> None:
        self.engine = engine
        self.active: dict[UUID, CancellationToken] = {}

    async def sessions(self, owner: UUID, before: SessionCursor | None) -> SessionList:
        query = select(Conversation).where(Conversation.account_id == owner)
        if before:
            query = query.where(
                tuple_(Conversation.last_activity_at, Conversation.id)
                < tuple_(before.last_activity_at, before.id)
            )
        async with AsyncSession(self.engine) as db:
            rows = (
                await db.scalars(
                    query.order_by(
                        Conversation.last_activity_at.desc(), Conversation.id.desc()
                    ).limit(PAGE_SIZE + 1)
                )
            ).all()
            items = [
                SessionSummary.model_validate(row, from_attributes=True) for row in rows[:PAGE_SIZE]
            ]
            cursor = (
                SessionCursor(id=items[-1].id, last_activity_at=items[-1].last_activity_at)
                if len(rows) > PAGE_SIZE
                else None
            )
            return SessionList(items=items, next_cursor=cursor)

    async def page(self, owner: UUID, session_id: UUID, before: int | None) -> SessionHistory:
        async with AsyncSession(self.engine) as db, db.begin():
            await locked_session(db, owner, session_id)
            await expire(db, session_id)
            query = select(Run).where(Run.conversation_id == session_id)
            if before is not None:
                query = query.where(Run.position < before)
            rows = (
                await db.scalars(query.order_by(Run.position.desc()).limit(PAGE_SIZE + 1))
            ).all()
            runs = rows[:PAGE_SIZE]
            grouped = await load_messages(db, runs)
            # 持有会话锁时读取同一份历史，避免与完成事务中删除暂存的操作交错。
            pending = [row.id for row in runs if row.status != "completed"]
            chunks: dict[UUID, list[dict[str, object]]] = defaultdict(list)
            if pending:
                batches = await db.execute(
                    select(StreamChunk.run_id, StreamChunk.payload)
                    .where(StreamChunk.run_id.in_(pending))
                    .order_by(StreamChunk.run_id, StreamChunk.seq)
                )
                for run_id, payload in batches:
                    chunks[run_id].extend(payload)
            return SessionHistory(
                messages=[
                    msg
                    for row in reversed(runs)
                    for msg in ui_messages(row, grouped[row.id], chunks.get(row.id))
                ],
                next_before=runs[-1].position if len(rows) > PAGE_SIZE else None,
            )

    async def start(self, owner: UUID, request: AskQuestionRequest) -> StartedQuestion:
        async with AsyncSession(self.engine) as db, db.begin():
            # 首问没有 session_id。先锁账号，同一请求重发时能找到首次提交的会话。
            if (
                await db.scalar(select(Account.id).where(Account.id == owner).with_for_update())
                is None
            ):
                raise AppError("SESSION_REQUIRED", "请重新登录", 401)
            existing = await db.get(Run, request.run_id)
            now = datetime.now(UTC)
            session_id = request.session_id or (existing.conversation_id if existing else None)
            if session_id:
                session = await locked_session(db, owner, session_id)
                await expire(db, session_id)
            else:
                session = Conversation(
                    account_id=owner,
                    title=request.question[:80],
                    created_at=now,
                    last_activity_at=now,
                )
                db.add(session)
                await db.flush()
            if existing:
                prompt = await db.scalar(
                    select(Message.payload).where(
                        Message.conversation_id == session.id,
                        Message.run_id == request.run_id,
                        Message.seq == existing.position,
                    )
                )
                if (
                    not prompt
                    or question_text(ModelMessagesTypeAdapter.validate_python([prompt])[0])
                    != request.question
                ):
                    raise AppError("QA_RUN_CONFLICT", "本次提问标识已被使用", 409)
                return StartedQuestion(session.id, existing.id, None)

            runs = select(Run).where(Run.conversation_id == session.id)
            if await db.scalar(runs.where(Run.status == "running")):
                raise AppError("QA_RUN_RUNNING", "请等待当前回答完成", 409)
            last = await db.scalar(
                select(func.max(Message.seq)).where(Message.conversation_id == session.id)
            )
            position = (last or 0) + 1
            prior = (
                await db.scalars(
                    runs.where(Run.status == "completed").order_by(Run.position.desc()).limit(12)
                )
            ).all()
            grouped = await load_messages(db, list(reversed(prior)))
            previous = message_history(list(grouped.values()))
            inserted = await db.scalar(
                insert(Run)
                .values(
                    id=request.run_id,
                    conversation_id=session.id,
                    position=position,
                    status="running",
                    started_at=now,
                    deadline_at=now + timedelta(seconds=MODEL_TIMEOUT + 30),
                )
                .on_conflict_do_nothing(index_elements=[Run.id])
                .returning(Run.id)
            )
            if inserted is None:
                raise AppError("QA_RUN_CONFLICT", "本次提问标识已被使用", 409)
            # 提问先落库。用这条尚未回答的请求续跑，避免再次传 prompt 写入两份用户消息。
            question = ModelRequest.user_text_prompt(request.question)
            question.conversation_id = str(session.id)
            question.timestamp = now
            db.add(
                Message(
                    conversation_id=session.id,
                    run_id=request.run_id,
                    seq=position,
                    payload=ModelMessagesTypeAdapter.dump_python([question], mode="json")[0],
                    created_at=now,
                )
            )
            session.last_activity_at = now
            return StartedQuestion(session.id, request.run_id, [*previous, question])

    async def append_chunks(
        self, owner: UUID, start: StartedQuestion, seq: int, payload: list[dict[str, object]]
    ) -> bool:
        """返回成功时事务已提交。删除、过期和跨进程停止后禁止再向该运行写入。"""
        async with AsyncSession(self.engine) as db, db.begin():
            if await find_and_lock_session(db, owner, start.session_id) is None:
                return False
            running = await db.scalar(
                select(Run.id).where(
                    Run.id == start.run_id,
                    Run.conversation_id == start.session_id,
                    Run.status == "running",
                    Run.deadline_at > func.now(),
                )
            )
            if running is None:
                return False
            db.add(
                StreamChunk(run_id=running, seq=seq, payload=payload, created_at=datetime.now(UTC))
            )
        return True

    async def save(
        self,
        owner: UUID,
        start: StartedQuestion,
        messages: Sequence[ModelMessage],
        status: str,
        error: RunError | None = None,
    ) -> bool:
        async with AsyncSession(self.engine) as db, db.begin():
            session = await find_and_lock_session(db, owner, start.session_id)
            if session is None:
                return False
            await expire(db, session.id)
            row = await db.scalar(
                select(Run).where(
                    Run.id == start.run_id,
                    Run.conversation_id == session.id,
                    Run.status == "running",
                )
            )
            if row is None:
                return False
            # 停止请求可能在模型返回后、提交终态前先拿到会话锁。
            token = self.active.get(row.id)
            if token and token.cancelled and status == "completed":
                finish(row, "stopped")
                session.last_activity_at = datetime.now(UTC)
                return False
            # 一次只有一个活动运行。工具边界与终态可能看到相同的前缀，只追加尚未存储的尾部。
            last = await db.scalar(select(func.max(Message.seq)).where(Message.run_id == row.id))
            if last is None:
                raise ValueError("运行缺少已保存的提问")
            tail = list(messages[last - row.position :])
            payloads = ModelMessagesTypeAdapter.dump_python(tail, mode="json")
            now = datetime.now(UTC)
            db.add_all(
                Message(
                    conversation_id=session.id,
                    run_id=row.id,
                    seq=seq,
                    payload=payload,
                    created_at=now,
                )
                for seq, payload in enumerate(payloads, last + 1)
            )
            if status == "completed":
                # 原生消息和终态同时接管历史。事务回滚时原批次也会保留。
                await db.execute(delete(StreamChunk).where(StreamChunk.run_id == row.id))
            if status != "running":
                finish(row, status, error)
                session.last_activity_at = now
            return True

    async def stop(self, owner: UUID, session_id: UUID, run_id: UUID) -> None:
        async with AsyncSession(self.engine) as db, db.begin():
            parent = await locked_session(db, owner, session_id)
            await expire(db, session_id)
            row = await db.scalar(
                select(Run).where(Run.id == run_id, Run.conversation_id == session_id)
            )
            if not row:
                raise AppError("QA_RUN_NOT_FOUND", "运行不存在", 404)
            if row.status == "running":
                if token := self.active.get(run_id):
                    token.cancel()
                else:
                    finish(row, "stopped")
                    parent.last_activity_at = datetime.now(UTC)

    async def delete(self, owner: UUID, session_id: UUID) -> None:
        async with AsyncSession(self.engine) as db, db.begin():
            session = await locked_session(db, owner, session_id)
            runs = select(Run.id).where(Run.conversation_id == session.id)
            await db.execute(delete(StreamChunk).where(StreamChunk.run_id.in_(runs)))
            for table in (Checkpoint, Message, Run):
                await db.execute(delete(table).where(table.conversation_id == session.id))
            await db.delete(session)
