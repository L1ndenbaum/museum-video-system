from datetime import datetime
from typing import Annotated, Literal

from pydantic import UUID7, Field, StringConstraints
from pydantic_ai.ui.vercel_ai.request_types import UIMessage

from museum.shared.http.contracts import DTO

QuestionText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class AskQuestionRequest(DTO):
    question: QuestionText
    run_id: UUID7
    session_id: UUID7 | None = None


class SessionRequest(DTO):
    session_id: UUID7


class StopRunRequest(SessionRequest):
    run_id: UUID7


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


class RunError(DTO):
    code: str
    message: str


class RunMetadata(DTO):
    status: Literal["running", "completed", "failed", "stopped", "interrupted"]
    error: RunError | None = None


class HistoryMessage(UIMessage):
    metadata: RunMetadata
    stream_chunks: list[dict[str, object]] | None = Field(
        default=None,
        alias="streamChunks",
        description="未完成回答已提交的 AI SDK 增量，按发送顺序排列",
    )


class SessionHistory(DTO):
    messages: list[HistoryMessage]
    next_before: int | None
