from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.accounts.models import Account
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.confirmation import confirm_uploaded
from museum.modules.videos.contracts import (
    MultipartSession,
    PartTicket,
    StartMultipartRequest,
    VideoResponse,
)
from museum.modules.videos.models import Video, allocate_video_id
from museum.shared.http.contracts import AppError
from museum.shared.storage.errors import InvalidPartsError, ObjectNotFoundError
from museum.shared.storage.parts import StoredPart
from museum.shared.storage.s3 import ObjectStorage

PART_SIZE = 8 * 1024**2
SESSION_LIFETIME = timedelta(days=7)


def part_count(video: Video) -> int:
    assert video.part_size
    return (video.size_bytes + video.part_size - 1) // video.part_size


def session_view(
    video: Video, parts: list[int], status: Literal["uploading", "uploaded"]
) -> MultipartSession:
    assert video.part_size
    return MultipartSession(
        video_id=video.id,
        part_size=video.part_size,
        part_count=part_count(video),
        uploaded_parts=parts,
        status=status,
        expires_at=video.expires_at,
    )


class MultipartService:
    def __init__(self, session: AsyncSession, storage: ObjectStorage, config: UploadConfig) -> None:
        self.session = session
        self.storage = storage
        self.config = config

    async def start(self, owner: UUID, body: StartMultipartRequest) -> MultipartSession:
        if body.size_bytes > self.config.max_bytes:
            raise AppError("UPLOAD_TOO_LARGE", "视频超过当前上传大小上限", 413)
        now = datetime.now(UTC)
        async with self.session.begin():
            # 与账号删除互斥，多个上传可同时持有该账号的 KEY SHARE 锁。
            account = await self.session.scalar(
                select(Account.id)
                .where(Account.id == owner)
                .with_for_update(read=True, key_share=True)
            )
            if account is None:
                raise AppError("ACCOUNT_NOT_FOUND", "账号不存在，请重新登录", 401)
            video_id = await allocate_video_id(self.session)
            # 唯一约束串行化同一账号的创建重试，响应丢失时仍能找回同一对象键。
            await self.session.execute(
                insert(Video)
                .values(
                    id=video_id,
                    owner_id=owner,
                    request_id=body.request_id,
                    filename=body.filename,
                    content_type=body.content_type,
                    size_bytes=body.size_bytes,
                    part_size=PART_SIZE,
                    object_key=f"videos/multipart/{video_id}/source",
                    created_at=now,
                    expires_at=now + SESSION_LIFETIME,
                    status="uploading",
                )
                .on_conflict_do_nothing(index_elements=[Video.owner_id, Video.request_id])
            )
            video = (
                await self.session.scalars(
                    select(Video)
                    .where(Video.owner_id == owner, Video.request_id == body.request_id)
                    .with_for_update()
                )
            ).one()
            if (video.filename, video.content_type, video.size_bytes) != (
                body.filename,
                body.content_type,
                body.size_bytes,
            ):
                raise AppError("UPLOAD_CONFLICT", "同一上传会话不能更换文件", 409)
            if video.status == "uploaded":
                return session_view(video, [], "uploaded")
            if video.status == "aborted":
                raise AppError("UPLOAD_ABORTED", "上传已放弃，请重新开始", 409)
            if video.multipart_id is None:
                self._active(video)
                video.multipart_id = await self.storage.begin(video.object_key, video.content_type)
                return session_view(video, [], "uploading")
            parts = await self._stored_parts(video)
            # RustFS 已合并但数据库提交或响应丢失：直接恢复最终确认。
            if parts is None:
                return session_view(video, [], "uploaded")
            return session_view(video, [p.number for p in parts], "uploading")

    async def _locked(self, owner: UUID, video_id: UUID) -> Video:
        video = await self.session.scalar(
            select(Video)
            .where(Video.id == video_id, Video.owner_id == owner, Video.request_id.is_not(None))
            .with_for_update()
        )
        if video is None:
            raise AppError("VIDEO_NOT_FOUND", "上传会话不存在", 404)
        return video

    def _active(self, video: Video) -> None:
        if video.status == "aborted":
            raise AppError("UPLOAD_ABORTED", "上传已放弃，请重新开始", 409)
        if video.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
            raise AppError("UPLOAD_EXPIRED", "上传会话已过期，请重新开始", 409)

    async def sign(self, owner: UUID, video_id: UUID, number: int) -> PartTicket:
        async with self.session.begin():
            video = await self._locked(owner, video_id)
            self._active(video)
            if video.status != "uploading" or number > part_count(video):
                raise AppError("INVALID_UPLOAD_PART", "无法为该分片签名", 409)
            assert video.multipart_id
            ticket = await self.storage.sign_part(
                video.object_key, video.multipart_id, number, self.config.expiry_seconds
            )
            return PartTicket(url=ticket.url, headers=ticket.headers, expires_at=ticket.expires_at)

    async def _stored_parts(self, video: Video) -> list[StoredPart] | None:
        assert video.multipart_id and video.part_size
        try:
            parts = await self.storage.parts(video.object_key, video.multipart_id)
        except ObjectNotFoundError:
            await self._recover_merged(video)
            return None
        # 不信任浏览器的字节数或 ETag。尺寸错误的分片必须按原编号重传。
        self._active(video)
        count = part_count(video)
        return sorted(
            (
                p
                for p in parts
                if 1 <= p.number <= count
                and p.size
                == min(video.part_size, video.size_bytes - (p.number - 1) * video.part_size)
            ),
            key=lambda p: p.number,
        )

    async def _recover_merged(self, video: Video) -> None:
        # key 由服务端唯一分配，且只签发 UploadPart，没有覆写成品的单次 PUT 授权。
        try:
            obj = await self.storage.inspect(video.object_key)
        except ObjectNotFoundError as exc:
            raise AppError("UPLOAD_GONE", "分片会话已失效，请重新开始", 409) from exc
        confirm_uploaded(self.session, video, obj)

    async def complete(self, owner: UUID, video_id: UUID) -> VideoResponse:
        async with self.session.begin():
            video = await self._locked(owner, video_id)
            if video.status == "uploaded":
                return VideoResponse.model_validate(video)
            if video.status == "aborted":
                raise AppError("UPLOAD_ABORTED", "上传已放弃，请重新开始", 409)
            parts = await self._stored_parts(video)
            if parts is not None:
                if len(parts) != part_count(video):
                    raise AppError("UPLOAD_INCOMPLETE", "仍有分片缺失或尺寸不符，请继续上传", 409)
                assert video.multipart_id
                try:
                    await self.storage.merge(video.object_key, video.multipart_id, parts)
                except InvalidPartsError as exc:
                    raise AppError("UPLOAD_INCOMPLETE", "分片已有变更，请重新确认", 409) from exc
                except ObjectNotFoundError:
                    # 之前的合并可能已在对象存储成功，由最终对象核对结果。
                    pass
                await self._recover_merged(video)
            return VideoResponse.model_validate(video)

    async def abort(self, owner: UUID, video_id: UUID) -> None:
        async with self.session.begin():
            video = await self._locked(owner, video_id)
            if video.status == "uploaded":
                return
            if video.multipart_id and video.status != "aborted":
                # 合并响应丢失后取消也不能将已完成对象遗弃。
                try:
                    obj = await self.storage.inspect(video.object_key)
                except ObjectNotFoundError:
                    await self.storage.abort(video.object_key, video.multipart_id)
                else:
                    confirm_uploaded(self.session, video, obj)
                    return
            video.status = "aborted"
