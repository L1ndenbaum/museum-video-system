"""让 PostgreSQL 为账号、分析任务、视频片段和问答会话分配新主键。"""

import sqlalchemy as sa
from alembic import op

revision = "0002_uuidv7_defaults"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

tables = ("museum_accounts", "museum_analysis_jobs", "museum_video_segments", "museum_sessions")


def upgrade() -> None:
    for table in tables:
        op.alter_column(table, "id", server_default=sa.text("uuidv7()"))


def downgrade() -> None:
    for table in tables:
        op.alter_column(table, "id", server_default=None)
