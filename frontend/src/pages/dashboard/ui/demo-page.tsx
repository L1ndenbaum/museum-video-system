import { Link } from "react-router-dom";
import { useWorkspace } from "@/features/catalog-workspace";
import { StatusPill } from "@/entities/video";
import { Panel, PageHeader, StatCard, primaryButton, ghostButton } from "@/shared/ui/primitives";
import { formatDuration } from "@/shared/lib/format";
import { domainTone } from "@/entities/knowledge";

export default function Dashboard() {
  const { videos, slices, points, topics, domains, series, activity, storage } = useWorkspace();

  const pendingList = videos
    .filter((item) => item.status === "pending" || item.status === "reviewing")
    .slice(0, 5);
  const publishedCount = videos.filter((item) => item.status === "published").length;
  const verifiedPoints = points.filter((item) => item.status === "verified").length;
  const refsTotal = points.reduce((sum, item) => sum + item.refs.length, 0);
  const readiness = points.length ? Math.round((verifiedPoints / points.length) * 100) : 0;
  const storagePercent = Math.round((storage.usedGb / storage.totalGb) * 100);
  const transcribePercent = Math.round((storage.transcribeMinutes / storage.transcribeQuota) * 100);
  const totalSize = videos.reduce((sum, item) => sum + item.sizeMb, 0);
  const recent = [...videos].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 5);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Overview"
        title="工作台概览"
        description="中国国家博物馆 · 百年讲堂视听档案。把系列讲座拆成知识点，再让知识点变成可以被应用调用的数据。"
        actions={
          <>
            <Link to="/workbench/assets" className={ghostButton}>
              <i aria-hidden="true" className="ri-folder-open-line text-base leading-none" />
              媒资库
            </Link>
            <Link to="/workbench/knowledge" className={primaryButton}>
              <i aria-hidden="true" className="ri-node-tree text-base leading-none" />
              进入知识体系
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="讲座素材"
          value={String(videos.length)}
          unit="条"
          hint={`${series.length} 个系列 · 已发布 ${publishedCount} 条`}
          icon="ri-film-line"
          tone="primary"
        />
        <StatCard
          label="知识点"
          value={String(points.length)}
          unit="个"
          hint={`已校验 ${verifiedPoints} 个 · 就绪度 ${readiness}%`}
          icon="ri-node-tree"
          tone="accent"
        />
        <StatCard
          label="影像证据"
          value={String(refsTotal)}
          unit="段"
          hint={`知识切片 ${slices.length} 条可被应用调用`}
          icon="ri-scissors-cut-line"
          tone="secondary"
        />
        <StatCard
          label="待编目素材"
          value={String(pendingList.length)}
          unit="条"
          hint={`合计 ${(totalSize / 1024).toFixed(1)} GB`}
          icon="ri-error-warning-line"
          tone="foreground"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel
          title="待编目队列"
          subtitle="按上传时间排序，优先处理转写完成的长讲座"
          action={
            <Link
              to="/workbench/review"
              className="cursor-pointer whitespace-nowrap text-xs text-primary-700 transition-colors hover:text-primary-800"
            >
              查看全部
            </Link>
          }
          bodyClassName="p-0 md:p-0"
        >
          <ul className="divide-y divide-foreground-950/10">
            {pendingList.map((video) => {
              const seriesItem = series.find((item) => item.id === video.seriesId);
              return (
                <li
                  key={video.id}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-background-100/70 md:px-5"
                >
                  <div className="h-11 w-[72px] shrink-0 overflow-hidden rounded-md bg-background-200">
                    <img
                      src={video.cover}
                      alt={video.title}
                      title={`${video.title} 视频封面`}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground-900">{video.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-foreground-500">
                      <span>
                        {seriesItem?.name ?? "未归入系列"} · 第 {video.episode} 讲
                      </span>
                      <span className="text-foreground-300">·</span>
                      <span>{formatDuration(video.duration)}</span>
                      <span className="text-foreground-300">·</span>
                      <span>编目 {video.catalogScore}%</span>
                    </p>
                  </div>
                  <StatusPill status={video.status} />
                  <Link
                    to={`/workbench/review?video=${video.id}`}
                    className="hidden shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-foreground-950/15 px-2.5 py-1.5 text-[12px] text-foreground-700 transition-colors hover:border-primary-300 hover:text-primary-700 sm:inline-flex"
                  >
                    去编目
                    <i aria-hidden="true" className="ri-arrow-right-line text-xs leading-none" />
                  </Link>
                </li>
              );
            })}
            {pendingList.length === 0 ? (
              <li className="px-5 py-10 text-center text-xs text-foreground-500">
                暂无待编目素材，全部处理完了。
              </li>
            ) : null}
          </ul>
        </Panel>

        <Panel
          title="知识体系进度"
          subtitle={`${topics.length} 个知识单元 · 就绪度 ${readiness}%`}
          action={
            <Link
              to="/workbench/knowledge"
              className="cursor-pointer whitespace-nowrap text-xs text-primary-700 transition-colors hover:text-primary-800"
            >
              去编目
            </Link>
          }
        >
          <div className="space-y-3">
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
                <div key={domain.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-foreground-700">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded ${domainTone[domain.tone].icon}`}
                      >
                        <i
                          aria-hidden="true"
                          className={`${domain.icon} text-[11px] leading-none`}
                        />
                      </span>
                      {domain.name}
                    </span>
                    <span className="font-label text-[11px] text-foreground-500">
                      {domainVerified}/{domainPoints.length}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-background-200">
                    <div
                      className={`h-full rounded ${domainTone[domain.tone].bar}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-background-100 px-3 py-2.5">
              <p className="text-[11px] text-foreground-500">存储空间</p>
              <p className="mt-1 font-label text-sm text-foreground-900">{storagePercent}%</p>
            </div>
            <div className="rounded-lg bg-background-100 px-3 py-2.5">
              <p className="text-[11px] text-foreground-500">AI 转写额度</p>
              <p className="mt-1 font-label text-sm text-foreground-900">{transcribePercent}%</p>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-foreground-500">
            转写额度 {storage.transcribeMinutes} / {storage.transcribeQuota}{" "}
            分钟，按当前速度约可使用 18 天。
          </p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.35fr]">
        <Panel title="最近动态" subtitle="来自馆内成员与系统的操作记录">
          <ol className="space-y-3.5">
            {activity.slice(0, 6).map((item) => (
              <li key={item.id} className="flex gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-background-100 text-foreground-500">
                  <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-foreground-700">
                    <span className="text-foreground-950">{item.actor}</span> {item.action}
                    <span className="text-foreground-500"> · {item.target}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-foreground-400">{item.time}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title="最近更新的讲座"
          subtitle="按更新时间倒序"
          bodyClassName="p-0 md:p-0"
          action={
            <Link
              to="/workbench/assets"
              className="cursor-pointer whitespace-nowrap text-xs text-primary-700 transition-colors hover:text-primary-800"
            >
              管理素材
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left">
              <thead>
                <tr className="border-b border-foreground-950/10 text-[12px] text-foreground-500">
                  <th className="px-4 py-2.5 font-normal md:px-5">讲座</th>
                  <th className="px-3 py-2.5 font-normal">知识点</th>
                  <th className="px-3 py-2.5 font-normal">状态</th>
                  <th className="px-4 py-2.5 font-normal md:px-5">更新时间</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((video) => (
                  <tr key={video.id} className="border-b border-foreground-950/10 last:border-0">
                    <td className="max-w-[240px] px-4 py-2.5 md:px-5">
                      <Link
                        to={`/workbench/review?video=${video.id}`}
                        className="block cursor-pointer truncate text-xs text-foreground-900 transition-colors hover:text-primary-700"
                      >
                        {video.title}
                      </Link>
                      <span className="mt-0.5 block font-label text-[11px] text-foreground-400">
                        {series.find((item) => item.id === video.seriesId)?.name ?? "—"} · 第{" "}
                        {video.episode} 讲
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-label text-xs text-foreground-700">
                      {video.topics.length} 个单元
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={video.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-label text-[12px] text-foreground-500 md:px-5">
                      {video.updatedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
