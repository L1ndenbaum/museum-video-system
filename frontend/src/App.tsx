import { Archive, ArrowUpRight, Check, Film, LoaderCircle, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sizeLabel, errorMessage } from "@/features/videos/format";
import { useVideoLibrary } from "@/features/videos/use-video-library";

export function App() {
  const {
    fileInput,
    file,
    setFile,
    progress,
    setProgress,
    pendingConfirmation,
    page,
    setPage,
    info,
    videos,
    upload,
  } = useVideoLibrary();

  return (
    <div className="min-h-screen">
      <header className="border-b bg-white/60">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <a href="/" className="flex items-center gap-3 text-lg font-semibold tracking-wide">
            <span className="rounded-lg bg-primary p-2 text-white">
              <Archive size={22} />
            </span>
            馆藏{" "}
            <span className="ml-1 border-l pl-4 text-sm font-normal text-muted-foreground">
              视频资料库
            </span>
          </a>
          <span className="hidden text-xs tracking-widest text-muted-foreground sm:block">
            MUSEUM VIDEO ARCHIVE
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-10 lg:px-10 lg:py-14">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-primary">
              数字馆藏 / 视频管理
            </p>
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              让每一段影像，有迹可循。
            </h1>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              上传、保存与整理馆藏视频，从这里开始建立你的影像资料库。
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-medium tabular-nums">{videos.data?.total ?? "—"}</p>
            <p className="mt-1 text-xs text-muted-foreground">已入库视频</p>
          </div>
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section
            className="overflow-hidden rounded-xl border bg-white"
            aria-labelledby="library-heading"
          >
            <div className="flex items-center justify-between border-b px-6 py-5">
              <h2 id="library-heading" className="font-semibold">
                全部视频
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void videos.refetch()}
                disabled={videos.isFetching}
              >
                刷新列表
              </Button>
            </div>
            {videos.isPending ? (
              <div
                className="flex min-h-80 items-center justify-center gap-2 text-sm text-muted-foreground"
                aria-live="polite"
              >
                <LoaderCircle className="animate-spin" size={18} /> 正在加载资料库…
              </div>
            ) : videos.isError ? (
              <div className="m-6 rounded-lg bg-red-50 p-5 text-sm text-red-800" role="alert">
                {errorMessage(videos.error)}
              </div>
            ) : videos.data.items.length === 0 ? (
              <div className="flex min-h-96 flex-col items-center justify-center px-8 py-16 text-center">
                <div className="mb-5 rounded-2xl bg-background p-5 text-primary">
                  <Film size={32} strokeWidth={1.4} />
                </div>
                <h3 className="text-lg font-medium">影像的故事，从第一段视频开始</h3>
                <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">
                  这里会展示已成功入库的视频。选择右侧的上传入口，保存你的第一份视频资料。
                </p>
                <Button
                  variant="outline"
                  className="mt-6"
                  onClick={() => fileInput.current?.click()}
                  disabled={upload.isPending || !!pendingConfirmation}
                >
                  选择视频 <ArrowUpRight size={15} />
                </Button>
              </div>
            ) : (
              <ul className="divide-y">
                {videos.data.items.map((video) => (
                  <li key={video.id} className="flex items-center gap-4 px-6 py-5">
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground">
                      <Film size={23} strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={video.filename}>
                        {video.filename}
                      </p>
                      <p className="mt-2 truncate text-xs text-muted-foreground">
                        {sizeLabel(video.size_bytes)} ·{" "}
                        {new Date(video.created_at).toLocaleString("zh-CN")}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs text-primary">
                      已入库
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {videos.data && videos.data.total > 20 && (
              <div className="flex items-center justify-between border-t p-4 text-sm">
                <Button variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  上一页
                </Button>
                第 {page + 1} 页
                <Button
                  variant="ghost"
                  disabled={(page + 1) * 20 >= videos.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  下一页
                </Button>
              </div>
            )}
          </section>
          <aside className="space-y-6">
            <section className="rounded-xl border bg-white p-6" aria-labelledby="upload-heading">
              <div className="mb-5 flex items-center justify-between">
                <h2 id="upload-heading" className="font-semibold">
                  上传视频
                </h2>
                <UploadCloud size={20} className="text-primary" />
              </div>
              <label className="mb-2 block text-sm text-muted-foreground" htmlFor="video-file">
                视频文件
              </label>
              <input
                ref={fileInput}
                id="video-file"
                type="file"
                accept=".mp4,.mov,.mkv,.webm,.avi"
                disabled={upload.isPending || !!pendingConfirmation}
                className="w-full rounded-lg border bg-background p-3 text-xs file:mr-3 file:rounded file:border-0 file:bg-white file:px-2 file:py-1 file:text-foreground"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  upload.reset();
                  setProgress(0);
                }}
              />
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                MP4 / MOV / MKV / WebM / AVI
                <br />
                {info.data
                  ? `单个文件最大 ${sizeLabel(info.data.upload_max_bytes)}`
                  : "正在读取上传限制…"}
              </p>
              {file && (
                <p className="mt-4 truncate text-xs" title={file.name}>
                  {file.name} · {sizeLabel(file.size)}
                </p>
              )}
              {upload.isPending && (
                <div className="mt-4" aria-live="polite">
                  <progress
                    className="h-2 w-full accent-primary"
                    value={progress}
                    max={100}
                    aria-label="上传进度"
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {pendingConfirmation ? "正在确认入库…" : `上传中 ${progress}%`}
                  </p>
                </div>
              )}
              {upload.isError && (
                <p className="mt-4 text-sm leading-6 text-destructive" role="alert">
                  {errorMessage(upload.error)}
                </p>
              )}
              {upload.isSuccess && (
                <output className="mt-4 flex items-center gap-2 text-sm text-primary">
                  <Check size={16} />
                  视频已成功入库
                </output>
              )}
              <Button
                className="mt-5 w-full"
                onClick={() => upload.mutate()}
                disabled={(!file && !pendingConfirmation) || upload.isPending || !info.data}
              >
                {upload.isPending ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <UploadCloud size={16} />
                )}
                {pendingConfirmation ? "重试入库确认" : "上传并入库"}
              </Button>
            </section>
            <section className="rounded-xl border border-dashed p-6">
              <p className="mb-3 text-xs font-medium tracking-wider text-muted-foreground">
                下一步 · 内容理解
              </p>
              <h2 className="text-sm font-medium">从保存影像，到发现内容</h2>
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                关键帧提取、智能标签与文本检索将在后续开放。当前入库仅保存视频，尚未启动内容分析。
              </p>
            </section>
          </aside>
        </div>
        <footer className="mt-12 flex items-center justify-between border-t pt-5 text-xs text-muted-foreground">
          <span>馆藏视频资料管理</span>
          <span>影像留存 · 知识再发现</span>
        </footer>
      </main>
    </div>
  );
}
