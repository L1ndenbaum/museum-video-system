import type { VideoCatalog, CatalogSuggestion } from "@/entities/video";
import type { KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Slice, Video } from "@/features/catalog-workspace";
import { primaryButton } from "@/shared/ui/primitives";
import { cn } from "@/shared/lib/cn";
import { timeToSeconds } from "@/shared/lib/format";

type SummaryPanelProps = {
  video: Video;
  catalog?: VideoCatalog;
  confirmed: boolean;
  currentSeconds: number;
  points: KnowledgePoint[];
  topics: KnowledgeTopic[];
  slices: Slice[];
  onSeek: (seconds: number) => void;
  onConfirm: () => void;
  onAttach: (suggestion: CatalogSuggestion) => void;
  onNextStep: () => void;
};

export default function SummaryPanel({
  video,
  catalog,
  confirmed,
  currentSeconds,
  points,
  topics,
  slices,
  onSeek,
  onConfirm,
  onAttach,
  onNextStep,
}: SummaryPanelProps) {
  if (!catalog) {
    return (
      <div className="flex flex-col items-center justify-center rounded border border-dashed border-border px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded bg-muted text-muted-foreground">
          <i aria-hidden="true" className="ri-sparkling-line text-xl leading-none" />
        </span>
        <p className="mt-4 font-heading text-base text-foreground">
          {video.status === "transcribing" ? "正在转写，摘要排队中" : "这一讲还没有 AI 摘要"}
        </p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
          {video.status === "transcribing"
            ? "语音转写完成后，系统会自动产出概述、论证脉络、关键论点和知识点挂载建议。"
            : "可以先去逐字稿里校对文本，或直接进入标签编目。摘要生成后会自动出现在这里。"}
        </p>
      </div>
    );
  }

  const topicOf = (pointId: string) => {
    const point = points.find((item) => item.id === pointId);
    if (!point) return "";
    return topics.find((topic) => topic.id === point.topicId)?.name ?? "";
  };

  const isAttached = (suggestion: CatalogSuggestion) =>
    slices.some(
      (slice) => slice.pointId === suggestion.pointId && slice.startTime === suggestion.start,
    );

  // 根据当前播放时间点亮对应论证节点，让播放器与摘要结构形成联动。
  let activeOutlineId: string | null = null;
  for (const item of catalog.outline) {
    if (timeToSeconds(item.time) <= currentSeconds) {
      activeOutlineId = item.id;
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded border border-border bg-muted/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-primary text-primary-foreground">
              <i aria-hidden="true" className="ri-sparkling-line text-xs leading-none" />
            </span>
            <p className="font-label text-[12px] uppercase tracking-[0.18em] text-muted-foreground">
              AI 概述
            </p>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-[12px]",
              confirmed
                ? "border-primary/35 bg-primary/10 text-primary"
                : "border-notice/40 bg-notice/10 text-notice",
            )}
          >
            <i
              aria-hidden="true"
              className={`${confirmed ? "ri-checkbox-circle-line" : "ri-error-warning-line"} text-xs leading-none`}
            />
            {confirmed ? "摘要已确认" : "待人工确认"}
          </span>
        </div>
        <p className="mt-3 text-[0.87rem] leading-[1.85] text-foreground">{catalog.overview}</p>
        <blockquote className="mt-3.5 flex gap-2.5 rounded border border-border/80 border-l-[3px] border-l-notice bg-background px-3.5 py-2.5">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-notice">
            <i aria-hidden="true" className="ri-double-quotes-l text-xs leading-none" />
          </span>
          <p className="font-heading text-[0.86rem] leading-relaxed text-foreground">
            {catalog.thesis}
          </p>
        </blockquote>
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          {!confirmed ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onConfirm}
                  className={`${primaryButton} px-3 py-1.5 text-xs`}
                >
                  <i aria-hidden="true" className="ri-check-line text-sm leading-none" />
                  确认摘要
                </button>
                <span className="text-[12px] text-muted-foreground">
                  确认后该讲次可被检索、聚合与脚本生成调用
                </span>
              </div>
            </>
          ) : (
            <>
              <span className="text-[12px] text-muted-foreground">
                摘要已纳入可检索编目，可继续核对标准标签
              </span>
              <button
                type="button"
                onClick={onNextStep}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
              >
                下一步：标签编目
                <i aria-hidden="true" className="ri-arrow-right-line text-sm leading-none" />
              </button>
            </>
          )}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-sm text-foreground">论证脉络</h3>
          <p className="font-label text-[11px] text-muted-foreground">
            {catalog.outline.length} 个分论点 · 点击时间码定位
          </p>
        </div>
        <ol className="mt-3 space-y-0">
          {catalog.outline.map((item, index) => {
            const active = item.id === activeOutlineId;
            return (
              <li key={item.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                {index < catalog.outline.length - 1 ? (
                  <span
                    className="absolute left-[11px] top-6 h-[calc(100%-14px)] w-px bg-border"
                    aria-hidden="true"
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border font-label text-[11px] transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-primary/30 bg-primary/10 text-primary",
                  )}
                >
                  {index + 1}
                </span>
                <div
                  className={cn(
                    "min-w-0 flex-1 rounded px-2 py-1 -mx-2 -my-1 transition-colors",
                    active ? "bg-primary/5" : "",
                  )}
                >
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="text-[0.83rem] font-medium text-foreground">{item.title}</p>
                    <button
                      type="button"
                      onClick={() => onSeek(timeToSeconds(item.time))}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 font-label text-[11px] transition-colors",
                        active
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border bg-background text-primary hover:border-primary/40 hover:bg-primary/10",
                      )}
                    >
                      <i
                        aria-hidden="true"
                        className="ri-play-mini-fill text-[11px] leading-none"
                      />
                      {item.time}
                    </button>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                    {item.summary}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-sm text-foreground">关键论点摘录</h3>
          <p className="font-label text-[11px] text-muted-foreground">
            可单独引用为展签或短视频文案
          </p>
        </div>
        {/* 改为纵向排布，避免 3 张卡片在双列网格里留下孤立空白格。 */}
        <div className="mt-3 space-y-2.5">
          {catalog.keyPoints.map((point) => (
            <article
              key={point.id}
              className="rounded border border-border border-l-2 border-l-primary/50 bg-background px-3.5 py-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.84rem] leading-relaxed text-foreground">
                    「{point.quote}」
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                    {point.note}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSeek(timeToSeconds(point.time))}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start whitespace-nowrap rounded border border-border bg-muted/50 px-2 py-1 font-label text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                >
                  <i aria-hidden="true" className="ri-play-circle-line text-xs leading-none" />
                  {point.time}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 font-heading text-sm text-foreground">
            <i aria-hidden="true" className="ri-node-tree text-sm leading-none text-primary" />
            关联知识点建议
          </h3>
          <p className="font-label text-[11px] text-muted-foreground">AI 推荐，人工决定是否挂载</p>
        </div>
        <ul className="mt-3 space-y-2.5">
          {catalog.suggestions.map((suggestion) => {
            const point = points.find((item) => item.id === suggestion.pointId);
            const attached = isAttached(suggestion);
            return (
              <li
                key={`${suggestion.pointId}-${suggestion.start}`}
                className="rounded border border-border/70 bg-muted/50 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[0.84rem] font-medium text-foreground">
                      {point?.name ?? suggestion.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="whitespace-nowrap rounded border border-border/80 bg-background px-1.5 py-0.5">
                        {topicOf(suggestion.pointId) || "未归入单元"}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSeek(timeToSeconds(suggestion.start))}
                        title="定位预览该段画面"
                        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 font-label text-primary transition-colors hover:bg-primary/10"
                      >
                        <i
                          aria-hidden="true"
                          className="ri-play-mini-fill text-[11px] leading-none"
                        />
                        {suggestion.start} – {suggestion.end}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      title={`匹配度 ${suggestion.confidence}%`}
                      className="flex items-center gap-1.5 font-label text-[11px] text-muted-foreground"
                    >
                      <span className="h-1 w-10 overflow-hidden rounded bg-border">
                        <span
                          className="block h-full rounded bg-primary"
                          style={{ width: `${suggestion.confidence}%` }}
                        />
                      </span>
                      {suggestion.confidence}%
                    </span>
                    {attached ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-primary/30 bg-primary/10 px-2.5 py-1 text-[12px] text-primary">
                        <i aria-hidden="true" className="ri-check-line text-xs leading-none" />
                        已挂载
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAttach(suggestion)}
                        className={`${primaryButton} px-2.5 py-1 text-[12px]`}
                      >
                        挂载片段
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                  {suggestion.reason}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
