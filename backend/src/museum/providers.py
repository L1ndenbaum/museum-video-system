from collections.abc import AsyncIterator

from dishka import Provider, Scope, from_context, provide

from museum.modules.storage.config import StorageConfig
from museum.modules.storage.s3 import ObjectStorage, open_storage
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.service import VideoService
from museum.shared.config.settings import Settings
from museum.shared.db.config import DatabaseConfig


class SettingsProvider(Provider):
    scope = Scope.APP
    settings = from_context(provides=Settings)

    @provide
    def database(self, settings: Settings) -> DatabaseConfig:
        return settings.database

    @provide
    def storage(self, settings: Settings) -> StorageConfig:
        return settings.storage

    @provide
    def upload(self, settings: Settings) -> UploadConfig:
        return settings.upload


class AppProvider(Provider):
    @provide(scope=Scope.APP)
    async def storage(self, config: StorageConfig) -> AsyncIterator[ObjectStorage]:
        async with open_storage(config) as storage:
            yield storage

    service = provide(VideoService, scope=Scope.REQUEST)
