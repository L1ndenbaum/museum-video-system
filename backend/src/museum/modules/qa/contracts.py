from datetime import datetime
from typing import Annotated

from pydantic import UUID7, Field, StringConstraints

from museum.shared.agent.turn import Turn
from museum.shared.http.contracts import DTO

QuestionText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class AskQuestionRequest(DTO):
    question: QuestionText
    turn_id: UUID7
    session_id: UUID7 | None = None


class SessionRequest(DTO):
    session_id: UUID7


class StopTurnRequest(SessionRequest):
    turn_id: UUID7


class SessionCursor(DTO):
    last_activity_at: datetime
    id: UUID7


class ListSessionsRequest(DTO):
    before: SessionCursor | None = None


class SessionSummary(SessionCursor):
    title: str


class SessionList(DTO):
    items: list[SessionSummary]
    next_cursor: SessionCursor | None


class SessionHistoryRequest(SessionRequest):
    before_position: int | None = Field(default=None, ge=1)


class SessionHistory(DTO):
    turns: list[Turn]
    next_before: int | None
