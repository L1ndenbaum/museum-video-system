from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from museum.api.contracts import AppError
from museum.config import Settings
from museum.storage.s3 import ObjectStorage
from museum.videos.contracts import (
    CompleteUploadRequest,
    CreateUploadRequest,
    CreateUploadResponse,
    ListVideosRequest,
    ListVideosResponse,
    VideoResponse,
)
from museum.videos.models import Video


class VideoService:
    def __init__(self, session: AsyncSession, storage: ObjectStorage, settings: Settings) -> None:
        self.session = session
        self.storage = storage
        self.settings = settings

    async def create_upload(self, request: CreateUploadRequest) -> CreateUploadResponse:
        if request.size_bytes > self.settings.upload_max_bytes:
            raise AppError("UPLOAD_TOO_LARGE", "视频超过当前上传大小上限", 413)
        now = datetime.now(UTC)
        video = Video(
            id=uuid4(),
            filename=request.filename,
            content_type=request.content_type,
            size_bytes=request.size_bytes,
            status="uploading",
            created_at=now,
            expires_at=now + timedelta(seconds=self.settings.upload_expiry_seconds),
        )
        video.object_key = f"videos/{video.id}/source"
        url = await self.storage.presign(video.object_key, video.content_type, video.size_bytes)
        self.session.add(video)
        await self.session.commit()
        return CreateUploadResponse(
            video_id=video.id,
            upload_url=url,
            headers={"Content-Type": video.content_type},
            expires_at=video.expires_at,
        )

    async def complete_upload(self, request: CompleteUploadRequest) -> VideoResponse:
        async with self.session.begin():
            # 同一会话的并发确认串行执行，重试只返回已确认的版本。
            video = await self.session.scalar(
                select(Video).where(Video.id == request.video_id).with_for_update()
            )
            if video is None:
                raise AppError("VIDEO_NOT_FOUND", "视频不存在", 404)
            if video.status == "uploaded":
                return VideoResponse.model_validate(video)
            if video.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
                raise AppError("UPLOAD_EXPIRED", "上传会话已过期，请重新上传", 409)
            obj = await self.storage.inspect(video.object_key)
            if obj.size != video.size_bytes or obj.content_type != video.content_type:
                raise AppError("UPLOAD_MISMATCH", "上传对象与声明的大小或类型不一致", 409)
            if not obj.version or obj.version == "null":
                raise AppError("STORAGE_VERSIONING_REQUIRED", "存储桶未启用版本控制", 503)
            # 预签名 URL 到期前可以重放。保存 VersionId，后续处理和下载必须读取此版本。
            video.object_version = obj.version
            video.status = "uploaded"
            video.uploaded_at = datetime.now(UTC)
            return VideoResponse.model_validate(video)

    async def list_videos(self, request: ListVideosRequest) -> ListVideosResponse:
        query = select(Video).where(Video.status == "uploaded")
        rows = await self.session.scalars(
            query.order_by(Video.created_at.desc(), Video.id.desc())
            .limit(request.limit)
            .offset(request.offset)
        )
        total = await self.session.scalar(
            select(func.count()).select_from(Video).where(Video.status == "uploaded")
        )
        return ListVideosResponse(
            items=[VideoResponse.model_validate(video) for video in rows], total=total or 0
        )
