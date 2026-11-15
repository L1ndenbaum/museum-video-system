"""为已确认视频登记可恢复的分析任务和片段向量。"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import VECTOR

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.create_table(
        "analysis_jobs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "video_id", sa.Uuid(), sa.ForeignKey("videos.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("source_version", sa.String(255), nullable=False),
        sa.Column("pipeline", sa.String(64), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="queued"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "available_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("lease", sa.Uuid()),
        sa.Column("lease_until", sa.DateTime(timezone=True)),
        sa.Column("error", sa.String(255)),
        sa.Column("preview_version", sa.String(255)),
        sa.UniqueConstraint("video_id", "source_version", "pipeline"),
    )
    op.create_index("ix_analysis_claim", "analysis_jobs", ["status", "available_at"])
    op.create_table(
        "video_segments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "job_id",
            sa.Uuid(),
            sa.ForeignKey("analysis_jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("start_ms", sa.Integer(), nullable=False),
        sa.Column("end_ms", sa.Integer(), nullable=False),
        sa.Column("frame_times_ms", sa.JSON(), nullable=False),
        sa.Column("transcript", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("embedding", VECTOR(1024)),
        sa.UniqueConstraint("job_id", "start_ms"),
    )
    op.execute("""
        INSERT INTO analysis_jobs (id, video_id, source_version, pipeline)
        SELECT gen_random_uuid(), id, object_version, 'qwen-vl-v1'
        FROM videos WHERE status = 'uploaded' AND object_version IS NOT NULL
    """)


def downgrade() -> None:
    op.drop_table("video_segments")
    op.drop_table("analysis_jobs")
