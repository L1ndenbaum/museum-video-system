from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, DateTime, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base

json_type = JSON().with_variant(JSONB(), "postgresql")


class Conversation(Base):
    __tablename__ = "museum_sessions"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    account_id: Mapped[UUID] = mapped_column()
    title: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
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

    id: Mapped[UUID] = mapped_column(primary_key=True)
    session_id: Mapped[UUID]
    position: Mapped[int]
    protocol_version: Mapped[int]
    status: Mapped[str] = mapped_column(String(16))
    error: Mapped[dict[str, str] | None] = mapped_column(json_type)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ConversationItem(Base):
    __tablename__ = "museum_turn_items"
    __table_args__ = (UniqueConstraint("turn_id", "position"), CheckConstraint("position >= 1"))

    id: Mapped[UUID] = mapped_column(primary_key=True)
    turn_id: Mapped[UUID]
    position: Mapped[int]
    kind: Mapped[str] = mapped_column(String(32))
    payload: Mapped[dict[str, object]] = mapped_column(json_type)
