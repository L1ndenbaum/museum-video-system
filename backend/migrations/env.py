import asyncio
import logging

from alembic import context
from sqlalchemy import Connection

from museum.modules.accounts.models import Account  # noqa: F401
from museum.modules.analysis.models import AnalysisJob, Segment  # noqa: F401
from museum.modules.qa import models as qa_models  # noqa: F401
from museum.modules.videos.models import Video  # noqa: F401
from museum.shared.config.settings import Settings
from museum.shared.db.db import Base, open_engine
from museum.shared.logging.setup import configure_logging

settings = Settings()
configure_logging(settings.log, environment=settings.environment, service="museum-migrate")
logger = logging.getLogger("museum.migrations")


def migrate(connection: Connection) -> None:
    context.configure(
        connection=connection, target_metadata=Base.metadata, version_table="museum_alembic_version"
    )
    with context.begin_transaction():
        context.run_migrations()


async def run() -> None:
    async with open_engine(settings.database) as engine:
        async with engine.connect() as connection:
            await connection.run_sync(migrate)


try:
    if context.is_offline_mode():
        context.configure(
            url=settings.database.url.get_secret_value(),
            target_metadata=Base.metadata,
            literal_binds=True,
            version_table="museum_alembic_version",
        )
        with context.begin_transaction():
            context.run_migrations()
    else:
        asyncio.run(run())
except Exception:
    logger.error("数据库迁移失败", exc_info=True)
    raise SystemExit(1) from None
