from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, select, tuple_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession
from uuid6 import uuid7

from museum.modules.accounts.models import Account
from museum.modules.qa.contracts import (
    AskQuestionRequest,
    SessionCursor,
    SessionHistory,
    SessionList,
    SessionSummary,
)
from museum.modules.qa.models import Conversation, ConversationItem, ConversationTurn
from museum.shared.agent.base import AgentError
from museum.shared.agent.items import AgentItem, UserMessageItem
from museum.shared.agent.turn import Turn
from museum.shared.http.contracts import AppError

MODEL_TIMEOUT = 55
PAGE_SIZE = 24
INTERRUPTED = AgentError(code="QA_INTERRUPTED", message="回答已中断，可以重新提问")


@dataclass
class StartedQuestion:
    turn: Turn
    previous: list[Turn]
    created: bool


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


async def load_turns(db: AsyncSession, rows: Sequence[ConversationTurn]) -> list[Turn]:
    if not rows:
        return []
    items = await db.scalars(
        select(ConversationItem)
        .where(ConversationItem.turn_id.in_([row.id for row in rows]))
        .order_by(ConversationItem.turn_id, ConversationItem.position)
    )
    groups: dict[UUID, list[dict[str, object]]] = defaultdict(list)
    for item in items:
        groups[item.turn_id].append({**item.payload, "id": item.id, "kind": item.kind})
    return [
        Turn.model_validate(
            dict(
                id=row.id,
                version=row.protocol_version,
                session_id=row.session_id,
                status=row.status,
                error=row.error,
                items=groups[row.id],
            )
        )
        for row in rows
    ]


async def finish(
    db: AsyncSession, row: ConversationTurn, status: str, error: AgentError | None
) -> None:
    row.status = status
    row.error = error.model_dump() if error else None
    row.finished_at = datetime.now(UTC)
    if status in ("stopped", "interrupted", "failed"):
        tools = await db.scalars(
            select(ConversationItem).where(
                ConversationItem.turn_id == row.id, ConversationItem.kind == "tool_call"
            )
        )
        for item in tools:
            if item.payload.get("status") == "running":
                item.payload = {**item.payload, "status": "interrupted"}


async def expire(db: AsyncSession, session_id: UUID) -> None:
    row = await db.scalar(
        select(ConversationTurn).where(
            ConversationTurn.session_id == session_id,
            ConversationTurn.status == "running",
            ConversationTurn.deadline_at <= func.now(),
        )
    )
    if row:
        await finish(db, row, "interrupted", INTERRUPTED)
        await db.flush()


class QuestionHistory:
    def __init__(self, engine: AsyncEngine) -> None:
        self.engine = engine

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
            query = select(ConversationTurn).where(ConversationTurn.session_id == session_id)
            if before is not None:
                query = query.where(ConversationTurn.position < before)
            rows = (
                await db.scalars(
                    query.order_by(ConversationTurn.position.desc()).limit(PAGE_SIZE + 1)
                )
            ).all()
            turns = await load_turns(db, list(reversed(rows[:PAGE_SIZE])))
            return SessionHistory(
                turns=turns,
                next_before=rows[PAGE_SIZE - 1].position if len(rows) > PAGE_SIZE else None,
            )

    async def start(self, owner: UUID, request: AskQuestionRequest) -> StartedQuestion:
        async with AsyncSession(self.engine) as db, db.begin():
            # 首问没有 session_id。先锁账号，同一请求重发时能找到首次提交的会话。
            if (
                await db.scalar(select(Account.id).where(Account.id == owner).with_for_update())
                is None
            ):
                raise AppError("SESSION_REQUIRED", "请重新登录", 401)
            existing = await db.get(ConversationTurn, request.turn_id)
            now = datetime.now(UTC)
            session_id = request.session_id or (existing.session_id if existing else None)
            if session_id:
                session = await locked_session(db, owner, session_id)
                await expire(db, session_id)
            else:
                session = Conversation(
                    id=uuid7(),
                    account_id=owner,
                    title=request.question[:80],
                    created_at=now,
                    last_activity_at=now,
                )
                db.add(session)
                await db.flush()
            if existing:
                if existing.session_id != session.id:
                    raise AppError("QA_TURN_CONFLICT", "本次提问标识已被使用", 409)
                # 等待会话锁期间，停止或删除可能已先提交。
                await db.refresh(existing)
                (snapshot,) = await load_turns(db, [existing])
                first = snapshot.items[0]
                if not isinstance(first, UserMessageItem) or first.text != request.question:
                    raise AppError("QA_TURN_CONFLICT", "本次提问标识已被使用", 409)
                return StartedQuestion(snapshot, [], False)
            turns = select(ConversationTurn).where(ConversationTurn.session_id == session.id)
            if await db.scalar(turns.where(ConversationTurn.status == "running")):
                raise AppError("QA_TURN_RUNNING", "请等待当前回答完成", 409)
            last = await db.scalar(
                select(func.max(ConversationTurn.position)).where(
                    ConversationTurn.session_id == session.id
                )
            )
            prior = (
                await db.scalars(
                    turns.where(ConversationTurn.status == "completed")
                    .order_by(ConversationTurn.position.desc())
                    .limit(12)
                )
            ).all()
            previous = await load_turns(db, list(reversed(prior)))
            user = UserMessageItem(id=uuid7(), text=request.question)
            turn = Turn(id=request.turn_id, session_id=session.id, status="running", items=[user])
            inserted = await db.scalar(
                insert(ConversationTurn)
                .values(
                    id=turn.id,
                    session_id=session.id,
                    position=(last or 0) + 1,
                    protocol_version=turn.version,
                    status="running",
                    started_at=now,
                    deadline_at=now + timedelta(seconds=MODEL_TIMEOUT + 30),
                )
                .on_conflict_do_nothing(index_elements=[ConversationTurn.id])
                .returning(ConversationTurn.id)
            )
            if inserted is None:
                # 不同账号可并发提交同一外部 ID，冲突时回滚首次提问创建的会话。
                raise AppError("QA_TURN_CONFLICT", "本次提问标识已被使用", 409)
            db.add(
                ConversationItem(
                    id=user.id,
                    turn_id=turn.id,
                    position=1,
                    kind=user.kind,
                    payload={"text": user.text},
                )
            )
            session.last_activity_at = now
            return StartedQuestion(turn, previous, True)

    async def save(
        self,
        owner: UUID,
        turn: Turn,
        changes: Sequence[tuple[int, AgentItem]],
        status: str = "running",
        error: AgentError | None = None,
    ) -> bool:
        async with AsyncSession(self.engine) as db, db.begin():
            # 删除与所有写入拿同一把行锁，迟到的投影不能重建已删除的子行。
            session = await find_and_lock_session(db, owner, turn.session_id)
            if session is None:
                return False
            await expire(db, session.id)
            row = await db.scalar(
                select(ConversationTurn).where(
                    ConversationTurn.id == turn.id,
                    ConversationTurn.session_id == session.id,
                    ConversationTurn.status == "running",
                )
            )
            if row is None:
                return False
            for position, item in changes:
                data = item.model_dump(mode="json", exclude={"kind", "id"})
                record = await db.get(ConversationItem, item.id)
                if record is None:
                    db.add(
                        ConversationItem(
                            id=item.id,
                            turn_id=row.id,
                            position=position,
                            kind=item.kind,
                            payload=data,
                        )
                    )
                elif (record.turn_id, record.kind, record.position) == (
                    row.id,
                    item.kind,
                    position,
                ):
                    record.payload = data
                else:
                    raise ValueError("消息归属或顺序发生变化")
            if status != "running":
                await finish(db, row, status, error)
                session.last_activity_at = datetime.now(UTC)
            return True

    async def snapshot(self, owner: UUID, session_id: UUID, turn_id: UUID) -> Turn | None:
        async with AsyncSession(self.engine) as db, db.begin():
            parent = await find_and_lock_session(db, owner, session_id)
            if parent is None:
                return None
            row = await db.scalar(
                select(ConversationTurn).where(
                    ConversationTurn.id == turn_id, ConversationTurn.session_id == parent.id
                )
            )
            if row is None:
                return None
            (restored,) = await load_turns(db, [row])
            return restored

    async def stop(self, owner: UUID, session_id: UUID, turn_id: UUID) -> Turn:
        async with AsyncSession(self.engine) as db, db.begin():
            parent = await locked_session(db, owner, session_id)
            await expire(db, session_id)
            row = await db.scalar(
                select(ConversationTurn).where(
                    ConversationTurn.id == turn_id, ConversationTurn.session_id == session_id
                )
            )
            if not row:
                raise AppError("QA_TURN_NOT_FOUND", "轮次不存在", 404)
            if row.status == "running":
                await finish(db, row, "stopped", None)
                parent.last_activity_at = datetime.now(UTC)
            (snapshot,) = await load_turns(db, [row])
            return snapshot

    async def delete(self, owner: UUID, session_id: UUID) -> None:
        async with AsyncSession(self.engine) as db, db.begin():
            session = await locked_session(db, owner, session_id)
            children = select(ConversationTurn.id).where(ConversationTurn.session_id == session.id)
            await db.execute(delete(ConversationItem).where(ConversationItem.turn_id.in_(children)))
            await db.execute(
                delete(ConversationTurn).where(ConversationTurn.session_id == session.id)
            )
            await db.delete(session)
