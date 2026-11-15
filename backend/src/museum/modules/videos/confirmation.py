from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.analysis.config import PIPELINE
from museum.modules.analysis.models import AnalysisJob
from museum.modules.videos.models import Video
from museum.shared.http.contracts import AppError
from museum.shared.storage.s3 import ObjectInfo


def confirm_uploaded(session: AsyncSession, video: Video, obj: ObjectInfo) -> None:
    if obj.size != video.size_bytes or obj.content_type != video.content_type:
        raise AppError("UPLOAD_MISMATCH", "上传对象与声明的大小或类型不一致", 409)
    if not obj.version or obj.version == "null":
        raise AppError("STORAGE_VERSIONING_REQUIRED", "存储桶未启用版本控制", 503)
    # 调用方已锁住上传行；首次确认与任务一起提交，恢复合并也走同一事务。
    video.object_version = obj.version
    video.status = "uploaded"
    video.uploaded_at = datetime.now(UTC)
    session.add(
        AnalysisJob(id=uuid4(), video_id=video.id, source_version=obj.version, pipeline=PIPELINE)
    )
