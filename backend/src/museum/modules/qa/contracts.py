from typing import Annotated

from pydantic import Field, StringConstraints

from museum.modules.analysis.contracts import SegmentHit
from museum.shared.agent.protocol import (
    AgentMessage,
    AgentReasoning,
    ItemDelta,
    ItemUpdated,
    ToolCall,
    TurnCompleted,
    TurnEvent,
    TurnFailed,
    TurnStarted,
)
from museum.shared.http.contracts import DTO

QuestionText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class AskQuestionRequest(DTO):
    question: QuestionText


class AnswerParagraph(DTO):
    text: str
    citations: list[SegmentHit]


class SearchItem(ToolCall):
    query: str
    hit_count: int | None = None


class AnswerItem(AgentMessage):
    paragraphs: list[AnswerParagraph] | None = None


class QAItemUpdated(
    ItemUpdated[Annotated[SearchItem | AnswerItem | AgentReasoning, Field(discriminator="kind")]]
):
    pass


type QAEvent = Annotated[
    TurnStarted | QAItemUpdated | ItemDelta | TurnCompleted | TurnFailed,
    Field(discriminator="type"),
]


class QAStreamEvent(TurnEvent[QAEvent]):
    pass
