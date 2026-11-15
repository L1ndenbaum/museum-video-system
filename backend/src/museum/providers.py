from collections.abc import AsyncIterator

import httpx
from dishka import AsyncContainer, Provider, Scope, from_context, make_async_container, provide

from museum.modules.accounts.service import AccountService, Passwords
from museum.modules.analysis.bailian import Bailian
from museum.modules.analysis.config import AnalysisConfig
from museum.modules.analysis.jobs import Jobs
from museum.modules.analysis.service import SegmentService
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.multipart import MultipartService
from museum.modules.videos.service import VideoService
from museum.shared.config.settings import Settings
from museum.shared.db.config import DatabaseConfig
from museum.shared.db.db import DatabaseProvider
from museum.shared.storage.config import StorageConfig
from museum.shared.storage.s3 import ObjectStorage, open_storage


class SettingsProvider(Provider):
    scope = Scope.APP
    settings = from_context(provides=Settings)

    @provide
    def analysis(self, settings: Settings) -> AnalysisConfig:
        return settings.analysis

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

    @provide(scope=Scope.APP)
    async def models(self, config: AnalysisConfig) -> AsyncIterator[Bailian]:
        async with httpx.AsyncClient(
            base_url=config.endpoint,
            timeout=httpx.Timeout(90, connect=10),
            headers={"Authorization": f"Bearer {config.api_key.get_secret_value()}"},
        ) as client:
            yield Bailian(client, config.enabled)

    segments = provide(SegmentService, scope=Scope.REQUEST)
    jobs = provide(Jobs, scope=Scope.APP)
    passwords = provide(Passwords, scope=Scope.APP)
    accounts = provide(AccountService, scope=Scope.REQUEST)
    multipart = provide(MultipartService, scope=Scope.REQUEST)
    service = provide(VideoService, scope=Scope.REQUEST)


def create_container(settings: Settings) -> AsyncContainer:
    return make_async_container(
        SettingsProvider(), DatabaseProvider(), AppProvider(), context={Settings: settings}
    )
