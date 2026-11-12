import type { KnowledgeDomain, KnowledgePoint, KnowledgeTopic } from "@/entities/knowledge";
import type { Video } from "@/features/catalog-workspace";
import { Panel, ghostButton, primaryButton } from "@/shared/ui/primitives";
import { domainTone } from "@/entities/knowledge";

type DatasetPanelProps = {
  points: KnowledgePoint[];
  topics: KnowledgeTopic[];
  domains: KnowledgeDomain[];
  videos: Video[];
  onExport: (label: string) => void;
};

export default function DatasetPanel({
  points,
  topics,
  domains,
  videos,
  onExport,
}: DatasetPanelProps) {
  const total = points.length;
  const verified = points.filter((point) => point.status === "verified").length;
  const reviewing = points.filter((point) => point.status === "reviewing").length;
  const draft = points.filter((point) => point.status === "draft").length;
  const refsTotal = points.reduce((sum, point) => sum + point.refs.length, 0);
  const readiness = total ? Math.round((verified / total) * 100) : 0;
  const coveredVideos = videos.filter((video) => video.topics.length > 0).length;
  const coverage = videos.length ? Math.round((coveredVideos / videos.length) * 100) : 0;

  const noRefPoints = points.filter((point) => point.refs.length === 0);
  const noTagPoints = points.filter((point) => point.tags.length === 0);
  const draftPoints = points.filter((point) => point.status === "draft");

  return (
    <Panel
      title="数据集产出"
      subtitle="只有校验入库、且挂载了影像与标签的知识点，才会进入对外输出的数据集"
      action={
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-2.5 py-1 text-[11px] text-primary-700">
          <span className="h-1.5 w-1.5 rounded bg-primary-500" />
          就绪度 {readiness}%
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="flex items-end gap-4">
            <div>
              <p className="font-heading text-3xl text-foreground-950">{readiness}%</p>
              <p className="mt-1 text-[12px] text-foreground-500">知识点校验完成度</p>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-2">
              {[
                { label: "已入库", value: verified, tone: "text-primary-700" },
                { label: "待校验", value: reviewing, tone: "text-accent-800" },
                { label: "草稿", value: draft, tone: "text-foreground-600" },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-background-100 px-2.5 py-2">
                  <p className="text-[11px] text-foreground-500">{item.label}</p>
                  <p className={`mt-1 font-label text-sm ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded bg-background-200">
            <div className="h-full rounded bg-primary-500" style={{ width: `${readiness}%` }} />
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-foreground-950/10 px-3 py-2">
              <dt className="text-[11px] text-foreground-500">影像证据片段</dt>
              <dd className="mt-1 font-label text-sm text-foreground-900">{refsTotal} 段</dd>
            </div>
            <div className="rounded-lg border border-foreground-950/10 px-3 py-2">
              <dt className="text-[11px] text-foreground-500">已编目讲座覆盖</dt>
              <dd className="mt-1 font-label text-sm text-foreground-900">
                {coverage}%{" "}
                <span className="text-[11px] text-foreground-400">
                  （{coveredVideos}/{videos.length}）
                </span>
              </dd>
            </div>
          </dl>

          <ul className="mt-3 space-y-2">
            {domains.map((domain) => {
              const domainPoints = points.filter((point) =>
                topics.some((topic) => topic.id === point.topicId && topic.domainId === domain.id),
              );
              const domainVerified = domainPoints.filter(
                (point) => point.status === "verified",
              ).length;
              const percent = domainPoints.length
                ? Math.round((domainVerified / domainPoints.length) * 100)
                : 0;
              return (
                <li key={domain.id} className="flex items-center gap-2.5">
                  <span className="w-[72px] shrink-0 truncate text-[12px] text-foreground-700">
                    {domain.name}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded bg-background-200">
                    <span
                      className={`block h-full rounded ${domainTone[domain.tone].bar}`}
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="w-9 shrink-0 text-right font-label text-[11px] text-foreground-500">
                    {percent}%
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-lg border border-foreground-950/10 bg-background-100/50 px-3.5 py-3">
          <p className="text-xs font-medium text-foreground-800">缺口清单</p>
          <ul className="mt-2 space-y-1.5">
            <li className="flex items-start gap-1.5 text-[12px] leading-relaxed text-foreground-600">
              <i
                aria-hidden="true"
                className="ri-error-warning-line mt-0.5 text-xs leading-none text-accent-600"
              />
              <span>{noRefPoints.length} 个知识点只有文字，没有影像证据</span>
            </li>
            <li className="flex items-start gap-1.5 text-[12px] leading-relaxed text-foreground-600">
              <i
                aria-hidden="true"
                className="ri-price-tag-3-line mt-0.5 text-xs leading-none text-accent-600"
              />
              <span>{noTagPoints.length} 个知识点缺少标准标签，无法进入专题聚合</span>
            </li>
            <li className="flex items-start gap-1.5 text-[12px] leading-relaxed text-foreground-600">
              <i
                aria-hidden="true"
                className="ri-draft-line mt-0.5 text-xs leading-none text-foreground-400"
              />
              <span>
                {draftPoints.length > 0
                  ? `待补全：${draftPoints
                      .slice(0, 2)
                      .map((point) => point.name)
                      .join("、")}${draftPoints.length > 2 ? " 等" : ""}`
                  : "没有草稿状态的知识点"}
              </span>
            </li>
          </ul>

          <div className="mt-3 border-t border-foreground-950/15 pt-2.5">
            <p className="text-[11px] leading-relaxed text-foreground-500">
              导出的数据集可直接用于微调多模态模型，或供给导览、微展览等应用调用。
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onExport("知识点 JSONL")}
                className={`${primaryButton} px-2.5 py-1.5 text-[12px]`}
              >
                <i aria-hidden="true" className="ri-download-2-line text-xs leading-none" />
                知识点 JSONL
              </button>
              <button
                type="button"
                onClick={() => onExport("时间轴对齐集")}
                className={`${ghostButton} px-2.5 py-1.5 text-[12px]`}
              >
                <i aria-hidden="true" className="ri-time-line text-xs leading-none" />
                时间轴对齐
              </button>
              <button
                type="button"
                onClick={() => onExport("标准标签集")}
                className={`${ghostButton} px-2.5 py-1.5 text-[12px]`}
              >
                <i aria-hidden="true" className="ri-file-list-3-line text-xs leading-none" />
                标签集 CSV
              </button>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
