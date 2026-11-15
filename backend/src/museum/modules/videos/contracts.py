from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import ConfigDict, Field

from museum.modules.analysis.contracts import AnalysisStatus
from museum.shared.http.contracts import DTO

VideoContentType = Literal[
    "video/mp4", "video/quicktime", "video/x-matroska", "video/webm", "video/x-msvideo"
]


class CreateUploadRequest(DTO):
    filename: str = Field(min_length=1, max_length=255, pattern=r"^[^/\\\x00-\x1f]+$")
    content_type: VideoContentType
    size_bytes: int = Field(gt=0)


class CreateUploadResponse(DTO):
    video_id: UUID
    upload_url: str
    method: Literal["PUT"] = "PUT"
    headers: dict[str, str]
    expires_at: datetime


class CompleteUploadRequest(DTO):
    video_id: UUID


class VideoResponse(DTO):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: UUID
    filename: str
    content_type: str
    size_bytes: int
    status: Literal["uploading", "uploaded"]
    created_at: datetime
    uploaded_at: datetime | None


class ListVideosRequest(DTO):
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class LibraryVideo(VideoResponse):
    analysis_status: AnalysisStatus
    analysis_error: str | None
    category: str | None
    tags: list[str]
    can_retry: bool


class ListVideosResponse(DTO):
    items: list[LibraryVideo]
    total: int


class StartMultipartRequest(CreateUploadRequest):
    request_id: UUID


class MultipartPartRequest(CompleteUploadRequest):
    part_number: int = Field(ge=1, le=10000)


class MultipartSession(DTO):
    video_id: UUID
    part_size: int
    part_count: int
    uploaded_parts: list[int]
    expires_at: datetime
    status: Literal["uploading", "uploaded"]


class PartTicket(DTO):
    url: str
    headers: dict[str, str]
    expires_at: datetime
