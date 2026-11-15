from datetime import datetime
from uuid import UUID

from pgvector.sqlalchemy import VECTOR
from sqlalchemy import (
    JSON,
    ColumnElement,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    and_,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from museum.modules.analysis.config import DIMENSIONS, PIPELINE
from museum.modules.analysis.contracts import AnalysisStatus
from museum.modules.videos.models import Video
from museum.shared.db.db import Base


class AnalysisJob(Base):
    __tablename__ = "museum_analysis_jobs"
    __table_args__ = (
        UniqueConstraint("video_id", "source_version", "pipeline"),
        Index("ix_analysis_claim", "status", "available_at"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True)
    video_id: Mapped[UUID] = mapped_column(ForeignKey("museum_videos.id", ondelete="CASCADE"))
    source_version: Mapped[str] = mapped_column(String(255))
    pipeline: Mapped[str] = mapped_column(String(64))
    status: Mapped[AnalysisStatus] = mapped_column(String(16), server_default="queued")
    attempts: Mapped[int] = mapped_column(server_default="0")
    available_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    lease: Mapped[UUID | None]
    lease_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None] = mapped_column(String(255))
    preview_version: Mapped[str | None] = mapped_column(String(255))

    @property
    def preview_key(self) -> str:
        return f"videos/analysis/{self.id}/preview.mp4"


class Segment(Base):
    __tablename__ = "museum_video_segments"
    __table_args__ = (UniqueConstraint("job_id", "start_ms"),)

    id: Mapped[UUID] = mapped_column(primary_key=True)
    job_id: Mapped[UUID] = mapped_column(ForeignKey("museum_analysis_jobs.id", ondelete="CASCADE"))
    start_ms: Mapped[int]
    end_ms: Mapped[int]
    frame_times_ms: Mapped[list[int]] = mapped_column(JSON)
    transcript: Mapped[str] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(32))
    tags: Mapped[list[str]] = mapped_column(JSON)
    embedding: Mapped[list[float] | None] = mapped_column(VECTOR(DIMENSIONS))


def current_job() -> ColumnElement[bool]:
    return and_(
        Video.id == AnalysisJob.video_id,
        Video.object_version == AnalysisJob.source_version,
        AnalysisJob.pipeline == PIPELINE,
    )
