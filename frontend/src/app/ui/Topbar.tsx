import { Bell, ChevronRight, Menu, Search } from "lucide-react";
import { useWorkspace } from "@/features/catalog-workspace";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Logout } from "@/features/account-session";

const moduleNames: Record<string, string> = {
  "/workbench": "概览",
  "/workbench/assets": "媒资库",
  "/workbench/review": "AI 编目台",
  "/workbench/knowledge": "知识体系",
  "/workbench/graph": "知识图谱",
  "/workbench/market": "应用市场",
  "/workbench/developer": "开发者中心",
};

const demoNotices = [
  { id: "n1", title: "《宋人四艺｜点茶与兔毫盏》转写完成", time: "46 分钟前", icon: "ri-mic-line" },
  {
    id: "n2",
    title: "「短视频一键混剪」有新版本 3.1.0 可升级",
    time: "2 小时前",
    icon: "ri-arrow-up-circle-line",
  },
  { id: "n3", title: "本月 AI 转写额度已使用 62%", time: "今天 08:00", icon: "ri-pie-chart-line" },
];

export default function Topbar({
  onOpenMenu,
  username,
}: {
  onOpenMenu: () => void;
  username?: string;
}) {
  const { mode } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const noticeRef = useRef<HTMLDivElement | null>(null);
  const notices = mode === "demo" ? demoNotices : [];
  const current = moduleNames[location.pathname] || "工作台";

  useEffect(() => {
    if (!noticeOpen) return undefined;
    const handleClick = (event: MouseEvent) => {
      if (noticeRef.current && !noticeRef.current.contains(event.target as Node)) {
        setNoticeOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [noticeOpen]);

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = keyword.trim();
    const path = mode === "demo" ? "/workbench/assets" : "/workbench/review";
    navigate(trimmed ? `${path}?q=${encodeURIComponent(trimmed)}` : path);
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-3 border-b border-foreground-950/12 bg-background-50/95 px-4 backdrop-blur md:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="打开菜单"
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-foreground-950/12 text-foreground-700 lg:hidden"
      >
        <Menu aria-hidden="true" className="size-[18px]" />
      </button>

      <nav
        aria-label="面包屑"
        className="hidden min-w-0 items-center gap-2 text-xs text-foreground-400 sm:flex"
      >
        <span className="whitespace-nowrap">中国国家博物馆</span>
        <ChevronRight aria-hidden="true" className="size-3.5" />
        <span className="whitespace-nowrap">藏知工作台</span>
        <ChevronRight aria-hidden="true" className="size-3.5" />
        <span className="whitespace-nowrap text-foreground-800">{current}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2 md:gap-3">
        {mode === "demo" ? (
          <span className="whitespace-nowrap border border-accent-300 px-2 py-1 text-xs text-accent-900">
            演示环境
          </span>
        ) : (
          <a href="/demo/workbench" className="whitespace-nowrap text-xs text-primary-700">
            交互演示 ↗
          </a>
        )}
        <form onSubmit={handleSearch} className="relative hidden md:block">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-400"
          />
          <input
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={mode === "demo" ? "搜索当前页视频文件名" : "搜索视频片段"}
            aria-label="全局搜索"
            className="h-9 w-56 rounded border border-foreground-950/12 bg-background-100/70 pl-9 pr-3 text-sm text-foreground-800 outline-none transition-colors placeholder:text-foreground-400 focus:border-primary-400 focus:bg-background-50 lg:w-72"
          />
        </form>

        <div className="relative" ref={noticeRef}>
          <button
            type="button"
            onClick={() => setNoticeOpen((prev) => !prev)}
            aria-label="通知"
            aria-expanded={noticeOpen}
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-foreground-950/12 text-foreground-600 transition-colors hover:text-foreground-950"
          >
            <Bell aria-hidden="true" className="size-4" />
            {notices.length > 0 && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-secondary-500" />
            )}
          </button>
          {noticeOpen ? (
            <div className="absolute right-0 top-11 w-[min(320px,calc(100vw-32px))] overflow-hidden rounded border border-foreground-950/12 bg-background-50 shadow-xl">
              <div className="flex items-center justify-between border-b border-foreground-950/10 px-4 py-2.5">
                <p className="text-xs font-medium text-foreground-800">通知</p>
                <span className="font-label text-[11px] text-foreground-400">
                  {notices.length} 条通知
                </span>
              </div>
              <ul>
                {notices.length === 0 && (
                  <li className="p-5 text-xs text-foreground-500">暂无通知</li>
                )}
                {notices.map((item) => (
                  <li
                    key={item.id}
                    className="flex gap-2.5 border-b border-foreground-950/10 px-4 py-3 last:border-0"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary-50 text-primary-700">
                      <i aria-hidden="true" className={`${item.icon} text-xs leading-none`} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs leading-relaxed text-foreground-800">{item.title}</p>
                      <p className="mt-1 text-[11px] text-foreground-400">{item.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="hidden items-center gap-2 rounded border border-foreground-950/12 py-1 pl-1 pr-2.5 sm:flex">
          <span className="flex h-7 w-7 items-center justify-center rounded bg-foreground-950 font-heading text-[11px] text-background-50">
            {username?.slice(0, 1).toUpperCase() ?? "访"}
          </span>
          <span className="whitespace-nowrap text-xs text-foreground-700">
            {username ?? "访客"}
          </span>
        </div>
        {username && <Logout />}
      </div>
    </header>
  );
}
