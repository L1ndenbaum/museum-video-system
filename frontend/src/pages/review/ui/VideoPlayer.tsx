import type { Video } from "@/features/catalog-workspace";
import { formatDuration } from "@/shared/lib/format";

type VideoPlayerProps = {
  video: Video;
  currentSeconds: number;
  playing: boolean;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
};

export default function VideoPlayer({
  video,
  currentSeconds,
  playing,
  onToggle,
  onSeek,
}: VideoPlayerProps) {
  const segmentCount = Math.max(video.segments, 0);
  const segments = Array.from({ length: segmentCount }, (_, index) => {
    const start = Math.floor((video.duration / segmentCount) * index);
    const end =
      index === segmentCount - 1
        ? video.duration
        : Math.floor((video.duration / segmentCount) * (index + 1));
    return { index, start, end };
  });

  return (
    <section className="overflow-hidden rounded-xl border border-background-300 bg-foreground-950">
      <div className="relative aspect-video w-full">
        <img
          src={video.cover}
          alt={`${video.title} 画面预览`}
          title={`${video.title} 视频预览`}
          className="h-full w-full object-cover object-top opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-foreground-950 via-foreground-950/25 to-foreground-950/10" />

        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <span className="rounded border border-background-50/25 bg-foreground-950/50 px-2 py-0.5 font-label text-[10px] text-background-50/80 backdrop-blur">
            {video.id}
          </span>
          <span className="rounded border border-background-50/25 bg-foreground-950/50 px-2 py-0.5 font-label text-[10px] text-background-50/80 backdrop-blur">
            {formatDuration(video.duration)}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? "暂停预览" : "播放预览"}
          className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-background-50/40 bg-foreground-950/40 text-background-50 backdrop-blur transition-transform hover:scale-105"
        >
          <i
            aria-hidden="true"
            className={`${playing ? "ri-pause-fill" : "ri-play-fill"} text-2xl leading-none`}
          />
        </button>

        <div className="absolute inset-x-4 bottom-4">
          <p className="mb-2 text-[11px] text-background-50/70">演示播放器 · 静态封面与时间轴</p>
          <p className="mb-2 truncate font-heading text-sm text-background-50 md:text-base">
            {video.title}
          </p>
          <input
            type="range"
            aria-label="演示播放进度"
            min={0}
            max={video.duration}
            step={1}
            value={currentSeconds}
            onChange={(event) => onSeek(Number(event.target.value))}
            className="block h-2 w-full accent-accent-400"
          />
          <div className="mt-1.5 flex items-center justify-between font-label text-[10px] text-background-50/70">
            <span>{formatDuration(currentSeconds)}</span>
            <span>{formatDuration(video.duration)}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-background-50/10 px-4 py-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] text-background-50/55">演示片段时间轴</p>
          <p className="font-label text-[10px] text-background-50/40">
            {segmentCount > 0 ? `${segmentCount} 个知识片段` : "等待转写完成"}
          </p>
        </div>
        {segmentCount > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {segments.map((segment) => {
              const isActive = currentSeconds >= segment.start && currentSeconds < segment.end;
              return (
                <button
                  key={segment.index}
                  type="button"
                  onClick={() => onSeek(segment.start)}
                  className={`cursor-pointer whitespace-nowrap rounded border px-2 py-1 font-label text-[10px] transition-colors ${
                    isActive
                      ? "border-accent-400/60 bg-accent-500/20 text-accent-200"
                      : "border-background-50/15 bg-background-50/5 text-background-50/60 hover:border-background-50/30 hover:text-background-50/90"
                  }`}
                >
                  第 {segment.index + 1} 段 · {formatDuration(segment.start)}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 rounded border border-dashed border-background-50/15 px-2.5 py-2 text-[11px] text-background-50/45">
            该视频仍在转写，完成后会自动按语义转折拆分为 8–10 个片段。
          </p>
        )}
      </div>
    </section>
  );
}
