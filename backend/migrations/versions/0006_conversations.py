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
        sa.Column("id", sa.Uuid(), primary_key=True, comment="问答会话 UUIDv7"),
        sa.Column("account_id", sa.Uuid(), nullable=False, comment="拥有该会话的登录账号标识"),
        sa.Column("title", sa.String(80), nullable=False, comment="会话列表的展示标题"),
        sa.Column("created_at", timestamp, nullable=False, comment="首次提问时间"),
        sa.Column(
            "last_activity_at", timestamp, nullable=False, comment="最近一轮提问或回答结束时间"
        ),
    )
    op.create_index(
        "ix_museum_sessions_history",
        "museum_sessions",
        ["account_id", sa.text("last_activity_at DESC"), sa.text("id DESC")],
    )
    op.create_table(
        "museum_turns",
        sa.Column(
            "id", sa.Uuid(), primary_key=True, comment="提问的 UUIDv7，也是请求重发时的幂等标识"
        ),
        sa.Column("session_id", sa.Uuid(), nullable=False, comment="所属问答会话标识"),
        sa.Column(
            "position", sa.Integer(), nullable=False, comment="轮次在会话内的顺序，从 1 开始"
        ),
        sa.Column(
            "protocol_version", sa.Integer(), nullable=False, comment="用于重建本轮消息的协议版本"
        ),
        sa.Column("status", sa.String(16), nullable=False, comment="轮次的运行或终止状态"),
        sa.Column("error", JSONB(), comment="面向用户的失败或中断信息"),
        sa.Column("started_at", timestamp, nullable=False, comment="轮次创建时间"),
        sa.Column("deadline_at", timestamp, nullable=False, comment="超过此时间可回收运行中的轮次"),
        sa.Column("finished_at", timestamp, comment="轮次进入终态的时间"),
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
        sa.Column("id", sa.Uuid(), primary_key=True, comment="流式更新与历史回放共用的消息 UUIDv7"),
        sa.Column("turn_id", sa.Uuid(), nullable=False, comment="所属问答轮次标识"),
        sa.Column(
            "position",
            sa.Integer(),
            nullable=False,
            comment="消息在轮次内的首次出现顺序，从 1 开始",
        ),
        sa.Column("kind", sa.String(32), nullable=False, comment="共享 Agent 协议的消息类型"),
        sa.Column(
            "payload",
            JSONB(),
            nullable=False,
            comment="该类型的消息快照，工具结果保留返回给模型的原始文本",
        ),
        sa.UniqueConstraint("turn_id", "position"),
        sa.CheckConstraint("position >= 1"),
    )


def downgrade() -> None:
    op.drop_table("museum_turn_items")
    op.drop_table("museum_turns")
    op.drop_table("museum_sessions")
