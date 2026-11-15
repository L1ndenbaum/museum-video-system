from typing import Literal
from uuid import UUID

from museum.shared.agent.base import AgentError, ProtocolModel
from museum.shared.agent.items import AgentItem


class Turn(ProtocolModel):
    version: Literal[4] = 4
    id: UUID
    session_id: UUID
    status: Literal["running", "completed", "failed", "interrupted", "stopped"]
    items: list[AgentItem]
    error: AgentError | None = None
