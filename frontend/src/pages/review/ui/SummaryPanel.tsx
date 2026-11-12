import type { VideoCatalog, CatalogSuggestion } from "@/entities/video";
import type { KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Slice, Video } from "@/features/catalog-workspace";
import { primaryButton, ghostButton } from "@/shared/ui/primitives";
import { timeToSeconds } from "@/shared/lib/format";

type SummaryPanelProps = {
  video: Video;
  catalog?: VideoCatalog;
  confirmed: boolean;
  points: KnowledgePoint[];
  topics: KnowledgeTopic[];
  slices: Slice[];
  onSeek: (seconds: number) => void;
  onConfirm: () => void;
  onAttach: (suggestion: CatalogSuggestion) => void;
};

export default function SummaryPanel({
  video,
  catalog,
  confirmed,
  points,
  topics,
  slices,
  onSeek,
  onConfirm,
  onAttach,
}: SummaryPanelProps) {
  if (!catalog) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-foreground-950/15 px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded bg-background-100 text-foreground-400">
          <i aria-hidden="true" className="ri-sparkling-line text-xl leading-none" />
        </span>
        <p className="mt-4 font-heading text-base text-foreground-800">
          {video.status === "transcribing" ? "正在转写，摘要排队中" : "这一讲还没有 AI 摘要"}
        </p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-foreground-500">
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

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-foreground-950/10 bg-background-100/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary-600 text-background-50">
              <i aria-hidden="true" className="ri-sparkling-line text-xs leading-none" />
            </span>
            <p className="font-label text-[12px] uppercase tracking-[0.18em] text-foreground-500">
              AI 概述
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-[12px] ${
              confirmed
                ? "border-primary-300 bg-primary-50 text-primary-700"
                : "border-accent-300 bg-accent-50 text-accent-900"
            }`}
          >
            <i
              aria-hidden="true"
              className={`${confirmed ? "ri-checkbox-circle-line" : "ri-error-warning-line"} text-xs leading-none`}
            />
            {confirmed ? "摘要已确认" : "待人工确认"}
          </span>
        </div>
        <p className="mt-3 text-[0.86rem] leading-[1.9] text-foreground-800">{catalog.overview}</p>
        <div className="mt-3.5 flex gap-2.5 rounded-md border-l-[3px] border-accent-400 bg-background-50 px-3 py-2.5">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-accent-700">
            <i aria-hidden="true" className="ri-double-quotes-l text-xs leading-none" />
          </span>
          <p className="text-[0.82rem] leading-relaxed text-foreground-900">{catalog.thesis}</p>
        </div>
        {!confirmed ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onConfirm}
              className={`${primaryButton} px-3 py-1.5 text-xs`}
            >
              <i aria-hidden="true" className="ri-check-line text-sm leading-none" />
              确认摘要
            </button>
            <span className="text-[12px] text-foreground-500">
              确认后该讲次可被检索、聚合与脚本生成直接调用
            </span>
          </div>
        ) : null}
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-sm text-foreground-950">论证脉络</h3>
          <p className="font-label text-[11px] text-foreground-400">
            {catalog.outline.length} 个分论点 · 点击时间码定位
          </p>
        </div>
        <ol className="mt-3 space-y-0">
          {catalog.outline.map((item, index) => (
            <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
              {index < catalog.outline.length - 1 ? (
                <span
                  className="absolute left-[11px] top-6 h-[calc(100%-14px)] w-px bg-background-300"
                  aria-hidden="true"
                />
              ) : null}
              <span className="relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border border-primary-200 bg-primary-50 font-label text-[11px] text-primary-700">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <p className="text-[0.82rem] font-medium text-foreground-900">{item.title}</p>
                  <button
                    type="button"
                    onClick={() => onSeek(timeToSeconds(item.time))}
                    className="cursor-pointer whitespace-nowrap rounded border border-foreground-950/15 bg-background-50 px-1.5 py-0.5 font-label text-[11px] text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-50"
                  >
                    {item.time}
                  </button>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-foreground-500">
                  {item.summary}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-sm text-foreground-950">关键论点卡片</h3>
          <p className="font-label text-[11px] text-foreground-400">可单独引用为展签或短视频文案</p>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {catalog.keyPoints.map((point) => (
            <article
              key={point.id}
              className="flex flex-col rounded-lg border border-foreground-950/10 bg-background-50 p-3"
            >
              <p className="text-[12.5px] leading-relaxed text-foreground-900">「{point.quote}」</p>
              <p className="mt-2 flex-1 text-[12px] leading-relaxed text-foreground-500">
                {point.note}
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-foreground-950/10 pt-2">
                <span className="font-label text-[11px] text-foreground-400">{point.time}</span>
                <button
                  type="button"
                  onClick={() => onSeek(timeToSeconds(point.time))}
                  className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-foreground-950/15 px-1.5 py-0.5 text-[11px] text-foreground-600 transition-colors hover:border-primary-300 hover:text-primary-700"
                >
                  <i aria-hidden="true" className="ri-play-circle-line text-xs leading-none" />
                  定位
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-foreground-950/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 font-heading text-sm text-foreground-950">
            <i aria-hidden="true" className="ri-node-tree text-sm leading-none text-primary-600" />
            关联知识点建议
          </h3>
          <p className="font-label text-[11px] text-foreground-400">AI 推荐，人工决定是否挂载</p>
        </div>
        <ul className="mt-3 space-y-2.5">
          {catalog.suggestions.map((suggestion) => {
            const point = points.find((item) => item.id === suggestion.pointId);
            const attached = isAttached(suggestion);
            return (
              <li
                key={`${suggestion.pointId}-${suggestion.start}`}
                className="rounded-lg bg-background-100/70 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[0.82rem] font-medium text-foreground-900">
                      {point?.name ?? suggestion.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-foreground-500">
                      <span className="whitespace-nowrap rounded bg-background-50 px-1 py-0.5">
                        {topicOf(suggestion.pointId) || "未归入单元"}
                      </span>
                      <span className="text-foreground-300">·</span>
                      <span className="font-label">
                        {suggestion.start} – {suggestion.end}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 font-label text-[11px] text-foreground-500">
                      <span className="h-1 w-10 overflow-hidden rounded bg-background-300">
                        <span
                          className="block h-full rounded bg-primary-500"
                          style={{ width: `${suggestion.confidence}%` }}
                        />
                      </span>
                      {suggestion.confidence}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onAttach(suggestion)}
                      disabled={attached}
                      className={`${attached ? ghostButton : primaryButton} px-2.5 py-1 text-[12px]`}
                    >
                      {attached ? "已挂载" : "挂载片段"}
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-foreground-600">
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
