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

    id: Mapped[UUID] = mapped_column(primary_key=True, comment="分析任务标识")
    video_id: Mapped[UUID] = mapped_column(
        ForeignKey("museum_videos.id", ondelete="CASCADE"), comment="待分析的视频标识"
    )
    source_version: Mapped[str] = mapped_column(String(255), comment="该任务读取的原片版本")
    pipeline: Mapped[str] = mapped_column(String(64), comment="分析流程版本")
    status: Mapped[AnalysisStatus] = mapped_column(
        String(16), server_default="queued", comment="分析任务状态"
    )
    attempts: Mapped[int] = mapped_column(server_default="0", comment="已领取执行的次数")
    available_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), comment="允许再次领取任务的时间"
    )
    lease: Mapped[UUID | None] = mapped_column(comment="当前执行者的租约令牌")
    lease_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="当前租约的截止时间"
    )
    error: Mapped[str | None] = mapped_column(String(255), comment="可向用户展示的失败原因")
    preview_version: Mapped[str | None] = mapped_column(String(255), comment="可播放预览对象的版本")

    @property
    def preview_key(self) -> str:
        return f"videos/analysis/{self.id}/preview.mp4"


class Segment(Base):
    __tablename__ = "museum_video_segments"
    __table_args__ = (UniqueConstraint("job_id", "start_ms"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, comment="可检索片段标识")
    job_id: Mapped[UUID] = mapped_column(
        ForeignKey("museum_analysis_jobs.id", ondelete="CASCADE"), comment="生成片段的分析任务标识"
    )
    start_ms: Mapped[int] = mapped_column(comment="片段起点，距视频开头的毫秒数")
    end_ms: Mapped[int] = mapped_column(comment="片段终点，距视频开头的毫秒数")
    frame_times_ms: Mapped[list[int]] = mapped_column(
        JSON, comment="关键帧在原视频中的毫秒时间点列表"
    )
    transcript: Mapped[str] = mapped_column(Text, comment="片段的语音转写文本")
    summary: Mapped[str] = mapped_column(Text, comment="片段的编目摘要")
    category: Mapped[str] = mapped_column(String(32), comment="片段的编目分类")
    tags: Mapped[list[str]] = mapped_column(JSON, comment="片段的编目标签列表")
    embedding: Mapped[list[float] | None] = mapped_column(
        VECTOR(DIMENSIONS), comment="用于语义检索的片段向量"
    )


def current_job() -> ColumnElement[bool]:
    return and_(
        Video.id == AnalysisJob.video_id,
        Video.object_version == AnalysisJob.source_version,
        AnalysisJob.pipeline == PIPELINE,
    )
