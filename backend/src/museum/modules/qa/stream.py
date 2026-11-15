from collections.abc import AsyncGenerator
from contextlib import aclosing
from time import monotonic
from uuid import UUID

from anyio import CancelScope

from museum.modules.qa.history import INTERRUPTED, QuestionHistory, StartedQuestion
from museum.modules.qa.service import QuestionService
from museum.shared.agent.base import AgentError
from museum.shared.agent.events import (
    ItemDelta,
    ItemUpdated,
    TurnCompleted,
    TurnEvent,
    TurnFailed,
    TurnSnapshot,
)
from museum.shared.agent.items import (
    AgentItem,
    AgentMessageItem,
    AgentReasoningItem,
    UserMessageItem,
)
from museum.shared.agent.turn import Turn


def snapshot(turn: Turn, sequence: int = 1) -> TurnEvent:
    return TurnEvent(turn_id=turn.id, sequence=sequence, event=TurnSnapshot(turn=turn))


async def persisted_events(
    owner: UUID, start: StartedQuestion, history: QuestionHistory, service: QuestionService
) -> AsyncGenerator[TurnEvent]:
    turn = start.turn
    if not start.created:
        yield snapshot(turn)
        return
    positions = {item.id: pos for pos, item in enumerate(turn.items, 1)}
    items: dict[UUID, AgentItem] = {item.id: item for item in turn.items}
    dirty: dict[UUID, tuple[int, AgentItem]] = {}
    last_flush = monotonic()
    ended = False
    try:
        async with aclosing(service.stream(turn, start.previous)) as events:
            async for frame in events:
                event = frame.event
                status = "running"
                error = None
                flush = False
                if isinstance(event, ItemUpdated) and not isinstance(event.item, UserMessageItem):
                    item = event.item
                    items[item.id] = item
                    dirty[item.id] = (positions.setdefault(item.id, len(positions) + 1), item)
                    # 已校验的最终文本随 Turn 终态原子提交。
                    flush = not (isinstance(item, AgentMessageItem) and item.status == "completed")
                elif isinstance(event, ItemDelta):
                    draft = items[event.item_id]
                    if not isinstance(draft, (AgentMessageItem, AgentReasoningItem)):
                        raise ValueError("消息类型不支持文本增量")
                    updated = draft.model_copy(update={"text": draft.text + event.text})
                    items[draft.id] = updated
                    dirty[draft.id] = (positions[draft.id], updated)
                    flush = monotonic() - last_flush >= 0.75
                elif isinstance(event, (TurnCompleted, TurnFailed)):
                    status = "completed" if isinstance(event, TurnCompleted) else "failed"
                    if isinstance(event, TurnFailed):
                        error = AgentError(code=event.code, message=event.message)
                    flush = True
                if flush:
                    saved = await history.save(owner, turn, list(dirty.values()), status, error)
                    dirty.clear()
                    last_flush = monotonic()
                    if not saved:
                        ended = True
                        found = await history.snapshot(owner, turn.session_id, turn.id)
                        if found:
                            yield snapshot(found, frame.sequence)
                        return
                    ended = status != "running"
                yield frame
    finally:
        if not ended:
            # Starlette 断开连接会取消迭代器；给最后一次短事务独立的取消边界。
            with CancelScope(shield=True):
                await history.save(owner, turn, list(dirty.values()), "interrupted", INTERRUPTED)
