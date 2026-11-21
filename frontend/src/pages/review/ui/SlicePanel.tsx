import type { KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Slice } from "@/features/catalog-workspace";
import { ghostButton } from "@/shared/ui/primitives";
import { cn } from "@/shared/lib/cn";
import { formatDuration, timeToSeconds } from "@/shared/lib/format";

type SlicePanelProps = {
  slices: Slice[];
  points: KnowledgePoint[];
  topics: KnowledgeTopic[];
  currentSeconds: number;
  onSeek: (seconds: number) => void;
  onDelete: (id: string) => void;
  onOpenTranscript: () => void;
};

export default function SlicePanel({
  slices,
  points,
  topics,
  currentSeconds,
  onSeek,
  onDelete,
  onOpenTranscript,
}: SlicePanelProps) {
  if (slices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded border border-dashed border-border px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded bg-muted text-muted-foreground">
          <i aria-hidden="true" className="ri-scissors-cut-line text-xl leading-none" />
        </span>
        <p className="mt-4 font-heading text-base text-foreground">还没有可复用的切片</p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
          在逐字稿里勾选一段话，挂到对应知识点上，这段画面就能被导览、微展览和短视频应用直接调用。
        </p>
        <button type="button" onClick={onOpenTranscript} className={`${ghostButton} mt-4`}>
          <i aria-hidden="true" className="ri-file-text-line text-base leading-none" />
          从逐字稿选取片段
        </button>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {slices.map((slice) => {
        const point = points.find((item) => item.id === slice.pointId);
        const topic = point ? topics.find((item) => item.id === point.topicId) : undefined;
        const startSec = timeToSeconds(slice.startTime);
        const endSec = timeToSeconds(slice.endTime);
        const clipDuration = Math.max(0, endSec - startSec);
        const isPlaying = currentSeconds >= startSec && currentSeconds <= endSec && endSec > 0;
        return (
          <li
            key={slice.id}
            className={cn(
              "flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0 transition-colors",
              isPlaying ? "rounded bg-primary/5 px-2 -mx-2" : "",
            )}
          >
            <button
              type="button"
              onClick={() => onSeek(startSec)}
              aria-label={`播放 ${slice.title}`}
              className={cn(
                "mt-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors",
                isPlaying
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-muted text-primary hover:border-primary/40 hover:bg-primary/10",
              )}
            >
              <i aria-hidden="true" className="ri-play-fill text-sm leading-none" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[0.84rem] leading-snug text-foreground">{slice.title}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-label text-[11px] text-muted-foreground">
                <span className={isPlaying ? "text-primary" : undefined}>
                  {slice.startTime} – {slice.endTime}
                </span>
                {clipDuration > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>时长 {formatDuration(clipDuration)}</span>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span>{slice.id}</span>
                <span aria-hidden="true">·</span>
                <span>{slice.createdBy}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="max-w-[220px] truncate whitespace-nowrap rounded border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
                  {point?.name ?? "未挂载知识点"}
                </span>
                {topic ? (
                  <span className="font-label text-[11px] text-muted-foreground">{topic.name}</span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDelete(slice.id)}
              aria-label={`删除切片 ${slice.title}`}
              title="删除切片"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:border-primary/45 hover:bg-primary/5 hover:text-primary"
            >
              <i aria-hidden="true" className="ri-delete-bin-6-line text-sm leading-none" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
