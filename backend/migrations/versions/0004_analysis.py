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
        sa.Column("id", sa.Uuid(), primary_key=True, comment="分析任务标识"),
        sa.Column(
            "video_id",
            sa.Uuid(),
            sa.ForeignKey("videos.id", ondelete="CASCADE"),
            nullable=False,
            comment="待分析的视频标识",
        ),
        sa.Column("source_version", sa.String(255), nullable=False, comment="该任务读取的原片版本"),
        sa.Column("pipeline", sa.String(64), nullable=False, comment="分析流程版本"),
        sa.Column(
            "status", sa.String(16), nullable=False, server_default="queued", comment="分析任务状态"
        ),
        sa.Column(
            "attempts", sa.Integer(), nullable=False, server_default="0", comment="已领取执行的次数"
        ),
        sa.Column(
            "available_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
            comment="允许再次领取任务的时间",
        ),
        sa.Column("lease", sa.Uuid(), comment="当前执行者的租约令牌"),
        sa.Column("lease_until", sa.DateTime(timezone=True), comment="当前租约的截止时间"),
        sa.Column("error", sa.String(255), comment="可向用户展示的失败原因"),
        sa.Column("preview_version", sa.String(255), comment="可播放预览对象的版本"),
        sa.UniqueConstraint("video_id", "source_version", "pipeline"),
    )
    op.create_index("ix_analysis_claim", "analysis_jobs", ["status", "available_at"])
    op.create_table(
        "video_segments",
        sa.Column("id", sa.Uuid(), primary_key=True, comment="可检索片段标识"),
        sa.Column(
            "job_id",
            sa.Uuid(),
            sa.ForeignKey("analysis_jobs.id", ondelete="CASCADE"),
            nullable=False,
            comment="生成片段的分析任务标识",
        ),
        sa.Column("start_ms", sa.Integer(), nullable=False, comment="片段起点，距视频开头的毫秒数"),
        sa.Column("end_ms", sa.Integer(), nullable=False, comment="片段终点，距视频开头的毫秒数"),
        sa.Column(
            "frame_times_ms", sa.JSON(), nullable=False, comment="关键帧在原视频中的毫秒时间点列表"
        ),
        sa.Column("transcript", sa.Text(), nullable=False, comment="片段的语音转写文本"),
        sa.Column("summary", sa.Text(), nullable=False, comment="片段的编目摘要"),
        sa.Column("category", sa.String(32), nullable=False, comment="片段的编目分类"),
        sa.Column("tags", sa.JSON(), nullable=False, comment="片段的编目标签列表"),
        sa.Column("embedding", VECTOR(1024), comment="用于语义检索的片段向量"),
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
