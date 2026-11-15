from collections.abc import AsyncIterator

import httpx
from dishka import AsyncContainer, Provider, Scope, from_context, make_async_container, provide
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.alibaba import AlibabaProvider

from museum.modules.accounts.service import AccountService, Passwords
from museum.modules.analysis.bailian import BailianAnalysis, BailianEmbedding
from museum.modules.analysis.config import AnalysisConfig
from museum.modules.analysis.contracts import SearchSegmentsRequest, SearchSegmentsResponse
from museum.modules.analysis.jobs import Jobs
from museum.modules.analysis.service import SegmentService
from museum.modules.qa.history import QuestionHistory
from museum.modules.qa.service import QuestionService, build_agent
from museum.modules.videos.config import UploadConfig
from museum.modules.videos.multipart import MultipartService
from museum.modules.videos.service import VideoService
from museum.shared.config.settings import Settings
from museum.shared.db.config import DatabaseConfig
from museum.shared.db.db import DatabaseProvider
from museum.shared.http.contracts import AppError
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
    async def alibaba(self, config: AnalysisConfig) -> AsyncIterator[AlibabaProvider]:
        if not config.enabled:
            raise AppError("ANALYSIS_NOT_CONFIGURED", "尚未配置百炼密钥", 503)
        async with AlibabaProvider(
            api_key=config.api_key.get_secret_value(),
            base_url=config.endpoint.rstrip("/") + "/compatible-mode/v1",
        ) as provider:
            yield provider

    analysis_models = provide(BailianAnalysis, scope=Scope.APP)

    @provide(scope=Scope.APP)
    async def embedding(self, config: AnalysisConfig) -> AsyncIterator[BailianEmbedding]:
        async with httpx.AsyncClient(
            base_url=config.endpoint,
            timeout=httpx.Timeout(90, connect=10),
            headers={"Authorization": f"Bearer {config.api_key.get_secret_value()}"},
        ) as client:
            yield BailianEmbedding(client, config.enabled)

    segments = provide(SegmentService, scope=Scope.REQUEST)

    @provide(scope=Scope.APP)
    async def questions(
        self, settings: Settings, container: AsyncContainer, provider: AlibabaProvider
    ) -> AsyncIterator[QuestionService]:
        async def search(request: SearchSegmentsRequest) -> SearchSegmentsResponse:
            # 检索后立即归还数据库连接，避免生成回答期间占用连接池。
            async with container() as scope:
                segments = await scope.get(SegmentService)
                return await segments.search(request)

        async with build_agent(OpenAIChatModel(settings.qa.model, provider=provider)) as agent:
            yield QuestionService(agent, search)

    history = provide(QuestionHistory, scope=Scope.APP)
    jobs = provide(Jobs, scope=Scope.APP)
    passwords = provide(Passwords, scope=Scope.APP)
    accounts = provide(AccountService, scope=Scope.REQUEST)
    multipart = provide(MultipartService, scope=Scope.REQUEST)
    service = provide(VideoService, scope=Scope.REQUEST)


def create_container(settings: Settings) -> AsyncContainer:
    return make_async_container(
        SettingsProvider(), DatabaseProvider(), AppProvider(), context={Settings: settings}
    )
