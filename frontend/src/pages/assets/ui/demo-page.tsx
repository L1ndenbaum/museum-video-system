import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AssetTier, Video, VideoStatus } from "@/features/catalog-workspace";
import { useWorkspace } from "@/features/catalog-workspace";
import {
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  dangerButton,
  ghostButton,
  iconButton,
  inputClass,
  primaryButton,
  selectClass,
} from "@/shared/ui/primitives";
import { StatusPill, TierPill } from "@/entities/video";
import { formatDuration } from "@/shared/lib/format";
import { statusMeta, tierMeta } from "@/entities/video";
import VideoFormModal from "./VideoFormModal";

const statusOptions: { value: VideoStatus | "all"; label: string }[] = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: "待审校" },
  { value: "reviewing", label: "审校中" },
  { value: "published", label: "已发布" },
  { value: "transcribing", label: "转写中" },
];

const tierOptions: { value: AssetTier | "all"; label: string }[] = [
  { value: "all", label: "全部权限等级" },
  { value: "research", label: "馆藏研究级" },
  { value: "public", label: "对外传播级" },
  { value: "commercial", label: "商业授权级" },
];

export default function Assets() {
  const { videos, slices, series, topics, addVideo, updateVideo, deleteVideo, notify } =
    useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const setQuery = (value: string) => setSearchParams(value ? { q: value } : {}, { replace: true });
  const [status, setStatus] = useState<VideoStatus | "all">("all");
  const [tier, setTier] = useState<AssetTier | "all">("all");
  const [seriesId, setSeriesId] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Video | null>(null);
  const [deleting, setDeleting] = useState<Video | null>(null);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return videos
      .filter((video) => (status === "all" ? true : video.status === status))
      .filter((video) => (tier === "all" ? true : video.tier === tier))
      .filter((video) => (seriesId === "all" ? true : video.seriesId === seriesId))
      .filter((video) => {
        if (!keyword) return true;
        const seriesItem = series.find((item) => item.id === video.seriesId);
        return [
          video.title,
          video.id,
          video.lecturer,
          video.owner,
          seriesItem?.name ?? "",
          ...video.tags,
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword);
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [videos, series, query, status, tier, seriesId]);

  const sliceCountOf = (videoId: string) =>
    slices.filter((slice) => slice.videoId === videoId).length;
  const avgScore = videos.length
    ? Math.round(videos.reduce((sum, item) => sum + item.catalogScore, 0) / videos.length)
    : 0;

  const handleSubmit = (values: Parameters<typeof addVideo>[0], editingId?: string) => {
    if (editingId) {
      updateVideo(editingId, {
        title: values.title,
        duration: values.duration,
        tier: values.tier,
        seriesId: values.seriesId,
        episode: values.episode,
        lecturer: values.lecturer,
        owner: values.owner,
        tags: values.tags,
      });
      return;
    }
    addVideo(values);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Asset Library"
        title="媒资库"
        description="以「系列 — 集 — 片段」组织讲座素材。入库后自动转写与语义拆条，编目完整度达到阈值才允许发布到知识体系。"
        actions={
          <>
            <button
              type="button"
              onClick={() => notify("演示环境暂不支持真实文件上传，可用「新增素材」登记", "info")}
              className={ghostButton}
            >
              <i aria-hidden="true" className="ri-upload-cloud-2-line text-base leading-none" />
              上传讲座
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              className={primaryButton}
            >
              <i aria-hidden="true" className="ri-add-line text-base leading-none" />
              新增素材
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "讲座素材",
            value: `${videos.length} 条`,
            hint: `${series.length} 个系列`,
            icon: "ri-film-line",
          },
          {
            label: "平均编目完整度",
            value: `${avgScore}%`,
            hint: "低于 60% 无法发布",
            icon: "ri-bar-chart-box-line",
          },
          {
            label: "已关联知识单元",
            value: `${videos.filter((item) => item.topics.length > 0).length} 条`,
            hint: `共 ${topics.length} 个知识单元`,
            icon: "ri-node-tree",
          },
          {
            label: "待审校",
            value: `${videos.filter((item) => item.status === "pending").length} 条`,
            hint: "转写完成后进入队列",
            icon: "ri-error-warning-line",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-3 rounded-xl border border-foreground-950/15 bg-background-50 px-4 py-3"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background-100 text-foreground-600">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] text-foreground-500">{item.label}</p>
              <p className="mt-0.5 font-label text-sm text-foreground-950">
                {item.value}
                <span className="ml-1.5 text-[11px] font-normal text-foreground-400">
                  {item.hint}
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <Panel
        title="素材列表"
        subtitle={`当前筛选出 ${filtered.length} 条`}
        bodyClassName="p-0 md:p-0"
      >
        <div className="flex flex-col gap-2.5 border-b border-foreground-950/10 px-4 py-3 md:px-5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <i
                aria-hidden="true"
                className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none text-foreground-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索标题、系列、主讲人或标签"
                aria-label="搜索素材"
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as VideoStatus | "all")}
                aria-label="按状态筛选"
                className={`${selectClass} w-[124px]`}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                value={seriesId}
                onChange={(event) => setSeriesId(event.target.value)}
                aria-label="按系列筛选"
                className={`${selectClass} w-[150px]`}
              >
                <option value="all">全部系列</option>
                {series.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <select
                value={tier}
                onChange={(event) => setTier(event.target.value as AssetTier | "all")}
                aria-label="按权限等级筛选"
                className={`${selectClass} w-[150px]`}
              >
                {tierOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-4 py-6 md:px-5">
            <EmptyState
              icon="ri-inbox-line"
              title="没有匹配的素材"
              description="换个关键词，或清空筛选条件重新查看全部讲座。"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setStatus("all");
                    setTier("all");
                    setSeriesId("all");
                  }}
                  className={ghostButton}
                >
                  清空筛选
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left">
              <thead>
                <tr className="border-b border-foreground-950/10 text-[12px] text-foreground-500">
                  <th className="px-4 py-2.5 font-normal md:px-5">素材</th>
                  <th className="px-3 py-2.5 font-normal">所属系列</th>
                  <th className="px-3 py-2.5 font-normal">知识点</th>
                  <th className="px-3 py-2.5 font-normal">状态</th>
                  <th className="px-3 py-2.5 font-normal">权限</th>
                  <th className="px-3 py-2.5 font-normal">切片</th>
                  <th className="px-3 py-2.5 font-normal">更新</th>
                  <th className="px-4 py-2.5 text-right font-normal md:px-5">操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((video) => {
                  const seriesItem = series.find((item) => item.id === video.seriesId);
                  return (
                    <tr
                      key={video.id}
                      className="group border-b border-foreground-950/10 transition-colors last:border-0 hover:bg-background-100/60"
                    >
                      <td aria-label={video.title} className="px-4 py-3 md:px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md bg-background-200">
                            <img
                              src={video.cover}
                              alt={video.title}
                              title={`${video.title} 视频封面`}
                              className="h-full w-full object-cover object-top"
                            />
                          </div>
                          <div className="min-w-0">
                            <Link
                              to={`/workbench/review?video=${video.id}`}
                              className="block max-w-[280px] cursor-pointer truncate text-sm text-foreground-900 transition-colors hover:text-primary-700"
                            >
                              {video.title}
                            </Link>
                            <p className="mt-1 flex items-center gap-2 font-label text-[11px] text-foreground-400">
                              <span>{video.id}</span>
                              <span>·</span>
                              <span>{formatDuration(video.duration)}</span>
                              <span>·</span>
                              <span className="max-w-[110px] truncate">{video.lecturer}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="max-w-[150px] truncate text-xs text-foreground-700">
                          {seriesItem?.name ?? "未归入系列"}
                        </p>
                        <p className="mt-0.5 font-label text-[11px] text-foreground-400">
                          第 {video.episode} 讲 · {seriesItem?.dept ?? "—"}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="whitespace-nowrap font-label text-[12px] text-foreground-700">
                          {video.topics.length} 个单元
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="h-1 w-16 overflow-hidden rounded bg-background-200">
                            <span
                              className={`block h-full rounded ${video.catalogScore >= 80 ? "bg-primary-500" : video.catalogScore >= 60 ? "bg-accent-500" : "bg-secondary-500"}`}
                              style={{ width: `${video.catalogScore}%` }}
                            />
                          </span>
                          <span className="font-label text-[11px] text-foreground-500">
                            {video.catalogScore}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <StatusPill status={video.status} />
                      </td>
                      <td className="px-3 py-3">
                        <TierPill tier={video.tier} />
                      </td>
                      <td className="px-3 py-3 font-label text-xs text-foreground-700">
                        {sliceCountOf(video.id)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-label text-[12px] text-foreground-500">
                        {video.updatedAt}
                      </td>
                      <td aria-label={video.title} className="px-4 py-3 md:px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/workbench/review?video=${video.id}`}
                            aria-label={`编目 ${video.title}`}
                            title="去编目"
                            className={iconButton}
                          >
                            <i
                              aria-hidden="true"
                              className="ri-file-text-line text-sm leading-none"
                            />
                          </Link>
                          <Link
                            to="/workbench/knowledge"
                            aria-label="查看知识体系"
                            title="知识体系"
                            className={iconButton}
                          >
                            <i aria-hidden="true" className="ri-node-tree text-sm leading-none" />
                          </Link>
                          <button
                            type="button"
                            aria-label={`编辑 ${video.title}`}
                            title="编辑"
                            onClick={() => {
                              setEditing(video);
                              setFormOpen(true);
                            }}
                            className={iconButton}
                          >
                            <i aria-hidden="true" className="ri-edit-2-line text-sm leading-none" />
                          </button>
                          <button
                            type="button"
                            aria-label={`删除 ${video.title}`}
                            title="删除"
                            onClick={() => setDeleting(video)}
                            className={`${iconButton} hover:border-secondary-300 hover:text-secondary-700`}
                          >
                            <i
                              aria-hidden="true"
                              className="ri-delete-bin-6-line text-sm leading-none"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <VideoFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmit}
      />

      <Modal
        open={Boolean(deleting)}
        title="确认删除这条素材？"
        description="删除后该讲座的逐字稿、知识切片与知识点证据会一并移除，此操作不可撤销。"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <button type="button" onClick={() => setDeleting(null)} className={ghostButton}>
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                if (deleting) deleteVideo(deleting.id);
                setDeleting(null);
              }}
              className={dangerButton}
            >
              确认删除
            </button>
          </>
        }
      >
        {deleting ? (
          <div className="rounded-lg border border-foreground-950/15 bg-background-100 px-3.5 py-3">
            <p className="text-sm text-foreground-900">{deleting.title}</p>
            <p className="mt-1 font-label text-[12px] text-foreground-500">
              {deleting.id} · {tierMeta[deleting.tier].label} · {statusMeta[deleting.status].label}
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
