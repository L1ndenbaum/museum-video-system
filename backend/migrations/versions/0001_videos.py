"""建立视频与上传会话记录。"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "videos",
        sa.Column("id", sa.Uuid(), primary_key=True, comment="视频标识"),
        sa.Column("filename", sa.String(255), nullable=False, comment="上传时的原始文件名"),
        sa.Column("content_type", sa.String(100), nullable=False, comment="视频的 MIME 类型"),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False, comment="申报的视频字节数"),
        sa.Column(
            "object_key", sa.String(512), unique=True, nullable=False, comment="对象存储中的原片键"
        ),
        sa.Column("object_version", sa.String(255), comment="确认入库时锁定的原片版本"),
        sa.Column("status", sa.String(32), nullable=False, comment="上传状态"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, comment="创建上传记录的时间"
        ),
        sa.Column(
            "expires_at", sa.DateTime(timezone=True), nullable=False, comment="上传会话截止时间"
        ),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), comment="原片确认入库时间"),
    )
    op.create_index("ix_videos_status", "videos", ["status"])
    op.create_index("ix_videos_created_at", "videos", ["created_at"])


def downgrade() -> None:
    op.drop_table("videos")
