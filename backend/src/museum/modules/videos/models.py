from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, DateTime, String, UniqueConstraint, Uuid, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base


class Video(Base):
    __tablename__ = "museum_videos"

    __table_args__ = (UniqueConstraint("owner_id", "request_id", name="uq_videos_upload_request"),)
    # 旧资料及单次 PUT 会话保留空值，按原协议完成。
    owner_id: Mapped[UUID | None] = mapped_column(comment="上传账号，早期视频可为空")
    request_id: Mapped[UUID | None] = mapped_column(comment="同一账号发起上传的幂等标识")
    multipart_id: Mapped[str | None] = mapped_column(String(1024), comment="对象存储的分片上传标识")
    part_size: Mapped[int | None] = mapped_column(comment="每个非末尾分片的字节数")
    id: Mapped[UUID] = mapped_column(primary_key=True, comment="视频标识")
    filename: Mapped[str] = mapped_column(String(255), comment="上传时的原始文件名")
    content_type: Mapped[str] = mapped_column(String(100), comment="视频的 MIME 类型")
    size_bytes: Mapped[int] = mapped_column(BigInteger, comment="申报的视频字节数")
    object_key: Mapped[str] = mapped_column(String(512), unique=True, comment="对象存储中的原片键")
    object_version: Mapped[str | None] = mapped_column(
        String(255), comment="确认入库时锁定的原片版本"
    )
    status: Mapped[str] = mapped_column(String(32), index=True, comment="上传状态")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, comment="创建上传记录的时间"
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), comment="上传会话截止时间"
    )
    uploaded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="原片确认入库时间"
    )


async def allocate_video_id(session: AsyncSession) -> UUID:
    # 上传对象键包含视频主键，签名和入库必须共用同一个预分配值。
    result = await session.execute(select(func.uuidv7(type_=Uuid())))
    return result.scalar_one()
