from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base


class Video(Base):
    __tablename__ = "museum_videos"

    __table_args__ = (UniqueConstraint("owner_id", "request_id", name="uq_videos_upload_request"),)
    # 旧资料及单次 PUT 会话保留空值，按原协议完成。
    owner_id: Mapped[UUID | None] = mapped_column(ForeignKey("museum_accounts.id"))
    request_id: Mapped[UUID | None]
    multipart_id: Mapped[str | None] = mapped_column(String(1024))
    part_size: Mapped[int | None]
    id: Mapped[UUID] = mapped_column(primary_key=True)
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    object_key: Mapped[str] = mapped_column(String(512), unique=True)
    object_version: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
