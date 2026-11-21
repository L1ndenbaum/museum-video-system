import type { Video } from "@/features/catalog-workspace";
import { cn } from "@/shared/lib/cn";
import { formatDuration } from "@/shared/lib/format";

type VideoPlayerProps = {
  video: Video;
  currentSeconds: number;
  playing: boolean;
  activeCaption?: string;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
};

export default function VideoPlayer({
  video,
  currentSeconds,
  playing,
  activeCaption,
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

  const activeSegmentIndex = segments.findIndex(
    (segment, index) =>
      currentSeconds >= segment.start &&
      (index === segments.length - 1
        ? currentSeconds <= segment.end
        : currentSeconds < segment.end),
  );

  return (
    <section className="overflow-hidden rounded border border-border bg-inverse">
      <div className="relative aspect-video w-full">
        <img
          src={video.cover}
          alt={`${video.title} 画面预览`}
          title={`${video.title} 视频预览`}
          className="h-full w-full object-cover object-top opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-inverse via-inverse/35 to-inverse/20" />

        <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:top-3.5">
          <div className="flex items-center gap-1.5">
            <span className="rounded border border-inverse-foreground/20 bg-inverse/60 px-2 py-0.5 font-label text-[10px] text-inverse-foreground/85 backdrop-blur">
              {video.id}
            </span>
            <span className="rounded border border-inverse-foreground/20 bg-inverse/60 px-2 py-0.5 font-label text-[10px] text-inverse-foreground/85 backdrop-blur">
              {formatDuration(video.duration)}
            </span>
          </div>
          {/* 将演示说明收在右上角，避免窄屏时与画面中央播放键重叠。 */}
          <span className="rounded border border-inverse-foreground/20 bg-inverse/60 px-2 py-0.5 text-[10px] text-inverse-foreground/75 backdrop-blur">
            演示预览 · 静态封面
          </span>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? "暂停预览" : "播放预览"}
          className="absolute left-1/2 top-[43%] flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-inverse-foreground/40 bg-inverse/50 text-inverse-foreground backdrop-blur transition-transform hover:scale-105 hover:bg-inverse/70 sm:h-14 sm:w-14"
        >
          <i
            aria-hidden="true"
            className={`${playing ? "ri-pause-fill" : "ri-play-fill"} text-xl leading-none sm:text-2xl`}
          />
        </button>

        <div className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-3.5">
          <p className="truncate font-heading text-sm text-inverse-foreground sm:text-base">
            {video.title}
          </p>
          {activeCaption ? (
            <p className="mt-0.5 truncate text-[11px] text-inverse-foreground/75">
              {activeCaption}
            </p>
          ) : null}
          <input
            type="range"
            aria-label="演示播放进度"
            min={0}
            max={video.duration}
            step={1}
            value={currentSeconds}
            onChange={(event) => onSeek(Number(event.target.value))}
            className="mt-2 block h-1.5 w-full cursor-pointer accent-notice"
          />
          <div className="mt-1 flex items-center justify-between font-label text-[10px] text-inverse-foreground/70">
            <span>{formatDuration(currentSeconds)}</span>
            <span>{formatDuration(video.duration)}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-inverse-foreground/10 px-3.5 py-3 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-inverse-foreground/70">语义分段定位</p>
          <p className="font-label text-[10px] text-inverse-foreground/65">
            {segmentCount > 0 ? `共 ${segmentCount} 个片段` : "等待转写完成"}
          </p>
        </div>
        {segmentCount > 0 ? (
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {segments.map((segment) => {
              const isActive = segment.index === activeSegmentIndex;
              return (
                <button
                  key={segment.index}
                  type="button"
                  onClick={() => onSeek(segment.start)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-1 whitespace-nowrap rounded border px-2 py-1 font-label text-[10.5px] transition-colors",
                    isActive
                      ? "border-notice/70 bg-notice/20 text-inverse-foreground"
                      : "border-inverse-foreground/15 bg-inverse-foreground/5 text-inverse-foreground/65 hover:border-inverse-foreground/35 hover:text-inverse-foreground/95",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1 w-1 rounded-full",
                        isActive ? "bg-notice" : "bg-inverse-foreground/30",
                      )}
                    />
                    片段 {segment.index + 1}
                  </span>
                  <span className="opacity-80">{formatDuration(segment.start)}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 rounded border border-dashed border-inverse-foreground/15 px-2.5 py-2 text-[11px] text-inverse-foreground/65">
            该视频仍在转写，完成后会自动按语义转折拆分为 8–10 个片段。
          </p>
        )}
      </div>
    </section>
  );
}
