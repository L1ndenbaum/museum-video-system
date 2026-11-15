from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from museum.shared.agent.base import ProtocolModel
from museum.shared.agent.items import AgentItem
from museum.shared.agent.turn import Turn


class TurnStarted(ProtocolModel):
    type: Literal["turn_started"] = "turn_started"
    turn: Turn


class TurnSnapshot(ProtocolModel):
    type: Literal["turn_snapshot"] = "turn_snapshot"
    turn: Turn


class ItemUpdated(ProtocolModel):
    type: Literal["item_updated"] = "item_updated"
    item: AgentItem


class ItemDelta(ProtocolModel):
    type: Literal["item_delta"] = "item_delta"
    item_id: UUID
    text: str


class TurnCompleted(ProtocolModel):
    type: Literal["turn_completed"] = "turn_completed"


class TurnFailed(ProtocolModel):
    type: Literal["turn_failed"] = "turn_failed"
    code: str
    message: str


type AgentEvent = Annotated[
    TurnStarted | TurnSnapshot | ItemUpdated | ItemDelta | TurnCompleted | TurnFailed,
    Field(discriminator="type"),
]


class TurnEvent(ProtocolModel):
    version: Literal[4] = 4
    turn_id: UUID
    sequence: int = Field(ge=1)
    event: AgentEvent
