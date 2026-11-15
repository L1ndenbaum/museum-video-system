import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useVideoLibrary } from "../model/use-video-library";
import { errorMessage, sizeLabel } from "@/shared/lib/file";
import { useMutation } from "@tanstack/react-query";
import * as videoApi from "@/entities/video";
import { Button } from "@/shared/ui/button";
import { EmptyState, Modal, PageHeader, Panel, StatCard, inputClass } from "@/shared/ui/primitives";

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
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const items = (videos.data?.items ?? []).filter((video) =>
    video.filename.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const retry = useMutation({
    mutationFn: (id: string) => videoApi.requestRetryAnalysis({ body: { video_id: id } }),
    onSuccess: () => videos.refetch(),
  });
  const states = { queued: "等待分析", running: "分析中", failed: "分析失败", ready: "可检索" };
  const busy = upload.isPending || discard.isPending;
  const pendingConfirmation = checkpoint?.canConfirm;
  const closeUpload = () => {
    if (!busy) setUploadOpen(false);
  };
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Media Library"
        title="媒资库"
        description="保存馆藏视频原始资料。从可靠入库开始，为内容理解、编目与知识关联建立基础。"
        actions={
          <>
            <Link to="/workbench/review" className="self-center text-sm text-primary-700">
              检索片段 →
            </Link>
            <Button
              variant="outline"
              onClick={() => void videos.refetch()}
              disabled={videos.isFetching}
            >
              刷新列表
            </Button>
            <Button onClick={() => setUploadOpen(true)}>
              <i className="ri-upload-cloud-2-line" aria-hidden="true" />
              上传视频
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="已入库素材"
          value={videos.data ? String(videos.data.total) : "—"}
          unit="条"
          hint="已完成上传与对象校验"
          icon="ri-film-line"
        />
        <StatCard
          label="内容分析"
          value={info.data ? (info.data.analysis_enabled ? "已启用" : "待配置") : "—"}
          hint={
            info.data?.analysis_enabled ? "上传后自动提取和索引片段" : "配置百炼密钥后处理排队素材"
          }
          icon="ri-file-text-line"
          tone="foreground"
        />
        <StatCard
          label="单文件上限"
          value={info.data ? sizeLabel(info.data.upload_max_bytes) : "—"}
          hint="支持五种常用视频格式"
          icon="ri-upload-2-line"
          tone="accent"
        />
        <StatCard
          label="知识关联"
          value="待开放"
          hint="知识点与片段能力正在建设"
          icon="ri-node-tree"
          tone="foreground"
        />
      </div>
      {retry.isError && <p role="alert">{errorMessage(retry.error)}</p>}
      <Panel
        title="素材列表"
        subtitle={videos.data ? `共 ${videos.data.total} 条 · 每页 20 条` : "读取资料库"}
        bodyClassName="p-0"
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-foreground-950/10 p-4">
          <div className="relative min-w-0 flex-1">
            <i
              className="ri-search-line absolute left-3 top-2.5 text-foreground-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="搜索当前页素材"
              placeholder="按文件名筛选当前页"
              value={query}
              onChange={(event) =>
                setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })
              }
              className={`${inputClass} pl-9`}
            />
          </div>
          <span className="text-xs text-foreground-500">当前页 {items.length} 条</span>
        </div>
        {videos.isPending ? (
          <div className="p-12 text-center text-sm" aria-live="polite">
            正在读取素材…
          </div>
        ) : videos.isError ? (
          <div className="p-6" role="alert">
            <p className="text-sm text-primary-700">{errorMessage(videos.error)}</p>
            <Button className="mt-3" variant="outline" onClick={() => void videos.refetch()}>
              重新加载
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon="ri-film-line"
              title={query ? "没有匹配的素材" : "开始建立馆藏媒资库"}
              description={
                query
                  ? "当前仅筛选这一页，请调整关键词或翻页查看。"
                  : "上传第一段视频，保留原始影像与入库记录。"
              }
              action={
                <Button
                  variant="outline"
                  onClick={() => (query ? setParams({}) : setUploadOpen(true))}
                >
                  {query ? "清空筛选" : "上传第一段视频"}
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-foreground-950/10 bg-background-100/60 text-foreground-500">
                <tr>
                  {["视频素材", "文件大小", "状态", "入库时间"].map((label) => (
                    <th key={label} className="px-4 py-3 font-normal">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground-950/10">
                {items.map((video) => (
                  <tr key={video.id} className="hover:bg-background-100/50">
                    <td aria-label={video.filename} className="max-w-[360px] px-4 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-16 shrink-0 items-center justify-center border border-foreground-950/10 bg-background-100">
                          <i
                            className="ri-film-line text-xl text-foreground-400"
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0">
                          <p
                            className="truncate text-sm text-foreground-900"
                            title={video.filename}
                          >
                            {video.filename}
                          </p>
                          <p className="mt-1 font-label text-[11px] text-foreground-500">
                            {video.category ?? video.content_type}
                          </p>
                          {!!video.tags?.length && (
                            <p className="mt-1 text-xs text-primary-700">
                              {video.tags.join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 font-label">
                      {sizeLabel(video.size_bytes)}
                    </td>
                    <td className="px-4 py-4">
                      <span className="whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-2 py-1 text-primary-700">
                        {states[video.analysis_status]}
                      </span>
                      {video.analysis_error && (
                        <p className="mt-2 text-xs text-foreground-600">{video.analysis_error}</p>
                      )}
                      {video.can_retry && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate(video.id)}
                        >
                          重试分析
                        </Button>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 font-label text-foreground-500">
                      {new Date(video.uploaded_at ?? video.created_at).toLocaleString("zh-CN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground-950/10 px-4 py-3 text-xs">
          <span className="text-foreground-500">分析完成后，可按画面或讲解内容检索片段。</span>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0 || videos.isFetching}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </Button>
            <span>第 {page + 1} 页</span>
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
        {checkpoint && (
          <p className="mb-3 text-sm" aria-live="polite">
            未完成的上传：{checkpoint.request.filename}。
            {pendingConfirmation ? "分片已传完，可直接确认。" : "可在暂停或刷新后重选原文件继续。"}
          </p>
        )}
        <label htmlFor="video-file" className="mb-2 block text-sm">
          视频文件
        </label>
        <input
          id="video-file"
          ref={fileInput}
          type="file"
          accept=".mp4,.mov,.mkv,.webm,.avi"
          className={`${inputClass} file:mr-3 file:border-0 file:bg-background-200 file:px-3 file:py-1 file:text-foreground-800`}
          disabled={busy || pendingConfirmation}
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setProgress(0);
            upload.reset();
          }}
        />
        <p className="mt-3 text-xs text-foreground-500">
          {info.data
            ? `单个文件最大 ${sizeLabel(info.data.upload_max_bytes)}`
            : "正在读取上传限制…"}{" "}
          · MP4、MOV、MKV、WebM、AVI
        </p>
        {info.isError && (
          <p role="alert" className="mt-3 text-xs text-primary-700">
            暂时无法读取上传配置。
            <button className="ml-2 underline" onClick={() => void info.refetch()}>
              重试
            </button>
          </p>
        )}
        {file && (
          <p className="mt-4 break-all text-xs">
            {file.name} · {sizeLabel(file.size)}
          </p>
        )}
        {upload.isPending && (
          <div className="mt-4" aria-live="polite">
            <progress
              className="w-full accent-primary-600"
              value={progress}
              max={100}
              aria-label="上传进度"
            />
            <p className="mt-2 text-xs">
              {phase === "正在上传分片" ? `分片上传中 ${progress}%` : phase}
            </p>
          </div>
        )}
        {discard.isError && <p role="alert">{errorMessage(discard.error)}</p>}
        {upload.isError && (
          <p role="alert" className="mt-4 text-sm text-primary-700">
            {errorMessage(upload.error)}
          </p>
        )}
        {upload.isSuccess && (
          <output className="mt-4 block text-sm text-primary-700">视频已成功入库</output>
        )}
      </Modal>
    </div>
  );
}
