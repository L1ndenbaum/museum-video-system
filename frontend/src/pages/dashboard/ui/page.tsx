import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useWorkspace } from "@/features/catalog-workspace";
import * as videoApi from "@/entities/video";
import { errorMessage, sizeLabel } from "@/shared/lib/file";
import { PageHeader, Panel, StatCard, ghostButton, primaryButton } from "@/shared/ui/primitives";
import DemoDashboard from "./demo-page";
function LiveDashboard() {
  const videos = useQuery({
    queryKey: ["videos", "overview"],
    queryFn: () => videoApi.requestVideos({ body: { limit: 5, offset: 0 } }),
  });
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace Overview"
        title="工作台概览"
        description="从馆藏影像出发，逐步构建可编目、可关联、可检索的知识资料库。"
        actions={
          <Link to="/workbench/assets" className={primaryButton}>
            上传视频 ↗
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="已入库素材"
          value={videos.data ? String(videos.data.total) : "—"}
          unit="条"
          hint="以服务端入库记录为准"
          icon="ri-film-line"
        />
        <StatCard
          label="知识点"
          value="—"
          hint="知识体系尚未开放"
          icon="ri-node-tree"
          tone="foreground"
        />
        <StatCard
          label="影像证据"
          value="—"
          hint="在 AI 编目台按内容检索片段"
          icon="ri-links-line"
          tone="accent"
        />
        <StatCard
          label="待审校"
          value="—"
          hint="人工审校尚未开放"
          icon="ri-file-text-line"
          tone="secondary"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel
          title="最近入库"
          subtitle="查看已保存的视频原始资料"
          action={
            <Link to="/workbench/assets" className="text-xs text-primary-700">
              全部素材 →
            </Link>
          }
        >
          {videos.isPending ? (
            <p className="py-10 text-center text-sm">正在读取资料…</p>
          ) : videos.isError ? (
            <div role="alert" className="py-8 text-sm">
              <p>{errorMessage(videos.error)}</p>
              <button className={`${ghostButton} mt-3`} onClick={() => void videos.refetch()}>
                重新加载
              </button>
            </div>
          ) : videos.data.items.length ? (
            <ul className="divide-y divide-foreground-950/10">
              {videos.data.items.map((video) => (
                <li key={video.id} className="flex items-center gap-3 py-4">
                  <span className="flex h-10 w-14 shrink-0 items-center justify-center border border-foreground-950/15 bg-background-100">
                    <i className="ri-film-line text-foreground-400" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{video.filename}</p>
                    <p className="mt-1 text-xs text-foreground-500">
                      {sizeLabel(video.size_bytes)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-primary-700">已入库</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-12 text-center">
              <p className="font-heading text-lg">第一份影像，从这里开始</p>
              <p className="my-3 text-xs text-foreground-500">
                上传视频后，最近入库记录会显示在这里。
              </p>
              <Link to="/workbench/assets" className={ghostButton}>
                前往媒资库
              </Link>
            </div>
          )}
        </Panel>
        <Panel title="内容生产流程" subtitle="按阶段推进，保留每一步的来源">
          <ol className="space-y-6 py-3">
            {[
              { title: "原始视频入库", desc: "上传、对象校验与版本登记", state: "已开放" },
              { title: "AI 理解与编目", desc: "关键帧、转写、摘要与标签", state: "自动处理" },
              { title: "视频片段检索", desc: "搜索内容并定位播放", state: "已接入" },
            ].map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="font-label text-sm text-primary-700">0{i + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between gap-2">
                    <h3 className="text-sm">{step.title}</h3>
                    <span className="text-xs text-foreground-500">{step.state}</span>
                  </div>
                  <p className="mt-1 text-xs text-foreground-500">{step.desc}</p>
                </div>
              </li>
            ))}
          </ol>
          <a className={`${ghostButton} mt-3`} href="/demo/workbench">
            查看完整工作流演示 →
          </a>
        </Panel>
      </div>
    </div>
  );
}
export default function DashboardPage() {
  return useWorkspace().mode === "demo" ? <DemoDashboard /> : <LiveDashboard />;
}
