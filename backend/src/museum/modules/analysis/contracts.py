from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from museum.shared.http.contracts import DTO

AnalysisStatus = Literal["queued", "running", "ready", "failed"]


class SearchSegmentsRequest(DTO):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    limit: int = Field(default=12, ge=1, le=50)


class SegmentHit(DTO):
    id: UUID
    filename: str
    video_id: UUID
    start_ms: int
    end_ms: int
    summary: str
    transcript: str
    category: str
    tags: list[str]


class SearchSegmentsResponse(DTO):
    items: list[SegmentHit]


class PlaySegmentRequest(DTO):
    segment_id: UUID


class SegmentPlayback(DTO):
    url: str
    start_ms: int
    end_ms: int
