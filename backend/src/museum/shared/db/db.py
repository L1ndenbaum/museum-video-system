from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dishka import Provider, Scope, provide
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from museum.shared.db.config import DatabaseConfig


class Base(DeclarativeBase):
    pass


@asynccontextmanager
async def open_engine(config: DatabaseConfig) -> AsyncIterator[AsyncEngine]:
    engine = create_async_engine(config.url.get_secret_value(), pool_pre_ping=True)
    try:
        yield engine
    finally:
        await engine.dispose()


class DatabaseProvider(Provider):
    @provide(scope=Scope.APP)
    async def engine(self, config: DatabaseConfig) -> AsyncIterator[AsyncEngine]:
        async with open_engine(config) as engine:
            yield engine

    @provide(scope=Scope.REQUEST)
    async def session(self, engine: AsyncEngine) -> AsyncIterator[AsyncSession]:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            yield session
