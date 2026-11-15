from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.analysis.catalog import video_labels
from museum.modules.analysis.models import AnalysisJob, current_job
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.confirmation import confirm_uploaded
from museum.modules.videos.contracts import (
    CompleteUploadRequest,
    CreateUploadRequest,
    CreateUploadResponse,
    LibraryVideo,
    ListVideosRequest,
    ListVideosResponse,
    VideoResponse,
)
from museum.modules.videos.models import Video, allocate_video_id
from museum.shared.http.contracts import AppError
from museum.shared.storage.errors import ObjectNotFoundError
from museum.shared.storage.s3 import ObjectStorage


class VideoService:
    def __init__(self, session: AsyncSession, storage: ObjectStorage, config: UploadConfig) -> None:
        self.session = session
        self.storage = storage
        self.config = config

    async def create_upload(self, request: CreateUploadRequest) -> CreateUploadResponse:
        if request.size_bytes > self.config.max_bytes:
            raise AppError("UPLOAD_TOO_LARGE", "视频超过当前上传大小上限", 413)
        now = datetime.now(UTC)
        video = Video(
            id=await allocate_video_id(self.session),
            filename=request.filename,
            content_type=request.content_type,
            size_bytes=request.size_bytes,
            status="uploading",
            created_at=now,
        )
        video.object_key = f"videos/{video.id}/source"
        ticket = await self.storage.presign(
            video.object_key,
            video.content_type,
            video.size_bytes,
            expires_in=self.config.expiry_seconds,
        )
        video.expires_at = ticket.expires_at
        self.session.add(video)
        await self.session.commit()
        return CreateUploadResponse(
            video_id=video.id,
            upload_url=ticket.url,
            headers=ticket.headers,
            expires_at=video.expires_at,
        )

    async def complete_upload(self, request: CompleteUploadRequest) -> VideoResponse:
        async with self.session.begin():
            # 同一会话的并发确认串行执行，重试只返回已确认的版本。
            video = await self.session.scalar(
                select(Video).where(Video.id == request.video_id).with_for_update()
            )
            if video is None or video.request_id is not None:
                raise AppError("VIDEO_NOT_FOUND", "视频不存在", 404)
            if video.status == "uploaded":
                return VideoResponse.model_validate(video)
            if video.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
                raise AppError("UPLOAD_EXPIRED", "上传会话已过期，请重新上传", 409)
            try:
                obj = await self.storage.inspect(video.object_key)
            except ObjectNotFoundError as exc:
                raise AppError("UPLOAD_NOT_FOUND", "对象尚未上传完成", 409) from exc
            confirm_uploaded(self.session, video, obj)
            return VideoResponse.model_validate(video)

    async def list_videos(
        self, request: ListVideosRequest, viewer: str | None
    ) -> ListVideosResponse:
        query = (
            select(Video, AnalysisJob)
            .join(AnalysisJob, current_job())
            .where(Video.status == "uploaded")
        )
        result = await self.session.execute(
            query.order_by(Video.created_at.desc(), Video.id.desc())
            .limit(request.limit)
            .offset(request.offset)
        )
        rows = result.all()
        labels = await video_labels(
            self.session, [job.id for _, job in rows if job.status == "ready"]
        )
        total = await self.session.scalar(
            select(func.count()).select_from(Video).where(Video.status == "uploaded")
        )
        return ListVideosResponse(
            items=[
                LibraryVideo(
                    **VideoResponse.model_validate(video).model_dump(),
                    analysis_status=job.status,
                    analysis_error=job.error,
                    category=labels[job.id][0] if job.id in labels else None,
                    tags=labels[job.id][1] if job.id in labels else [],
                    can_retry=job.status == "failed"
                    and (video.owner_id is None or str(video.owner_id) == viewer),
                )
                for video, job in rows
            ],
            total=total or 0,
        )
