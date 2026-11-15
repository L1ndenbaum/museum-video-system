from typing import Generic, Literal
from uuid import UUID

from museum.shared.agent.base import AgentError, ProtocolModel
from museum.shared.agent.items import ItemT


class Turn(ProtocolModel, Generic[ItemT]):  # noqa: UP046 — Python 3.12 的类型参数默认值使用 TypeVar
    version: Literal[3] = 3
    id: UUID
    session_id: UUID
    status: Literal["running", "completed", "failed", "interrupted", "stopped"]
    items: list[ItemT]
    error: AgentError | None = None
