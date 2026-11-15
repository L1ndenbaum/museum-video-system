"""建立登录账号，规范化后的用户名全库唯一。"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "accounts",
        sa.Column("id", sa.Uuid(), primary_key=True, comment="账号标识"),
        sa.Column(
            "username", sa.String(32), nullable=False, unique=True, comment="规范化后的唯一登录名"
        ),
        sa.Column("password_hash", sa.String(255), nullable=False, comment="用于认证的密码哈希"),
    )


def downgrade() -> None:
    op.drop_table("accounts")
