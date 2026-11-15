import asyncio
import logging
import signal
from contextlib import suppress
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from sqlalchemy import select

from museum.modules.analysis import media
from museum.modules.analysis.bailian import BailianAnalysis, BailianEmbedding, ModelError
from museum.modules.analysis.config import AnalysisConfig
from museum.modules.analysis.jobs import LEASE_TIME, Claim, Jobs, LeaseLost
from museum.modules.analysis.models import Segment
from museum.providers import create_container
from museum.shared.config.settings import Settings
from museum.shared.logging.setup import configure_logging
from museum.shared.storage.s3 import ObjectStorage

logger = logging.getLogger("museum.analysis.worker")


class Analyzer:
    def __init__(
        self,
        jobs: Jobs,
        models: BailianAnalysis,
        embedding: BailianEmbedding,
        storage: ObjectStorage,
    ) -> None:
        self.jobs = jobs
        self.models = models
        self.embedding = embedding
        self.storage = storage

    async def process(self, claim: Claim, directory: Path) -> None:
        preview = directory / "preview.mp4"
        if claim.preview_version:
            await self.storage.download(claim.preview_key, claim.preview_version, preview)
        else:
            original = directory / "source"
            await self.storage.download(claim.source_key, claim.source_version, original)
            await media.make_preview(original, preview)
            original.unlink()
            version = await self.storage.put_preview(claim.preview_key, preview)
            async with self.jobs.locked(claim) as (_, job):
                job.preview_version = version
        info = await media.media_info(preview)
        for start, end in media.windows(info.duration_ms):
            await self.segment(claim, preview, start, end, info.audio)
        async with self.jobs.locked(claim) as (_, job):
            job.status = "ready"
            job.lease = job.lease_until = None

    async def segment(self, claim: Claim, preview: Path, start: int, end: int, audio: bool) -> None:
        async with self.jobs.locked(claim) as (session, _):
            row = (
                await session.execute(
                    select(
                        Segment.id,
                        Segment.frame_times_ms,
                        Segment.summary,
                        Segment.transcript,
                        Segment.category,
                        Segment.tags,
                        Segment.embedding.is_not(None).label("indexed"),
                    ).where(Segment.job_id == claim.id, Segment.start_ms == start)
                )
            ).first()
        if row and row.indexed:
            return
        times = row.frame_times_ms if row else await media.sample_times(preview, start, end)
        images = await media.read_frames(preview, times)
        if row:
            segment_id, summary, transcript, category, tags = (
                row.id,
                row.summary,
                row.transcript,
                row.category,
                row.tags,
            )
        else:
            sound = await media.read_audio(preview, start, end) if audio else b""
            transcript = await self.models.transcribe(sound) if sound else ""
            caption = await self.models.caption(images, transcript)
            segment_id = uuid4()
            summary, category, tags = caption.summary, caption.category, caption.tags
            # 单独提交转写和编目。向量调用失败后，重试不重复计费已完成的理解阶段。
            async with self.jobs.locked(claim) as (session, _):
                session.add(
                    Segment(
                        id=segment_id,
                        job_id=claim.id,
                        start_ms=start,
                        end_ms=end,
                        frame_times_ms=times,
                        summary=summary,
                        category=category,
                        tags=tags,
                        transcript=transcript,
                    )
                )
        vector = await self.embedding.embed(
            "\n".join([summary, category, *tags, transcript]), images
        )
        async with self.jobs.locked(claim) as (session, _):
            segment = await session.get_one(Segment, segment_id)
            segment.embedding = vector

    async def heartbeat(self, claim: Claim) -> None:
        while True:
            await asyncio.sleep(LEASE_TIME.total_seconds() / 3)
            await self.jobs.renew(claim)

    async def run_once(self) -> bool:
        claim = await self.jobs.claim()
        if not claim:
            return False
        logger.info("领取视频分析任务", extra={"job_id": str(claim.id)})
        with TemporaryDirectory(prefix="museum-analysis-") as root:
            analysis = asyncio.create_task(self.process(claim, Path(root)))
            heartbeat = asyncio.create_task(self.heartbeat(claim))
            try:
                done, _ = await asyncio.wait(
                    {analysis, heartbeat}, return_when=asyncio.FIRST_COMPLETED
                )
                for task in done:
                    task.result()
            except LeaseLost:
                logger.info("分析租约已失效", extra={"job_id": str(claim.id)})
            except Exception as exc:
                known = isinstance(exc, (ModelError, media.MediaError))
                retryable = (
                    exc.retryable
                    if isinstance(exc, ModelError)
                    else not isinstance(exc, media.MediaError)
                )
                logger.error("视频分析失败", extra={"job_id": str(claim.id)}, exc_info=True)
                with suppress(LeaseLost):
                    await self.jobs.fail(
                        claim, str(exc) if known else "分析依赖暂不可用", retryable
                    )
            finally:
                for task in (analysis, heartbeat):
                    task.cancel()
                await asyncio.gather(analysis, heartbeat, return_exceptions=True)
        return True


async def main() -> None:
    settings = Settings()
    configure_logging(settings.log, environment=settings.environment, service="museum-worker")
    # Compose 停止时先取消 FFmpeg 和心跳，退出临时目录；未完成的任务由租约恢复。
    current = asyncio.current_task()
    assert current
    asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, current.cancel)
    container = create_container(settings)
    try:
        if not (await container.get(AnalysisConfig)).enabled:
            logger.warning("百炼密钥未配置，分析任务将保留在数据库中")
            await asyncio.Event().wait()
        analyzer = Analyzer(
            await container.get(Jobs),
            await container.get(BailianAnalysis),
            await container.get(BailianEmbedding),
            await container.get(ObjectStorage),
        )
        while True:
            if not await analyzer.run_once():
                await asyncio.sleep(2)
    finally:
        await container.close()


if __name__ == "__main__":
    with suppress(asyncio.CancelledError):
        asyncio.run(main())
