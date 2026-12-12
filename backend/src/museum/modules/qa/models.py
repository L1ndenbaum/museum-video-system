from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base

json_type = JSON().with_variant(JSONB(), "postgresql")


class Conversation(Base):
    __tablename__ = "museum_agent_conversations"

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
        Index(
            "ix_museum_agent_conversations_history", account_id, last_activity_at.desc(), id.desc()
        ),
    )


class Run(Base):
    __tablename__ = "museum_agent_runs"
    __table_args__ = (
        UniqueConstraint("conversation_id", "position"),
        CheckConstraint("position >= 1"),
        CheckConstraint("status IN ('running','completed','failed','stopped','interrupted')"),
        Index(
            "uq_museum_agent_runs_running",
            "conversation_id",
            unique=True,
            postgresql_where=text("status = 'running'"),
            sqlite_where=text("status = 'running'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(
        primary_key=True, comment="客户端生成的运行 UUIDv7，重发沿用该幂等标识"
    )
    conversation_id: Mapped[UUID] = mapped_column(comment="所属问答会话标识")
    position: Mapped[int] = mapped_column(BigInteger, comment="本次提问的会话内消息序号，分页游标")
    status: Mapped[str] = mapped_column(String(16), comment="本次运行的执行状态")
    error: Mapped[dict[str, str] | None] = mapped_column(
        json_type, comment="面向用户的失败或中断信息"
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), comment="运行开始时间")
    deadline_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), comment="超过此时间可回收未完成的运行"
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), comment="运行进入终态的时间"
    )


class StreamChunk(Base):
    __tablename__ = "museum_agent_stream_chunks"
    __table_args__ = (CheckConstraint("seq >= 1"),)

    run_id: Mapped[UUID] = mapped_column(primary_key=True, comment="所属问答运行标识")
    seq: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, comment="本次运行内从 1 递增的批次序号"
    )
    payload: Mapped[list[dict[str, object]]] = mapped_column(
        json_type, comment="按发送顺序暂存的一批 AI SDK UIMessageChunk"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), comment="流式批次入库时间"
    )


class Message(Base):
    __tablename__ = "museum_agent_messages"
    __table_args__ = (
        UniqueConstraint("conversation_id", "seq"),
        CheckConstraint("seq >= 1"),
        Index("ix_museum_agent_messages_run", "run_id", "seq"),
    )

    id: Mapped[UUID] = mapped_column(
        primary_key=True, server_default=text("uuidv7()"), comment="原始消息 UUIDv7"
    )
    conversation_id: Mapped[UUID] = mapped_column(comment="所属问答会话标识")
    run_id: Mapped[UUID] = mapped_column(comment="产生消息的运行标识")
    seq: Mapped[int] = mapped_column(BigInteger, comment="会话内从 1 开始跨运行递增的消息序号")
    payload: Mapped[dict[str, object]] = mapped_column(
        json_type, comment="单条 Pydantic AI ModelRequest 或 ModelResponse，写入后不可变"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), comment="消息入库时间")


class Checkpoint(Base):
    __tablename__ = "museum_agent_checkpoints"
    # 同一会话内的两个边界都必须已落库，禁止摘要引用别的会话或尚未提交的消息。
    __table_args__ = (
        CheckConstraint("covered_through_seq <= triggered_at_seq"),
        ForeignKeyConstraint(
            ["conversation_id", "triggered_at_seq"], [Message.conversation_id, Message.seq]
        ),
        ForeignKeyConstraint(
            ["conversation_id", "covered_through_seq"], [Message.conversation_id, Message.seq]
        ),
        Index("ix_museum_agent_checkpoints_coverage", "conversation_id", "covered_through_seq"),
    )

    id: Mapped[UUID] = mapped_column(
        primary_key=True, server_default=text("uuidv7()"), comment="压缩检查点 UUIDv7"
    )
    conversation_id: Mapped[UUID] = mapped_column(comment="所属问答会话标识")
    triggered_at_seq: Mapped[int] = mapped_column(
        BigInteger, comment="触发压缩时最后一条原始消息序号"
    )
    covered_through_seq: Mapped[int] = mapped_column(
        BigInteger, comment="累计摘要覆盖到的原始消息序号，含该条"
    )
    summary: Mapped[dict[str, object]] = mapped_column(
        json_type, comment="累计上下文摘要，独立于原始消息"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), comment="检查点创建时间")
