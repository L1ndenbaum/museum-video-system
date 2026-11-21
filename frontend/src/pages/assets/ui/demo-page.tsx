import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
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
import { cn } from "@/shared/lib/cn";
import { formatDuration } from "@/shared/lib/format";
import { statusMeta, tierMeta } from "@/entities/video";
import VideoFormModal from "./VideoFormModal";

// 按编目流程排序，状态页签即是工作队列的先后顺序。
const statusOrder: VideoStatus[] = ["transcribing", "pending", "reviewing", "published"];

const tierOptions: { value: AssetTier | "all"; label: string }[] = [
  { value: "all", label: "全部权限等级" },
  { value: "research", label: "馆藏研究级" },
  { value: "public", label: "对外传播级" },
  { value: "commercial", label: "商业授权级" },
];

const publishThreshold = 60;

function CatalogProgress({ video, sliceCount }: { video: Video; sliceCount: number }) {
  const tone =
    video.catalogScore >= 80
      ? "bg-primary"
      : video.catalogScore >= publishThreshold
        ? "bg-notice"
        : "bg-muted-foreground";
  return (
    <div className="min-w-[7.5rem]">
      <div className="flex items-center gap-2">
        <span className="h-1 w-16 overflow-hidden rounded bg-muted" aria-hidden="true">
          <span
            className={`block h-full rounded ${tone}`}
            style={{ width: `${video.catalogScore}%` }}
          />
        </span>
        <span className="font-label text-[12px] text-foreground">{video.catalogScore}%</span>
      </div>
      <p className="mt-1 whitespace-nowrap font-label text-[11px] text-muted-foreground">
        {video.topics.length} 个单元 · {sliceCount} 条切片
      </p>
    </div>
  );
}

function RowActions({
  video,
  onEdit,
  onDelete,
}: {
  video: Video;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {/* 编目是素材最常用的去向，用文字按钮突出；编辑与删除保持图标以节省列宽。 */}
      <Link
        to={`/workbench/review?video=${video.id}`}
        aria-label={`编目 ${video.title}`}
        className={`${ghostButton} h-8 px-2 py-0 text-xs hover:border-primary/40 hover:bg-primary/5 hover:text-primary`}
      >
        <i aria-hidden="true" className="ri-quill-pen-line text-sm leading-none" />
        编目
      </Link>
      <button
        type="button"
        aria-label={`编辑 ${video.title}`}
        title="编辑编目信息"
        onClick={onEdit}
        className={iconButton}
      >
        <i aria-hidden="true" className="ri-edit-2-line text-sm leading-none" />
      </button>
      <button
        type="button"
        aria-label={`删除 ${video.title}`}
        title="删除"
        onClick={onDelete}
        className={`${iconButton} hover:border-primary/45 hover:bg-primary/5 hover:text-primary`}
      >
        <i aria-hidden="true" className="ri-delete-bin-6-line text-sm leading-none" />
      </button>
    </div>
  );
}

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

  // 状态页签的计数基于除状态外的其余筛选条件，切换页签时数字与结果一致。
  const scoped = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return videos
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
  }, [videos, series, query, tier, seriesId]);

  const filtered = useMemo(
    () => scoped.filter((video) => (status === "all" ? true : video.status === status)),
    [scoped, status],
  );
  const statusCount = (value: VideoStatus) =>
    scoped.filter((video) => video.status === value).length;
  const filterActive = Boolean(query) || status !== "all" || tier !== "all" || seriesId !== "all";
  const resetFilters = () => {
    setQuery("");
    setStatus("all");
    setTier("all");
    setSeriesId("all");
  };

  const sliceCountOf = (videoId: string) =>
    slices.filter((slice) => slice.videoId === videoId).length;
  const avgScore = videos.length
    ? Math.round(videos.reduce((sum, item) => sum + item.catalogScore, 0) / videos.length)
    : 0;
  const seriesOf = (video: Video) => series.find((item) => item.id === video.seriesId);
  const openEdit = (video: Video) => {
    setEditing(video);
    setFormOpen(true);
  };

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

  const stats = [
    {
      label: "讲座素材",
      value: String(videos.length),
      unit: "条",
      hint: `分属 ${series.length} 个系列`,
      icon: "ri-film-line",
    },
    {
      label: "平均编目完整度",
      value: String(avgScore),
      unit: "%",
      hint: `低于 ${publishThreshold}% 不可发布`,
      icon: "ri-bar-chart-box-line",
    },
    {
      label: "已关联知识单元",
      value: String(videos.filter((item) => item.topics.length > 0).length),
      unit: "条",
      hint: `共 ${topics.length} 个知识单元`,
      icon: "ri-node-tree",
    },
    {
      label: "待审校",
      value: String(videos.filter((item) => item.status === "pending").length),
      unit: "条",
      hint: "转写完成后进入队列",
      icon: "ri-error-warning-line",
    },
  ];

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

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((item) => (
          <div
            key={item.label}
            className="flex items-start justify-between gap-3 rounded border border-border bg-background px-4 py-3.5"
          >
            <div className="min-w-0">
              <dt className="text-[12px] text-muted-foreground">{item.label}</dt>
              <dd className="mt-1 flex items-baseline gap-1 font-heading text-xl text-foreground">
                {item.value}
                <span className="font-body text-xs text-muted-foreground">{item.unit}</span>
              </dd>
              <dd className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{item.hint}</dd>
            </div>
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground sm:flex">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
          </div>
        ))}
      </dl>

      <Panel
        title="素材列表"
        subtitle={
          filterActive
            ? `筛选出 ${filtered.length} 条，共 ${videos.length} 条`
            : `共 ${videos.length} 条，按最近更新排序`
        }
        action={
          filterActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
            >
              <i aria-hidden="true" className="ri-refresh-line text-sm leading-none" />
              重置筛选
            </button>
          ) : null
        }
        bodyClassName="p-0 md:p-0"
      >
        <div className="space-y-3 border-b border-border px-4 py-3 md:px-5">
          <fieldset className="flex flex-wrap gap-1">
            <legend className="sr-only">按状态筛选</legend>
            {(["all", ...statusOrder] as const).map((value) => {
              const active = status === value;
              const count = value === "all" ? scoped.length : statusCount(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatus(value)}
                  className={cn(
                    "flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-[13px] transition-colors",
                    active
                      ? "bg-inverse text-inverse-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {value === "all" ? "全部" : statusMeta[value].label}
                  <span
                    className={cn(
                      "font-label text-[11px]",
                      active ? "text-inverse-foreground/70" : "text-muted-foreground",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </fieldset>
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <i
                aria-hidden="true"
                className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none text-muted-foreground"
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
            {/* selectClass 自带 w-full，需经 cn 合并才能让固定宽度生效。 */}
            <div className="grid grid-cols-2 gap-2 md:flex">
              <div className="relative md:w-44">
                <select
                  value={seriesId}
                  onChange={(event) => setSeriesId(event.target.value)}
                  aria-label="按系列筛选"
                  className={cn(selectClass, "appearance-none pr-9")}
                >
                  <option value="all">全部系列</option>
                  {series.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              <div className="relative md:w-36">
                <select
                  value={tier}
                  onChange={(event) => setTier(event.target.value as AssetTier | "all")}
                  aria-label="按权限等级筛选"
                  className={cn(selectClass, "appearance-none pr-9")}
                >
                  {tierOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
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
                <button type="button" onClick={resetFilters} className={ghostButton}>
                  清空筛选
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* 窄屏改用卡片，避免整张表横向滚动后把操作列藏到视口外。 */}
            <ul className="divide-y divide-border lg:hidden">
              {filtered.map((video) => {
                const seriesItem = seriesOf(video);
                return (
                  <li key={video.id} className="space-y-3 px-4 py-3.5 md:px-5">
                    <div className="flex gap-3">
                      <div className="h-14 w-24 shrink-0 overflow-hidden rounded bg-muted">
                        <img
                          src={video.cover}
                          alt=""
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/workbench/review?video=${video.id}`}
                          className="line-clamp-2 text-sm leading-snug text-foreground transition-colors hover:text-primary"
                        >
                          {video.title}
                        </Link>
                        <p className="mt-1 flex items-center gap-1.5 font-label text-[11px] text-muted-foreground">
                          <span className="min-w-0 truncate">
                            {seriesItem?.name ?? "未归入系列"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">第 {video.episode} 讲</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{formatDuration(video.duration)}</span>
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <StatusPill status={video.status} />
                          <TierPill tier={video.tier} />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <CatalogProgress video={video} sliceCount={sliceCountOf(video.id)} />
                      <RowActions
                        video={video}
                        onEdit={() => openEdit(video)}
                        onDelete={() => setDeleting(video)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12px] text-muted-foreground">
                    <th className="px-4 py-2.5 font-normal">素材</th>
                    <th className="hidden px-2.5 py-2.5 font-normal xl:table-cell">所属系列</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 font-normal">编目进度</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 font-normal">状态</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 font-normal">权限</th>
                    <th className="hidden whitespace-nowrap px-2.5 py-2.5 font-normal xl:table-cell">
                      更新时间
                    </th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right font-normal">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((video) => {
                    const seriesItem = seriesOf(video);
                    return (
                      <tr
                        key={video.id}
                        className="border-b border-border transition-colors last:border-0 hover:bg-muted/60"
                      >
                        <td aria-label={video.title} className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-16 shrink-0 overflow-hidden rounded border border-border/60 bg-muted">
                              <img
                                src={video.cover}
                                alt=""
                                className="h-full w-full object-cover object-top"
                              />
                            </div>
                            <div className="min-w-0">
                              <Link
                                to={`/workbench/review?video=${video.id}`}
                                title={video.title}
                                className="block max-w-[14.5rem] truncate text-sm text-foreground transition-colors hover:text-primary 2xl:max-w-[22rem]"
                              >
                                {video.title}
                              </Link>
                              <p className="mt-1 flex items-center gap-1.5 whitespace-nowrap font-label text-[11px] text-muted-foreground">
                                <span>{video.id}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDuration(video.duration)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="max-w-[6rem] truncate">{video.lecturer}</span>
                                {/* 系列列在 xl 以下隐藏，改在副标题里补出系列名。 */}
                                <span aria-hidden="true" className="xl:hidden">
                                  ·
                                </span>
                                <span className="max-w-[7.5rem] truncate xl:hidden">
                                  {seriesItem?.name ?? "未归入系列"}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden px-2.5 py-3 xl:table-cell">
                          <p className="max-w-[8.5rem] truncate text-xs text-foreground">
                            {seriesItem?.name ?? "未归入系列"}
                          </p>
                          <p className="mt-0.5 whitespace-nowrap font-label text-[11px] text-muted-foreground">
                            第 {video.episode} 讲 · {seriesItem?.dept ?? "—"}
                          </p>
                        </td>
                        <td className="px-2.5 py-3">
                          <CatalogProgress video={video} sliceCount={sliceCountOf(video.id)} />
                        </td>
                        <td className="px-2.5 py-3">
                          <StatusPill status={video.status} />
                        </td>
                        <td className="px-2.5 py-3">
                          <TierPill tier={video.tier} />
                        </td>
                        <td className="hidden whitespace-nowrap px-2.5 py-3 font-label text-[11.5px] text-muted-foreground xl:table-cell">
                          {video.updatedAt}
                        </td>
                        <td className="px-4 py-3">
                          <RowActions
                            video={video}
                            onEdit={() => openEdit(video)}
                            onDelete={() => setDeleting(video)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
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
          <div className="rounded border border-border bg-muted px-3.5 py-3">
            <p className="text-sm text-foreground">{deleting.title}</p>
            <p className="mt-1 font-label text-[12px] text-muted-foreground">
              {deleting.id} · {tierMeta[deleting.tier].label} · {statusMeta[deleting.status].label}
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
