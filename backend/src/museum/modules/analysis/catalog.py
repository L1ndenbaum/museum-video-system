from collections import Counter, defaultdict
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from museum.modules.analysis.models import Segment


async def video_labels(
    session: AsyncSession, published_jobs: list[UUID]
) -> dict[UUID, tuple[str, list[str]]]:
    if not published_jobs:
        return {}
    # 只取本页已发布的元数据，按画面时长确定主分类，标签按覆盖片段数排序。
    rows = await session.execute(
        select(Segment.job_id, Segment.category, Segment.tags, Segment.end_ms - Segment.start_ms)
        .where(Segment.job_id.in_(published_jobs))
        .order_by(Segment.job_id, Segment.start_ms)
    )
    categories: dict[UUID, Counter[str]] = defaultdict(Counter)
    tags: dict[UUID, Counter[str]] = defaultdict(Counter)
    for job_id, category, labels, duration in rows:
        categories[job_id][category] += duration
        tags[job_id].update(dict.fromkeys(labels, 1))
    return {
        job_id: (counts.most_common(1)[0][0], [tag for tag, _ in tags[job_id].most_common(12)])
        for job_id, counts in categories.items()
    }
