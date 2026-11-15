"""为分片会话保存归属、幂等标识和 RustFS 上传参数。"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "videos",
        sa.Column(
            "owner_id", sa.Uuid(), sa.ForeignKey("accounts.id"), comment="上传账号，早期视频可为空"
        ),
    )
    op.add_column(
        "videos", sa.Column("request_id", sa.Uuid(), comment="同一账号发起上传的幂等标识")
    )
    op.add_column(
        "videos", sa.Column("multipart_id", sa.String(1024), comment="对象存储的分片上传标识")
    )
    op.add_column("videos", sa.Column("part_size", sa.Integer(), comment="每个非末尾分片的字节数"))
    op.create_unique_constraint("uq_videos_upload_request", "videos", ["owner_id", "request_id"])


def downgrade() -> None:
    op.drop_constraint("uq_videos_upload_request", "videos", type_="unique")
    op.drop_column("videos", "part_size")
    op.drop_column("videos", "multipart_id")
    op.drop_column("videos", "request_id")
    op.drop_column("videos", "owner_id")
