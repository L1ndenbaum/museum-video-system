"""统一项目表名，保留原数据和已有外键。"""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

tables = ("accounts", "videos", "analysis_jobs", "video_segments")


def upgrade() -> None:
    for table in tables:
        op.rename_table(table, f"museum_{table}")
    op.execute("ALTER INDEX ix_videos_created_at RENAME TO ix_museum_videos_created_at")
    op.execute("ALTER INDEX ix_videos_status RENAME TO ix_museum_videos_status")


def downgrade() -> None:
    op.execute("ALTER INDEX ix_museum_videos_created_at RENAME TO ix_videos_created_at")
    op.execute("ALTER INDEX ix_museum_videos_status RENAME TO ix_videos_status")
    for table in reversed(tables):
        op.rename_table(f"museum_{table}", table)
