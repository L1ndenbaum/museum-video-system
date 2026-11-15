import { Link } from "react-router-dom";
import type {
  KnowledgeDomain,
  KnowledgePoint,
  KnowledgeTopic,
  PointStatus,
} from "@/entities/knowledge";
import type { Series, Video } from "@/features/catalog-workspace";
import { pointStatusMeta } from "@/entities/knowledge";
import { ghostButton, primaryButton } from "@/shared/ui/primitives";

type PointDetailProps = {
  point: KnowledgePoint;
  topic?: KnowledgeTopic;
  domain?: KnowledgeDomain;
  videos: Video[];
  seriesList: Series[];
  relatedPoints: KnowledgePoint[];
  onSelectPoint: (id: string) => void;
  onStatus: (status: PointStatus) => void;
  onUnlink: (videoId: string, start: string) => void;
  onOpenBind: () => void;
};

export default function PointDetail({
  point,
  topic,
  domain,
  videos,
  seriesList,
  relatedPoints,
  onSelectPoint,
  onStatus,
  onUnlink,
  onOpenBind,
}: PointDetailProps) {
  const status = pointStatusMeta[point.status];

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border border-border bg-background">
        <div className="relative h-32 bg-muted">
          {topic ? (
            <img
              src={topic.cover}
              alt={topic.name}
              title={`${topic.name} 知识单元图`}
              className="h-full w-full object-cover object-top"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-inverse/85 via-inverse/35 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
            <p className="font-label text-[9px] uppercase tracking-[0.2em] text-inverse-foreground/70">
              {domain?.name} / {topic?.name}
            </p>
            <h2 className="mt-1 font-heading text-base leading-snug text-inverse-foreground">
              {point.name}
            </h2>
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${status.className}`}
            >
              <span className={`h-1 w-1 rounded ${status.dot}`} />
              {status.label}
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {point.type}
            </span>
            <span className="font-label text-[11px] text-muted-foreground">{point.id}</span>
            <span className="ml-auto flex items-center gap-1 whitespace-nowrap font-label text-[11px] text-muted-foreground">
              <i aria-hidden="true" className="ri-sparkling-line text-[12px] leading-none" />
              AI 置信 {point.confidence}%
            </span>
          </div>

          <p className="mt-3 text-[0.8rem] leading-relaxed text-foreground">{point.definition}</p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {point.tags.length > 0 ? (
              point.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                >
                  #{tag}
                </span>
              ))
            ) : (
              <span className="rounded border border-dashed border-notice/40 bg-notice/10 px-1.5 py-0.5 text-[11px] text-notice">
                缺少标准标签，无法进入专题聚合
              </span>
            )}
          </div>

          <p className="mt-3 font-label text-[11px] text-muted-foreground">
            来源：{point.source} · 更新于 {point.updatedAt}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {point.status === "verified" ? (
              <button type="button" onClick={() => onStatus("reviewing")} className={ghostButton}>
                <i aria-hidden="true" className="ri-arrow-go-back-line text-sm leading-none" />
                退回校验
              </button>
            ) : (
              <button type="button" onClick={() => onStatus("verified")} className={primaryButton}>
                <i aria-hidden="true" className="ri-checkbox-circle-line text-sm leading-none" />
                校验入库
              </button>
            )}
            <button type="button" onClick={onOpenBind} className={ghostButton}>
              <i aria-hidden="true" className="ri-link text-sm leading-none" />
              绑定片段
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h3 className="font-heading text-sm text-foreground">多模态证据</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              同一知识点下的影像、时间轴与关键帧
            </p>
          </div>
          <span className="font-label text-[12px] text-muted-foreground">
            {point.refs.length} 段
          </span>
        </div>

        {point.refs.length === 0 ? (
          <div className="px-4 py-5">
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
              还没有绑定影像片段，这个知识点目前只有文字定义，不能直接输出给应用。
            </p>
            <button type="button" onClick={onOpenBind} className={`${ghostButton} mt-2 w-full`}>
              <i aria-hidden="true" className="ri-add-line text-sm leading-none" />
              绑定第一段影像
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {point.refs.map((ref) => {
              const video = videos.find((item) => item.id === ref.videoId);
              const seriesItem = video
                ? seriesList.find((item) => item.id === video.seriesId)
                : undefined;
              return (
                <li
                  key={`${ref.videoId}-${ref.start}`}
                  className="flex items-start gap-2.5 px-4 py-2.5"
                >
                  <span className="mt-0.5 h-9 w-14 shrink-0 overflow-hidden rounded bg-muted">
                    {video ? (
                      <img
                        src={video.cover}
                        alt={video.title}
                        title={`${video.title} 封面`}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    {video ? (
                      <Link
                        to={`/workbench/review?video=${video.id}`}
                        className="block cursor-pointer truncate text-[12px] text-foreground transition-colors hover:text-primary"
                      >
                        {video.title}
                      </Link>
                    ) : (
                      <p className="truncate text-[12px] text-muted-foreground">影像已删除</p>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-label text-[11px] text-muted-foreground">
                      <span>
                        {ref.start} – {ref.end}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <span>{ref.kind}</span>
                      {seriesItem ? (
                        <>
                          <span className="text-muted-foreground">·</span>
                          <span className="truncate">{seriesItem.name}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnlink(ref.videoId, ref.start)}
                    aria-label="解绑片段"
                    title="解绑"
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-muted-foreground"
                  >
                    <i aria-hidden="true" className="ri-link-unlink text-xs leading-none" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-background px-4 py-3.5">
        <h3 className="font-heading text-sm text-foreground">关联知识点</h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          由共同标签与讲解顺序推算，可人工调整
        </p>
        {relatedPoints.length === 0 ? (
          <p className="mt-2.5 text-[12px] text-muted-foreground">
            暂无关联，校验更多片段后会自动生成。
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5">
            {relatedPoints.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectPoint(item.id)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:border-primary/35 hover:bg-muted"
                >
                  <i
                    aria-hidden="true"
                    className="ri-node-tree text-xs leading-none text-primary"
                  />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-foreground">
                    {item.name}
                  </span>
                  <i
                    aria-hidden="true"
                    className="ri-arrow-right-s-line text-xs leading-none text-muted-foreground"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
