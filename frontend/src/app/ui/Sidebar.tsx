import { NavLink } from "react-router-dom";
import BrandMark from "@/shared/ui/brand-mark";
import { Logout } from "@/features/account-session";
import { useWorkspace } from "@/features/catalog-workspace";

const navGroups = [
  {
    label: "内容生产",
    items: [
      { label: "概览", to: "/workbench", icon: "ri-dashboard-line", end: true },
      { label: "媒资库", to: "/workbench/assets", icon: "ri-film-line" },
      { label: "AI 编目台", to: "/workbench/review", icon: "ri-file-text-line" },
      { label: "知识体系", to: "/workbench/knowledge", icon: "ri-node-tree" },
      { label: "知识图谱", to: "/workbench/graph", icon: "ri-mind-map" },
    ],
  },
  {
    label: "应用与生态",
    items: [
      { label: "应用市场", to: "/workbench/market", icon: "ri-store-2-line" },
      { label: "开发者中心", to: "/workbench/developer", icon: "ri-code-s-slash-line" },
    ],
  },
];

export default function Sidebar({
  onNavigate,
  username,
}: {
  onNavigate?: () => void;
  username?: string;
}) {
  const { videos, points, apps, storage, mode } = useWorkspace();
  const pendingCount = videos.filter((item) => item.status === "pending").length;
  const pointPending = points.filter((item) => item.status !== "verified").length;
  const installedCount = apps.filter((item) => item.installed).length;
  const percent = Math.min(
    100,
    Math.round((storage.totalGb ? storage.usedGb / storage.totalGb : 0) * 100),
  );

  const badgeOf = (to: string) => {
    if (to === "/workbench/review" && pendingCount > 0)
      return { text: String(pendingCount), tone: "accent" };
    if (to === "/workbench/knowledge" && pointPending > 0)
      return { text: String(pointPending), tone: "accent" };
    if (mode === "demo" && to === "/workbench/market")
      return { text: String(installedCount), tone: "muted" };
    return null;
  };

  return (
    <aside className="flex h-full w-[252px] shrink-0 flex-col bg-inverse text-inverse-foreground">
      <div className="flex h-16 shrink-0 items-center border-b border-inverse-foreground/10 px-5">
        <NavLink to="/" aria-label="返回藏知首页" className="cursor-pointer" onClick={onNavigate}>
          <BrandMark tone="light" size="sm" />
        </NavLink>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 scrollbar-thin">
        {navGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="px-2 font-label text-[11px] uppercase tracking-[0.24em] text-inverse-foreground/65">
              {group.label}
            </p>
            <nav className="mt-2.5 flex flex-col gap-1" aria-label={`${group.label}导航`}>
              {group.items.map((item) => {
                const badge = badgeOf(item.to);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-2.5 rounded px-2.5 py-2.5 text-[0.88rem] transition-colors ${
                        isActive
                          ? "bg-inverse-foreground/10 text-inverse-foreground"
                          : "text-inverse-foreground/60 hover:bg-inverse-foreground/5 hover:text-inverse-foreground/90"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded transition-opacity ${
                            isActive ? "bg-notice opacity-100" : "opacity-0"
                          }`}
                        />
                        <span className="flex h-5 w-5 items-center justify-center">
                          <i aria-hidden="true" className={`${item.icon} text-base leading-none`} />
                        </span>
                        <span className="whitespace-nowrap">{item.label}</span>
                        {badge ? (
                          <span
                            className={`ml-auto rounded px-1.5 py-0.5 font-label text-[11px] ${
                              badge.tone === "accent"
                                ? "bg-notice/20 text-inverse-foreground"
                                : "text-inverse-foreground/65"
                            }`}
                          >
                            {badge.text}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}

        <div className="rounded border border-inverse-foreground/10 bg-inverse-foreground/5 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-inverse-foreground/65">存储用量</p>
            <p className="font-label text-xs text-inverse-foreground/80">
              {mode === "demo" ? `${percent}%` : "待开放"}
            </p>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded bg-inverse-foreground/10">
            <div
              className="h-full rounded bg-primary"
              style={{ width: `${mode === "demo" ? `${percent}%` : "待开放"}` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-inverse-foreground/65">
            {mode === "demo" ? `${storage.usedGb} GB / ${storage.totalGb} GB` : "存储统计尚未开放"}
          </p>
        </div>
      </div>

      <div className="shrink-0 border-t border-inverse-foreground/10 px-3 py-3">
        <div className="flex items-center gap-2.5 rounded px-2 py-1.5">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-notice/20 font-heading text-xs text-inverse-foreground">
            {username?.slice(0, 1).toUpperCase() ?? "访"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-inverse-foreground/85">{username ?? "访客"}</p>
            <p className="truncate text-[11px] text-inverse-foreground/65">
              {mode === "demo" ? "示例机构 · 社会教育部" : "已登录"}
            </p>
          </div>
          {mode === "live" ? (
            <Logout placement="sidebar" />
          ) : (
            <NavLink
              to="/"
              aria-label="返回首页"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-inverse-foreground/65 transition-colors hover:bg-inverse-foreground/10 hover:text-inverse-foreground"
            >
              <i aria-hidden="true" className="ri-home-line text-sm leading-none" />
            </NavLink>
          )}
        </div>
      </div>
    </aside>
  );
}
