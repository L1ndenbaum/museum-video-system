from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProtocolModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class UserMessage(ProtocolModel):
    id: str
    kind: Literal["user_message"] = "user_message"
    text: str


class ToolCall(ProtocolModel):
    id: str
    kind: Literal["tool_call"] = "tool_call"
    name: str
    status: Literal["running", "completed", "failed"]


class AgentMessage[Paragraph](ProtocolModel):
    id: str
    kind: Literal["agent_message"] = "agent_message"
    status: Literal["draft", "completed"]
    paragraphs: list[Paragraph]


class TurnStarted(ProtocolModel):
    type: Literal["turn_started"] = "turn_started"
    user: UserMessage


class ItemUpdated[Item](ProtocolModel):
    type: Literal["item_updated"] = "item_updated"
    item: Item


class ItemDelta(ProtocolModel):
    type: Literal["item_delta"] = "item_delta"
    item_id: str
    paragraph_index: int = Field(ge=0)
    text: str


class TurnCompleted(ProtocolModel):
    type: Literal["turn_completed"] = "turn_completed"


class TurnFailed(ProtocolModel):
    type: Literal["turn_failed"] = "turn_failed"
    code: str
    message: str


class TurnEvent[Event](ProtocolModel):
    version: Literal[1] = 1
    turn_id: UUID
    sequence: int = Field(ge=1)
    event: Event
