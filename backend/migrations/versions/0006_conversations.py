"""持久化馆藏问答会话、轮次和有序消息。"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    timestamp = sa.DateTime(timezone=True)
    op.create_table(
        "museum_sessions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("account_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(80), nullable=False),
        sa.Column("created_at", timestamp, nullable=False),
        sa.Column("last_activity_at", timestamp, nullable=False),
    )
    op.create_index(
        "ix_museum_sessions_history",
        "museum_sessions",
        ["account_id", sa.text("last_activity_at DESC"), sa.text("id DESC")],
    )
    op.create_table(
        "museum_turns",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("protocol_version", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("error", JSONB()),
        sa.Column("started_at", timestamp, nullable=False),
        sa.Column("deadline_at", timestamp, nullable=False),
        sa.Column("finished_at", timestamp),
        sa.UniqueConstraint("session_id", "position"),
        sa.CheckConstraint("position >= 1"),
        sa.CheckConstraint("status IN ('running','completed','failed','stopped','interrupted')"),
    )
    op.create_index(
        "uq_museum_turns_running",
        "museum_turns",
        ["session_id"],
        unique=True,
        postgresql_where=sa.text("status = 'running'"),
    )
    op.create_table(
        "museum_turn_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("turn_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("payload", JSONB(), nullable=False),
        sa.UniqueConstraint("turn_id", "position"),
        sa.CheckConstraint("position >= 1"),
    )


def downgrade() -> None:
    op.drop_table("museum_turn_items")
    op.drop_table("museum_turns")
    op.drop_table("museum_sessions")
