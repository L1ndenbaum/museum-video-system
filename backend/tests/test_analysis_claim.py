import asyncio
import os
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from postgres_fixture import isolated_database
from sqlalchemy import func, update
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.accounts.models import Account  # noqa: F401
from museum.modules.analysis.config import PIPELINE
from museum.modules.analysis.jobs import Jobs, LeaseLost
from museum.modules.analysis.models import AnalysisJob
from museum.modules.videos.models import Video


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
