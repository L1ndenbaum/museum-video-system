from collections.abc import AsyncIterator

from dishka import Provider, Scope, from_context, provide

from museum.modules.accounts.service import AccountService, Passwords
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.multipart import MultipartService
from museum.modules.videos.service import VideoService
from museum.shared.config.settings import Settings
from museum.shared.db.config import DatabaseConfig
from museum.shared.storage.config import StorageConfig
from museum.shared.storage.s3 import ObjectStorage, open_storage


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

    passwords = provide(Passwords, scope=Scope.APP)
    accounts = provide(AccountService, scope=Scope.REQUEST)
    multipart = provide(MultipartService, scope=Scope.REQUEST)
    service = provide(VideoService, scope=Scope.REQUEST)
