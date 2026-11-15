from uuid import UUID

from sqlalchemy import String, text
from sqlalchemy.orm import Mapped, mapped_column

from museum.shared.db.db import Base


class Account(Base):
    __tablename__ = "museum_accounts"

    id: Mapped[UUID] = mapped_column(
        primary_key=True, server_default=text("uuidv7()"), comment="账号标识"
    )
    username: Mapped[str] = mapped_column(String(32), unique=True, comment="规范化后的唯一登录名")
    password_hash: Mapped[str] = mapped_column(String(255), comment="用于认证的密码哈希")
