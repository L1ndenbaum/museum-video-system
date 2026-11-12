from collections.abc import AsyncIterator, Iterator

from dishka import Provider, Scope, provide
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from museum.config import Settings
from museum.db import create_engine
from museum.storage.s3 import ObjectStorage, S3Storage
from museum.videos.service import VideoService


class AppProvider(Provider):
    @provide(scope=Scope.APP)
    async def engine(self, settings: Settings) -> AsyncIterator[AsyncEngine]:
        engine = create_engine(settings)
        yield engine
        await engine.dispose()

    @provide(scope=Scope.REQUEST)
    async def session(self, engine: AsyncEngine) -> AsyncIterator[AsyncSession]:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            yield session

    @provide(scope=Scope.APP)
    def storage(self, settings: Settings) -> Iterator[ObjectStorage]:
        storage = S3Storage(settings)
        yield storage
        storage.close()

    service = provide(VideoService, scope=Scope.REQUEST)
