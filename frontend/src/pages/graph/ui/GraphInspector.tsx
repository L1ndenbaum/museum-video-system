import { Link } from "react-router-dom";
import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Series, Video } from "@/features/catalog-workspace";
import { pointStatusMeta } from "@/entities/knowledge";
import { ghostButton, primaryButton } from "@/shared/ui/primitives";

type GraphInspectorProps = {
  point: KnowledgePoint;
  topic?: KnowledgeTopic;
  domain?: KnowledgeDomain;
  videos: Video[];
  seriesList: Series[];
  relatedPoints: KnowledgePoint[];
  onSelectPoint: (id: string) => void;
  onStatus: (status: KnowledgePoint["status"]) => void;
  onClose: () => void;
};

export default function GraphInspector({
  point,
  topic,
  domain,
  videos,
  seriesList,
  relatedPoints,
  onSelectPoint,
  onStatus,
  onClose,
}: GraphInspectorProps) {
  const status = pointStatusMeta[point.status];
  const refs = point.refs.slice(0, 4);

  return (
    <div className="flex max-h-full w-full flex-col overflow-hidden rounded-sm border border-foreground-950/25 bg-background-50 shadow-lg">
      <header className="flex items-start justify-between gap-2 border-b border-foreground-950/12 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="font-label text-[10px] uppercase tracking-[0.18em] text-foreground-400">
            {domain?.name ?? "知识域"} / {topic?.name ?? "知识单元"}
          </p>
          <h2 className="mt-1 font-heading text-[0.95rem] leading-snug text-foreground-950">
            {point.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭详情"
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-foreground-400 transition-colors hover:bg-background-100 hover:text-foreground-900"
        >
          <i aria-hidden="true" className="ri-close-line text-sm leading-none" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10.5px] ${status.className}`}
          >
            <span className={`h-1 w-1 rounded-full ${status.dot}`} />
            {status.label}
          </span>
          <span className="rounded-sm bg-background-100 px-1.5 py-0.5 text-[10.5px] text-foreground-600">
            {point.type}
          </span>
          <span className="font-label text-[10.5px] text-foreground-400">{point.id}</span>
        </div>

        <p className="mt-2.5 text-[12px] leading-relaxed text-foreground-700">{point.definition}</p>

        {point.tags.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {point.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-sm bg-background-100 px-1.5 py-0.5 text-[10.5px] text-foreground-600"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2.5 rounded-sm border border-dashed border-accent-300 bg-accent-50 px-1.5 py-1 text-[10.5px] text-accent-900">
            缺少标准标签，无法进入专题聚合
          </p>
        )}

        <div className="mt-3.5 border-t border-foreground-950/10 pt-2.5">
          <div className="flex items-baseline justify-between">
            <h3 className="font-heading text-[12px] text-foreground-950">影像证据</h3>
            <span className="font-label text-[10.5px] text-foreground-400">
              {point.refs.length} 段
            </span>
          </div>
          {refs.length === 0 ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-foreground-400">
              暂无影像，该知识点目前只有文字定义。
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {refs.map((ref) => {
                const video = videos.find((item) => item.id === ref.videoId);
                const episodeOfSeries = video
                  ? seriesList.find((item) => item.id === video.seriesId)
                  : undefined;
                return (
                  <li key={`${ref.videoId}-${ref.start}`}>
                    <Link
                      to={`/workbench/review?video=${ref.videoId}`}
                      className="flex cursor-pointer items-center gap-1.5 rounded-sm px-1 py-1 transition-colors hover:bg-background-100"
                    >
                      <i
                        aria-hidden="true"
                        className="ri-play-circle-line text-xs leading-none text-primary-600"
                      />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-foreground-800">
                        {video?.title ?? "影像已删除"}
                      </span>
                      <span className="shrink-0 font-label text-[10px] text-foreground-400">
                        {ref.start}
                      </span>
                    </Link>
                    {episodeOfSeries ? (
                      <p className="pl-6 font-label text-[10px] text-foreground-400">
                        {episodeOfSeries.name} · 第 {video?.episode} 讲
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-3 border-t border-foreground-950/10 pt-2.5">
          <h3 className="font-heading text-[12px] text-foreground-950">关联知识点</h3>
          {relatedPoints.length === 0 ? (
            <p className="mt-1.5 text-[11px] text-foreground-400">
              暂无关联，校验更多片段后自动生成。
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {relatedPoints.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPoint(item.id)}
                    className="flex w-full cursor-pointer items-center gap-1.5 rounded-sm border border-foreground-950/10 px-1.5 py-1 text-left transition-colors hover:border-primary-300 hover:bg-background-100"
                  >
                    <i
                      aria-hidden="true"
                      className="ri-links-line text-[10px] leading-none text-primary-600"
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-foreground-800">
                      {item.name}
                    </span>
                    <i
                      aria-hidden="true"
                      className="ri-arrow-right-s-line text-[10px] leading-none text-foreground-300"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-3 font-label text-[10px] text-foreground-400">
          来源：{point.source} · 更新于 {point.updatedAt}
        </p>
      </div>

      <footer className="flex flex-wrap items-center gap-1.5 border-t border-foreground-950/12 px-3 py-2.5">
        {point.status === "verified" ? (
          <button
            type="button"
            onClick={() => onStatus("reviewing")}
            className={`${ghostButton} px-2.5 py-1.5 text-[11.5px]`}
          >
            <i aria-hidden="true" className="ri-arrow-go-back-line text-xs leading-none" />
            退回校验
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStatus("verified")}
            className={`${primaryButton} px-2.5 py-1.5 text-[11.5px]`}
          >
            <i aria-hidden="true" className="ri-checkbox-circle-line text-xs leading-none" />
            校验入库
          </button>
        )}
        <Link to="/workbench/knowledge" className={`${ghostButton} px-2.5 py-1.5 text-[11.5px]`}>
          知识体系
          <i aria-hidden="true" className="ri-arrow-right-up-line text-xs leading-none" />
        </Link>
      </footer>
    </div>
  );
}
