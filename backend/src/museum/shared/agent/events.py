from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from museum.shared.agent.base import ProtocolModel
from museum.shared.agent.items import Item
from museum.shared.agent.turn import Turn


class TurnStarted[T: Turn[Any]](ProtocolModel):
    type: Literal["turn_started"] = "turn_started"
    turn: T


class ItemUpdated[T: Item](ProtocolModel):
    type: Literal["item_updated"] = "item_updated"
    item: T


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


class TurnEvent[Event](ProtocolModel):
    version: Literal[3] = 3
    turn_id: UUID
    sequence: int = Field(ge=1)
    event: Event
