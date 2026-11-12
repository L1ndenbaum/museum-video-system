import type { KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Slice } from "@/features/catalog-workspace";
import { ghostButton } from "@/shared/ui/primitives";
import { timeToSeconds } from "@/shared/lib/format";

type SlicePanelProps = {
  slices: Slice[];
  points: KnowledgePoint[];
  topics: KnowledgeTopic[];
  onSeek: (seconds: number) => void;
  onDelete: (id: string) => void;
  onOpenTranscript: () => void;
};

export default function SlicePanel({
  slices,
  points,
  topics,
  onSeek,
  onDelete,
  onOpenTranscript,
}: SlicePanelProps) {
  if (slices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-foreground-950/15 px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded bg-background-100 text-foreground-400">
          <i aria-hidden="true" className="ri-scissors-cut-line text-xl leading-none" />
        </span>
        <p className="mt-4 font-heading text-base text-foreground-800">还没有可复用的切片</p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-foreground-500">
          在逐字稿里勾选一段话，挂到对应知识点上，这段画面就能被导览、微展览和短视频应用直接调用。
        </p>
        <button type="button" onClick={onOpenTranscript} className={`${ghostButton} mt-4`}>
          <i aria-hidden="true" className="ri-file-text-line text-base leading-none" />
          打开逐字稿
        </button>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-background-200">
      {slices.map((slice) => {
        const point = points.find((item) => item.id === slice.pointId);
        const topic = point ? topics.find((item) => item.id === point.topicId) : undefined;
        return (
          <li key={slice.id} className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
            <button
              type="button"
              onClick={() => onSeek(timeToSeconds(slice.startTime))}
              aria-label={`播放 ${slice.title}`}
              className="mt-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-foreground-950/15 bg-background-100 text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-50"
            >
              <i aria-hidden="true" className="ri-play-fill text-sm leading-none" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[0.83rem] leading-snug text-foreground-900">{slice.title}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-label text-[11px] text-foreground-500">
                <span>
                  {slice.startTime} – {slice.endTime}
                </span>
                <span className="text-foreground-300">·</span>
                <span>{slice.id}</span>
                <span className="text-foreground-300">·</span>
                <span>{slice.createdBy}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="max-w-[220px] truncate whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary-700">
                  {point?.name ?? "未挂载知识点"}
                </span>
                {topic ? (
                  <span className="font-label text-[11px] text-foreground-400">{topic.name}</span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDelete(slice.id)}
              aria-label={`删除切片 ${slice.title}`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-foreground-950/15 text-foreground-500 transition-colors hover:border-secondary-300 hover:text-secondary-700"
            >
              <i aria-hidden="true" className="ri-delete-bin-6-line text-sm leading-none" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
