import asyncio
import logging

from alembic import context
from sqlalchemy import Connection

from museum.config import Settings
from museum.db import Base, create_engine
from museum.logging_config import configure_logging
from museum.videos import models  # noqa: F401

settings = Settings()
configure_logging(settings, service="museum-migrate")
logger = logging.getLogger("museum.migrations")


def migrate(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run() -> None:
    engine = create_engine(settings)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(migrate)
    finally:
        await engine.dispose()


try:
    if context.is_offline_mode():
        context.configure(
            url=settings.database_url.get_secret_value(),
            target_metadata=Base.metadata,
            literal_binds=True,
        )
        with context.begin_transaction():
            context.run_migrations()
    else:
        asyncio.run(run())
except Exception:
    logger.error("数据库迁移失败", exc_info=True)
    raise SystemExit(1) from None
