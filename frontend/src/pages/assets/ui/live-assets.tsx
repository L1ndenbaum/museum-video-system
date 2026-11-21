import { useMemo, useState, type DragEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Film,
  LoaderCircle,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import * as videoApi from "@/entities/video";
import type { LibraryVideo } from "@/shared/api/generated";
import { cn } from "@/shared/lib/cn";
import { errorMessage, sizeLabel } from "@/shared/lib/file";
import { Button } from "@/shared/ui/button";
import { EmptyState, Modal, PageHeader, Panel, inputClass } from "@/shared/ui/primitives";
import { useVideoLibrary } from "../model/use-video-library";

type AnalysisStatus = LibraryVideo["analysis_status"];

const statusOrder: AnalysisStatus[] = ["queued", "running", "ready", "failed"];

const statusMeta: Record<AnalysisStatus, { label: string; badgeClass: string; dotClass: string }> =
  {
    queued: {
      label: "等待分析",
      badgeClass: "border-border bg-muted text-muted-foreground",
      dotClass: "bg-muted-foreground",
    },
    running: {
      label: "分析中",
      badgeClass: "border-notice/40 bg-notice/10 text-notice",
      dotClass: "bg-notice",
    },
    ready: {
      label: "可检索",
      badgeClass: "border-primary/35 bg-primary/10 text-primary",
      dotClass: "bg-primary",
    },
    failed: {
      label: "分析失败",
      badgeClass: "border-primary/50 bg-primary/15 text-primary",
      dotClass: "bg-primary",
    },
  };

function AnalysisBadge({ status }: { status: AnalysisStatus }) {
  const meta = statusMeta[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs",
        meta.badgeClass,
      )}
    >
      {status === "running" ? (
        <LoaderCircle
          aria-hidden="true"
          className="size-3 animate-spin motion-reduce:animate-none"
        />
      ) : status === "failed" ? (
        <AlertCircle aria-hidden="true" className="size-3" />
      ) : (
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
      )}
      {meta.label}
    </span>
  );
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LiveAssets() {
  const model = useVideoLibrary();
  const {
    fileInput,
    file,
    setFile,
    progress,
    setProgress,
    checkpoint,
    phase,
    pause,
    discard,
    page,
    setPage,
    info,
    videos,
    upload,
  } = model;
  const [uploadOpen, setUploadOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<AnalysisStatus | "all">("all");
  const [dragging, setDragging] = useState(false);
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";

  const pageItems = useMemo(() => videos.data?.items ?? [], [videos.data?.items]);
  const keywordMatched = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return pageItems;
    return pageItems.filter((video) =>
      [video.filename, video.category ?? "", ...(video.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(keyword),
    );
  }, [pageItems, query]);

  const items = useMemo(
    () =>
      statusFilter === "all"
        ? keywordMatched
        : keywordMatched.filter((video) => video.analysis_status === statusFilter),
    [keywordMatched, statusFilter],
  );

  const countByStatus = (status: AnalysisStatus) =>
    keywordMatched.filter((video) => video.analysis_status === status).length;

  const filterActive = Boolean(query.trim()) || statusFilter !== "all";
  const resetFilters = () => {
    setParams({}, { replace: true });
    setStatusFilter("all");
  };

  const retry = useMutation({
    mutationFn: (id: string) => videoApi.requestRetryAnalysis({ body: { video_id: id } }),
    onSuccess: () => videos.refetch(),
  });

  const busy = upload.isPending || discard.isPending;
  const pendingConfirmation = checkpoint?.canConfirm;
  const totalPages = videos.data ? Math.max(1, Math.ceil(videos.data.total / 20)) : 1;

  const closeUpload = () => {
    if (!busy) {
      setDragging(false);
      setUploadOpen(false);
    }
  };

  const handleSelectFile = (next: File | null) => {
    setFile(next);
    setProgress(0);
    upload.reset();
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (busy || pendingConfirmation) return;
    const dropped = event.dataTransfer.files?.[0] ?? null;
    if (dropped) handleSelectFile(dropped);
  };

  const stats = [
    {
      label: "已入库素材",
      value: videos.data ? String(videos.data.total) : "—",
      unit: videos.data ? "条" : undefined,
      hint: "已完成上传与对象校验",
      icon: "ri-film-line",
    },
    {
      label: "内容分析",
      value: info.data ? (info.data.analysis_enabled ? "已启用" : "待配置") : "—",
      hint: info.data?.analysis_enabled ? "上传后自动提取和索引片段" : "配置百炼密钥后处理排队素材",
      icon: "ri-file-text-line",
    },
    {
      label: "单文件上限",
      value: info.data ? sizeLabel(info.data.upload_max_bytes) : "—",
      hint: "支持 MP4、MOV、MKV、WebM、AVI",
      icon: "ri-upload-2-line",
    },
    {
      label: "知识关联",
      value: "待开放",
      hint: "知识点与片段能力正在建设",
      icon: "ri-node-tree",
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Media Library"
        title="媒资库"
        description="保存馆藏视频原始资料。从可靠入库开始，为内容理解、编目与知识关联建立基础。"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/workbench/review">
                <MessageSquareText aria-hidden="true" className="size-4" />
                馆藏问答
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => void videos.refetch()}
              disabled={videos.isFetching}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn(
                  "size-4",
                  videos.isFetching && "animate-spin motion-reduce:animate-none",
                )}
              />
              刷新列表
            </Button>
            <Button onClick={() => setUploadOpen(true)}>
              <Upload aria-hidden="true" className="size-4" />
              上传视频
            </Button>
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
                {item.unit ? (
                  <span className="font-body text-xs text-muted-foreground">{item.unit}</span>
                ) : null}
              </dd>
              <dd className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{item.hint}</dd>
            </div>
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground sm:flex">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
          </div>
        ))}
      </dl>

      {retry.isError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded border border-primary/35 bg-primary/10 px-4 py-3 text-sm text-primary"
        >
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
          <span>{errorMessage(retry.error)}</span>
        </div>
      )}

      <Panel
        title="素材列表"
        subtitle={
          videos.data
            ? filterActive
              ? `当前页匹配 ${items.length} 条 · 总库 ${videos.data.total} 条`
              : `共 ${videos.data.total} 条 · 每页 20 条`
            : "读取资料库"
        }
        action={
          filterActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              重置筛选
            </button>
          ) : null
        }
        bodyClassName="p-0 md:p-0"
      >
        <div className="space-y-3 border-b border-border px-4 py-3 md:px-5">
          {pageItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <fieldset className="flex flex-wrap gap-1">
                <legend className="sr-only">按分析状态筛选当前页</legend>
                {(["all", ...statusOrder] as const).map((value) => {
                  const active = statusFilter === value;
                  const count = value === "all" ? keywordMatched.length : countByStatus(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStatusFilter(value)}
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
              <span className="text-[11px] text-muted-foreground">仅筛选当前页</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 flex-1">
              <i
                className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="搜索当前页素材"
                placeholder="搜索文件名、分类或标签"
                value={query}
                onChange={(event) =>
                  setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })
                }
                className={`${inputClass} pl-9`}
              />
            </div>
            <span className="whitespace-nowrap font-label text-xs text-muted-foreground">
              当前页 {items.length} 条
            </span>
          </div>
        </div>

        {videos.isPending ? (
          <div
            className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground"
            aria-live="polite"
          >
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
            正在读取素材…
          </div>
        ) : videos.isError ? (
          <div className="p-5" role="alert">
            <div className="rounded border border-primary/35 bg-primary/10 px-4 py-3.5">
              <p className="flex items-center gap-2 text-sm text-primary">
                <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
                {errorMessage(videos.error)}
              </p>
              <Button
                className="mt-3"
                size="sm"
                variant="outline"
                onClick={() => void videos.refetch()}
              >
                重新加载
              </Button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 py-6 md:px-5">
            <EmptyState
              icon="ri-film-line"
              title={filterActive ? "没有匹配的素材" : "开始建立馆藏媒资库"}
              description={
                filterActive
                  ? "当前仅筛选这一页，请调整关键词、状态或翻页查看。"
                  : "上传第一段视频，保留原始影像与入库记录。"
              }
              action={
                <Button
                  variant="outline"
                  onClick={() => (filterActive ? resetFilters() : setUploadOpen(true))}
                >
                  {filterActive ? "清空筛选" : "上传第一段视频"}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* 窄屏改为卡片列表，避免桌面宽表产生横向滚动。 */}
            <ul className="divide-y divide-border lg:hidden">
              {items.map((video) => (
                <li key={video.id} className="space-y-2.5 px-4 py-3.5 md:px-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded border border-border bg-muted text-muted-foreground">
                      <Film aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm leading-snug text-foreground">
                        {video.filename}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-label text-[11px] text-muted-foreground">
                        <span>{video.category ?? video.content_type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sizeLabel(video.size_bytes)}</span>
                      </p>
                    </div>
                  </div>
                  {!!video.tags?.length && (
                    <div className="flex flex-wrap gap-1.5">
                      {video.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <AnalysisBadge status={video.analysis_status} />
                      {video.can_retry && (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate(video.id)}
                        >
                          重试分析
                        </Button>
                      )}
                    </div>
                    <time className="font-label text-[11px] text-muted-foreground">
                      {formatDateTime(video.uploaded_at ?? video.created_at)}
                    </time>
                  </div>
                  {video.analysis_error && (
                    <p className="rounded border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-xs text-primary">
                      {video.analysis_error}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12px] text-muted-foreground">
                    <th className="px-4 py-2.5 font-normal md:px-5">视频素材</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-normal">文件大小</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-normal">分析状态</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right font-normal md:px-5">
                      入库时间
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((video) => (
                    <tr key={video.id} className="transition-colors hover:bg-muted/50">
                      <td aria-label={video.filename} className="px-4 py-3.5 md:px-5">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-10 w-14 shrink-0 items-center justify-center rounded border border-border bg-muted text-muted-foreground">
                            <Film aria-hidden="true" className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <p
                              className="max-w-[26rem] truncate text-sm text-foreground"
                              title={video.filename}
                            >
                              {video.filename}
                            </p>
                            <p className="mt-0.5 font-label text-[11px] text-muted-foreground">
                              {video.category ?? video.content_type}
                            </p>
                            {!!video.tags?.length && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {video.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-foreground"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 font-label text-xs text-foreground">
                        {sizeLabel(video.size_bytes)}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <AnalysisBadge status={video.analysis_status} />
                          {video.can_retry && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={retry.isPending}
                              onClick={() => retry.mutate(video.id)}
                            >
                              重试分析
                            </Button>
                          )}
                        </div>
                        {video.analysis_error && (
                          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
                            {video.analysis_error}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-label text-xs text-muted-foreground md:px-5">
                        {formatDateTime(video.uploaded_at ?? video.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs md:px-5">
          <span className="text-muted-foreground">
            分析完成后，可前往馆藏问答按画面或讲解内容检索片段。
          </span>
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0 || videos.isFetching}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </Button>
            <span className="font-label text-muted-foreground">
              第 {page + 1} / {totalPages} 页
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!videos.data || (page + 1) * 20 >= videos.data.total || videos.isFetching}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </Button>
          </div>
        </div>
      </Panel>

      <Modal
        open={uploadOpen}
        onClose={closeUpload}
        title="上传视频"
        description="视频分片上传。刷新后可选择原文件继续，合并校验成功后入库。"
        footer={
          <>
            {upload.isPending && (
              <Button variant="outline" onClick={pause}>
                暂停
              </Button>
            )}
            {checkpoint && !busy && (
              <Button variant="outline" onClick={() => discard.mutate()}>
                放弃上传
              </Button>
            )}
            <Button variant="outline" disabled={busy} onClick={closeUpload}>
              关闭
            </Button>
            <Button
              disabled={(!file && !pendingConfirmation) || busy || !info.data}
              onClick={() => upload.mutate()}
            >
              {upload.isPending
                ? "正在处理…"
                : pendingConfirmation
                  ? "重试入库确认"
                  : checkpoint
                    ? "继续上传"
                    : "上传并入库"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {checkpoint && (
            <div
              aria-live="polite"
              className="rounded border border-notice/40 bg-notice/10 px-3.5 py-2.5 text-xs leading-relaxed text-notice"
            >
              <p className="font-medium">未完成的上传：{checkpoint.request.filename}</p>
              <p className="mt-0.5 opacity-90">
                {pendingConfirmation
                  ? "分片已传完，可直接点击「重试入库确认」完成入库。"
                  : "可在暂停或刷新后重新选择原文件继续上传。"}
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="video-file"
              className="mb-1.5 block text-xs font-medium text-foreground"
            >
              视频文件
            </label>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy && !pendingConfirmation) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "rounded border border-dashed p-3.5 transition-colors",
                dragging
                  ? "border-primary bg-primary/5"
                  : "border-border bg-muted/40 hover:border-foreground/30",
                (busy || pendingConfirmation) && "opacity-60",
              )}
            >
              <input
                id="video-file"
                ref={fileInput}
                type="file"
                accept=".mp4,.mov,.mkv,.webm,.avi"
                className={`${inputClass} cursor-pointer bg-background file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-muted file:px-3 file:py-1 file:text-xs file:font-medium file:text-foreground`}
                disabled={busy || pendingConfirmation}
                onChange={(event) => handleSelectFile(event.target.files?.[0] ?? null)}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                支持点击选择或直接拖拽视频至此 ·{" "}
                {info.data
                  ? `单个文件最大 ${sizeLabel(info.data.upload_max_bytes)}`
                  : "正在读取上传限制…"}{" "}
                · MP4、MOV、MKV、WebM、AVI
              </p>
            </div>
          </div>

          {info.isError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded border border-primary/35 bg-primary/10 px-3 py-2 text-xs text-primary"
            >
              <span>暂时无法读取上传配置。</span>
              <button
                type="button"
                className="font-medium underline underline-offset-4"
                onClick={() => void info.refetch()}
              >
                重试
              </button>
            </div>
          )}

          {file && (
            <div className="flex items-center gap-3 rounded border border-border bg-muted/50 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-background text-primary">
                <Film aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground" title={file.name}>
                  {file.name}
                </p>
                <p className="mt-0.5 font-label text-[11px] text-muted-foreground">
                  {sizeLabel(file.size)}
                </p>
              </div>
            </div>
          )}

          {upload.isPending && (
            <div
              className="rounded border border-border bg-muted/40 px-3.5 py-3"
              aria-live="polite"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-foreground">
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin text-primary motion-reduce:animate-none"
                  />
                  {phase === "正在上传分片" ? `分片上传中 ${progress}%` : phase || "正在处理…"}
                </span>
                <span className="font-label text-muted-foreground">{progress}%</span>
              </div>
              <progress className="sr-only" value={progress} max={100} aria-label="上传进度" />
              <div
                aria-hidden="true"
                className="mt-2 h-1.5 w-full overflow-hidden rounded bg-border"
              >
                <div
                  className="h-full rounded bg-primary transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {discard.isError && (
            <p
              role="alert"
              className="flex items-center gap-1.5 rounded border border-primary/35 bg-primary/10 px-3 py-2 text-xs text-primary"
            >
              <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
              {errorMessage(discard.error)}
            </p>
          )}

          {upload.isError && (
            <p
              role="alert"
              className="flex items-center gap-1.5 rounded border border-primary/35 bg-primary/10 px-3 py-2 text-xs text-primary"
            >
              <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
              {errorMessage(upload.error)}
            </p>
          )}

          {upload.isSuccess && (
            <output className="flex items-center gap-2 rounded border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-sm text-primary">
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
              视频已成功入库
            </output>
          )}
        </div>
      </Modal>
    </div>
  );
}
