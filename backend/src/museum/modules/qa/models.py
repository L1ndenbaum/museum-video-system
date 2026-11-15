from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, DateTime, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base

json_type = JSON().with_variant(JSONB(), "postgresql")


class Conversation(Base):
    __tablename__ = "museum_sessions"

    id: Mapped[UUID] = mapped_column(
        primary_key=True, server_default=text("uuidv7()"), comment="问答会话 UUIDv7"
    )
    account_id: Mapped[UUID] = mapped_column(comment="拥有该会话的登录账号标识")
    title: Mapped[str] = mapped_column(String(80), comment="会话列表的展示标题")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), comment="首次提问时间")
    last_activity_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), comment="最近一轮提问或回答结束时间"
    )
    __table_args__ = (
        Index("ix_museum_sessions_history", account_id, last_activity_at.desc(), id.desc()),
    )


class ConversationTurn(Base):
    __tablename__ = "museum_turns"
    __table_args__ = (
        UniqueConstraint("session_id", "position"),
        CheckConstraint("position >= 1"),
        CheckConstraint("status IN ('running','completed','failed','stopped','interrupted')"),
        Index(
            "uq_museum_turns_running",
            "session_id",
            unique=True,
            postgresql_where=text("status = 'running'"),
            sqlite_where=text("status = 'running'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(
        primary_key=True, comment="提问的 UUIDv7，也是请求重发时的幂等标识"
    )
    session_id: Mapped[UUID] = mapped_column(comment="所属问答会话标识")
    position: Mapped[int] = mapped_column(comment="轮次在会话内的顺序，从 1 开始")
    protocol_version: Mapped[int] = mapped_column(comment="用于重建本轮消息的协议版本")
    status: Mapped[str] = mapped_column(String(16), comment="轮次的运行或终止状态")
    error: Mapped[dict[str, str] | None] = mapped_column(
        json_type, comment="面向用户的失败或中断信息"
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), comment="轮次创建时间")
    deadline_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), comment="超过此时间可回收运行中的轮次"
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="轮次进入终态的时间"
    )


class ConversationItem(Base):
    __tablename__ = "museum_turn_items"
    __table_args__ = (UniqueConstraint("turn_id", "position"), CheckConstraint("position >= 1"))

    id: Mapped[UUID] = mapped_column(
        primary_key=True, comment="流式更新与历史回放共用的消息 UUIDv7"
    )
    turn_id: Mapped[UUID] = mapped_column(comment="所属问答轮次标识")
    position: Mapped[int] = mapped_column(comment="消息在轮次内的首次出现顺序，从 1 开始")
    kind: Mapped[str] = mapped_column(String(32), comment="共享 Agent 协议的消息类型")
    payload: Mapped[dict[str, object]] = mapped_column(
        json_type, comment="该类型的消息快照，工具结果保留返回给模型的原始文本"
    )
