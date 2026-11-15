import asyncio
import os
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from sqlalchemy import func, text, update
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from museum.modules.accounts.models import Account  # noqa: F401
from museum.modules.analysis.config import PIPELINE
from museum.modules.analysis.jobs import Jobs, LeaseLost
from museum.modules.analysis.models import AnalysisJob
from museum.modules.videos.models import Video
from museum.shared.db.db import Base


@asynccontextmanager
async def isolated_database():
    # 独立 schema 保证不会领取其他测试或开发者的任务。目标库须已启用 pgvector。
    url = os.environ["MUSEUM_TEST_DATABASE_URL"]
    schema = "test_analysis_" + uuid4().hex
    admin = create_async_engine(url)
    engine = create_async_engine(
        url, connect_args={"server_settings": {"search_path": schema + ",public"}}
    )
    try:
        async with admin.begin() as conn:
            await conn.execute(text(f"CREATE SCHEMA {schema}"))
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all, checkfirst=False)
        yield engine
    finally:
        await engine.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        await admin.dispose()


async def reclaim_interrupted_analysis():
    async with isolated_database() as engine:
        video_id, job_id = uuid4(), uuid4()
        now = datetime.now(UTC)
        async with AsyncSession(engine) as session, session.begin():
            session.add(
                Video(
                    id=video_id,
                    filename="test.mp4",
                    content_type="video/mp4",
                    size_bytes=42,
                    status="uploaded",
                    object_key="source",
                    object_version="v1",
                    created_at=now,
                    uploaded_at=now,
                    expires_at=now,
                )
            )
            await session.flush()
            session.add(
                AnalysisJob(id=job_id, video_id=video_id, source_version="v1", pipeline=PIPELINE)
            )
        jobs = Jobs(engine)
        owner = await jobs.claim()
        assert owner.id == job_id
        assert await jobs.claim() is None
        async with engine.begin() as conn:
            await conn.execute(
                update(AnalysisJob).where(AnalysisJob.id == job_id).values(lease_until=func.now())
            )
        replacement = await jobs.claim()
        assert replacement.id == owner.id
        assert replacement.token != owner.token
        with pytest.raises(LeaseLost):
            await jobs.fail(owner, "过期进程的写入", False)
        await jobs.renew(replacement)


@pytest.mark.skipif(
    not os.getenv("MUSEUM_TEST_DATABASE_URL"), reason="需要已启用 pgvector 的 PostgreSQL"
)
def test_expired_worker_cannot_overwrite_reclaimed_task():
    asyncio.run(reclaim_interrupted_analysis())
