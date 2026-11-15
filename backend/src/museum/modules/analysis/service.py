import asyncio
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.analysis.bailian import BailianEmbedding, ModelError
from museum.modules.analysis.contracts import (
    SearchSegmentsRequest,
    SearchSegmentsResponse,
    SegmentHit,
    SegmentPlayback,
)
from museum.modules.analysis.models import AnalysisJob, Segment, current_job
from museum.modules.videos.models import Video
from museum.shared.http.contracts import AppError
from museum.shared.storage.s3 import ObjectStorage


class SegmentService:
    def __init__(
        self, session: AsyncSession, embedding: BailianEmbedding, storage: ObjectStorage
    ) -> None:
        self.session = session
        self.embedding = embedding
        self.storage = storage

    async def search(self, request: SearchSegmentsRequest) -> SearchSegmentsResponse:
        try:
            # 在线检索须在网关等待响应头的 30 秒内返回；worker 的离线调用可以更久。
            async with asyncio.timeout(23):
                vector = await self.embedding.embed(request.query, [])
        except TimeoutError as exc:
            raise AppError("SEARCH_MODEL_UNAVAILABLE", "文本向量请求超时，请重试", 503) from exc
        except ModelError as exc:
            raise AppError("SEARCH_MODEL_UNAVAILABLE", str(exc), 503) from exc
        # 与现有登录后的共享馆藏列表同一可见范围，仅发布完整视频版本。
        result = await self.session.execute(
            select(
                Segment.id,
                Video.filename,
                Video.id.label("video_id"),
                Segment.start_ms,
                Segment.end_ms,
                Segment.summary,
                Segment.transcript,
                Segment.category,
                Segment.tags,
            )
            .join(AnalysisJob, Segment.job_id == AnalysisJob.id)
            .join(Video, current_job())
            .where(
                Video.status == "uploaded",
                AnalysisJob.status == "ready",
                Segment.embedding.is_not(None),
            )
            .order_by(Segment.embedding.cosine_distance(vector), Segment.id)
            .limit(request.limit)
        )
        return SearchSegmentsResponse(
            items=[SegmentHit.model_validate(row) for row in result.mappings()]
        )

    async def playback(self, segment_id: UUID) -> SegmentPlayback:
        row = (
            await self.session.execute(
                select(AnalysisJob, Segment.start_ms, Segment.end_ms)
                .select_from(Segment)
                .join(AnalysisJob, AnalysisJob.id == Segment.job_id)
                .join(Video, current_job())
                .where(
                    Video.status == "uploaded",
                    AnalysisJob.status == "ready",
                    Segment.id == segment_id,
                )
            )
        ).first()
        if row is None or not row[0].preview_version:
            raise AppError("SEGMENT_NOT_FOUND", "片段不存在或尚未发布", 404)
        job, start, end = row
        assert job.preview_version
        url = await self.storage.playback_url(job.preview_key, job.preview_version)
        return SegmentPlayback(url=url, start_ms=start, end_ms=end)

    async def retry(self, video_id: UUID, owner: UUID) -> None:
        async with self.session.begin():
            job = await self.session.scalar(
                select(AnalysisJob)
                .join(Video, current_job())
                .where(
                    Video.id == video_id,
                    Video.status == "uploaded",
                    (Video.owner_id == owner) | Video.owner_id.is_(None),
                )
                .with_for_update(of=AnalysisJob)
            )
            if job is None:
                raise AppError("ANALYSIS_NOT_FOUND", "没有可重试的任务", 404)
            if job.status == "failed":
                job.status, job.error, job.attempts = "queued", None, 0
