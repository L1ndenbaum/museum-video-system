from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, JsonValue

from museum.shared.agent.base import AgentError, ProtocolModel


class Item(ProtocolModel):
    id: UUID
    kind: str


class UserMessageItem(Item):
    kind: Literal["user_message"] = "user_message"
    text: str


class AgentMessageItem(Item):
    kind: Literal["agent_message"] = "agent_message"
    status: Literal["draft", "completed"]
    text: str


class AgentReasoningItem(Item):
    kind: Literal["reasoning"] = "reasoning"
    status: Literal["draft", "completed"]
    text: str


class ToolCallItem(Item):
    kind: Literal["tool_call"] = "tool_call"
    tool_call_id: str
    name: str
    arguments: dict[str, JsonValue]
    status: Literal["running", "completed", "failed", "interrupted"]
    result_text: str | None = None
    error: AgentError | None = None


type AgentItem = Annotated[
    UserMessageItem | AgentMessageItem | AgentReasoningItem | ToolCallItem,
    Field(discriminator="kind"),
]
