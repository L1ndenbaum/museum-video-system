from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import timedelta
from uuid import UUID, uuid4

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from museum.modules.analysis.config import PIPELINE
from museum.modules.analysis.models import AnalysisJob
from museum.modules.videos.models import Video

LEASE_TIME = timedelta(minutes=2)
MAX_ATTEMPTS = 4


class LeaseLost(Exception):
    pass


@dataclass(frozen=True)
class Claim:
    id: UUID
    token: UUID
    source_key: str
    source_version: str
    preview_key: str
    preview_version: str | None


class Jobs:
    def __init__(self, engine: AsyncEngine) -> None:
        self.engine = engine

    async def claim(self) -> Claim | None:
        async with AsyncSession(self.engine) as session, session.begin():
            row = (
                await session.execute(
                    select(AnalysisJob, Video.object_key)
                    .join(Video, Video.id == AnalysisJob.video_id)
                    .where(
                        AnalysisJob.pipeline == PIPELINE,
                        AnalysisJob.source_version == Video.object_version,
                        or_(
                            and_(
                                AnalysisJob.status == "queued",
                                AnalysisJob.available_at <= func.now(),
                            ),
                            and_(
                                AnalysisJob.status == "running",
                                AnalysisJob.lease_until <= func.now(),
                            ),
                        ),
                    )
                    .order_by(AnalysisJob.available_at, AnalysisJob.id)
                    .limit(1)
                    .with_for_update(of=AnalysisJob, skip_locked=True)
                )
            ).first()
            if row is None:
                return None
            job, key = row
            if job.attempts >= MAX_ATTEMPTS:
                job.status, job.error = "failed", "分析进程多次中断"
                job.lease = job.lease_until = None
                return None
            now = (await session.execute(select(func.now()))).scalar_one()
            job.lease, job.lease_until = uuid4(), now + LEASE_TIME
            job.attempts += 1
            job.status, job.error = "running", None
            return Claim(
                job.id, job.lease, key, job.source_version, job.preview_key, job.preview_version
            )

    @asynccontextmanager
    async def locked(self, claim: Claim) -> AsyncIterator[tuple[AsyncSession, AnalysisJob]]:
        async with AsyncSession(self.engine) as session, session.begin():
            job = await session.scalar(
                select(AnalysisJob)
                .where(
                    AnalysisJob.id == claim.id,
                    AnalysisJob.status == "running",
                    AnalysisJob.lease == claim.token,
                    AnalysisJob.lease_until > func.now(),
                )
                .with_for_update()
            )
            if job is None:
                raise LeaseLost
            yield session, job

    async def renew(self, claim: Claim) -> None:
        async with self.locked(claim) as (session, job):
            now = (await session.execute(select(func.now()))).scalar_one()
            job.lease_until = now + LEASE_TIME

    async def fail(self, claim: Claim, reason: str, retryable: bool) -> None:
        async with self.locked(claim) as (session, job):
            job.lease = job.lease_until = None
            job.error = reason
            job.status = "failed"
            if retryable and job.attempts < MAX_ATTEMPTS:
                now = (await session.execute(select(func.now()))).scalar_one()
                job.status = "queued"
                job.available_at = now + timedelta(seconds=15 * 2 ** (job.attempts - 1))
