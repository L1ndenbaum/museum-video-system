from typing import Annotated

from pydantic import Field, StringConstraints

from museum.modules.analysis.contracts import SegmentHit
from museum.shared.agent.events import (
    ItemDelta,
    ItemUpdated,
    TurnCompleted,
    TurnEvent,
    TurnFailed,
    TurnStarted,
)
from museum.shared.agent.items import (
    AgentMessageItem,
    AgentReasoningItem,
    ToolCallItem,
    UserMessageItem,
)
from museum.shared.agent.turn import Turn
from museum.shared.http.contracts import DTO

QuestionText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class AskQuestionRequest(DTO):
    question: QuestionText


class AnswerParagraph(DTO):
    text: str
    citations: list[SegmentHit]


class AnswerItem(AgentMessageItem):
    paragraphs: list[AnswerParagraph] | None = None


type QAItem = Annotated[
    UserMessageItem | ToolCallItem | AnswerItem | AgentReasoningItem, Field(discriminator="kind")
]


class QATurn(Turn[QAItem]):
    pass


class QATurnStarted(TurnStarted[QATurn]):
    pass


class QAItemUpdated(ItemUpdated[QAItem]):
    pass


type QAEvent = Annotated[
    QATurnStarted | QAItemUpdated | ItemDelta | TurnCompleted | TurnFailed,
    Field(discriminator="type"),
]


class QAStreamEvent(TurnEvent[QAEvent]):
    pass
