import { useWorkspace } from "@/features/catalog-workspace";
import { Link } from "react-router-dom";
import BrandMark from "@/shared/ui/brand-mark";
import WorkbenchPreview from "./WorkbenchPreview";
import { ghostButton, primaryButton } from "@/shared/ui/primitives";

const currentYear = new Date().getFullYear();

const entries = [
  {
    index: "01",
    icon: "ri-file-text-line",
    title: "AI 编目工作台",
    desc: "讲座入库后自动转写与拆条，先产出概述、论证脉络与关键论点，再从标准词表确认标签，最后把画面对齐到知识点。",
    to: "/workbench/review",
    action: "进入编目台",
  },
  {
    index: "02",
    icon: "ri-node-tree",
    title: "知识体系与多模态关联",
    desc: "按「知识域 → 知识单元 → 知识点」组织讲座，同一知识点可以聚合来自不同系列的视频片段、逐字稿与关键帧。",
    to: "/workbench/knowledge",
    action: "查看知识体系",
  },
  {
    index: "03",
    icon: "ri-mind-map",
    title: "知识图谱",
    desc: "把所有知识点铺在同一张关系图上：域、单元、知识点自上而下归属，朱红虚线标出跨系列的知识关联，一眼看出哪些问题已连成网、哪些还是孤岛。",
    to: "/workbench/graph",
    action: "打开图谱",
  },
  {
    index: "04",
    icon: "ri-store-2-line",
    title: "文博应用市场",
    desc: "展柜导览、短视频混剪、研学答题等应用一键启用或停用，第三方只能流式调用，母带不出域。",
    to: "/workbench/market",
    action: "浏览应用",
  },
];

const stats = [
  { value: "01", label: "影像入库" },
  { value: "02", label: "内容编目" },
  { value: "03", label: "知识关联" },
];

export default function Home() {
  const { mode } = useWorkspace();
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/97 backdrop-blur">
        <div className="flex h-16 w-full items-center justify-between px-4 md:px-8">
          <BrandMark size="sm" />
          <nav className="flex items-center gap-3 md:gap-6" aria-label="主导航">
            <Link
              to="/workbench/assets"
              className="hidden cursor-pointer whitespace-nowrap text-sm text-muted-foreground transition-colors hover:text-foreground md:inline"
            >
              媒资库
            </Link>
            <Link
              to="/workbench/market"
              className="hidden cursor-pointer whitespace-nowrap text-sm text-muted-foreground transition-colors hover:text-foreground md:inline"
            >
              应用市场
            </Link>
            {mode === "live" && (
              <Link to="/login" className="text-sm text-primary">
                登录
              </Link>
            )}
            <span className="hidden h-4 w-px bg-border md:block" />
            <Link
              to="/workbench"
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap bg-inverse px-4 py-2 text-sm text-inverse-foreground transition-colors hover:bg-primary/90"
            >
              进入工作台
              <i aria-hidden="true" className="ri-arrow-right-up-line text-base leading-none" />
            </Link>
          </nav>
        </div>
      </header>

      {mode === "demo" && (
        <div className="sticky top-16 z-30 border-b border-notice/40 bg-notice/10 p-3 text-center text-xs text-notice">
          演示数据 · 刷新后重置{" "}
          <a href="/" className="ml-4 underline">
            退出演示
          </a>
        </div>
      )}
      <main>
        <section className="relative overflow-hidden border-b border-border">
          <div className="pointer-events-none absolute inset-0 hero-glow" />
          <div className="pointer-events-none absolute inset-0 paper-grid opacity-40" />
          <div className="relative mx-auto grid w-full max-w-[1400px] grid-cols-1 items-center gap-10 px-4 py-12 md:px-8 md:py-16 lg:min-h-[560px] lg:grid-cols-[1fr_1.02fr]">
            <div className="min-w-0">
              <p className="flex items-center gap-2.5 font-label text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                <span className="h-px w-7 bg-primary" />
                中国国家博物馆 · 典藏知识中台
              </p>
              <h1 className="mt-5 font-heading text-3xl leading-[1.28] text-foreground md:text-[2.5rem] lg:text-[2.9rem]">
                让每一帧影像
                <br />
                <span className="text-primary">成为可调用的知识</span>
              </h1>
              <p className="mt-5 max-w-xl border-l-2 border-border pl-4 text-sm leading-[1.9] text-muted-foreground md:text-[0.95rem]">
                藏知是面向文博机构的视听编目工作台：从系列讲座的可靠入库开始，逐步连接内容分析、人工审校与知识点关联，让影像成为可回溯、可复用的资料。
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/workbench" className={`${primaryButton} px-5 py-2.5`}>
                  进入工作台
                  <i aria-hidden="true" className="ri-arrow-right-line text-base leading-none" />
                </Link>
                <a href="/demo/workbench" className={`${ghostButton} px-5 py-2.5`}>
                  <i aria-hidden="true" className="ri-play-circle-line text-base leading-none" />
                  体验交互演示
                </a>
              </div>

              <dl className="mt-9 grid grid-cols-3 gap-4 border-t border-border pt-5">
                {stats.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <dt className="font-label text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd className="mt-1.5 font-heading text-2xl text-foreground">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="min-w-0">
              <WorkbenchPreview />
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                界面示意 · AI 编目交互可在演示工作台体验
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1400px] px-4 py-12 md:px-8 md:py-16">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-label text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
                Modules
              </p>
              <h2 className="mt-2.5 font-heading text-2xl text-foreground">
                围绕影像知识的四个工作空间
              </h2>
            </div>
            <p className="max-w-md text-xs leading-[1.8] text-muted-foreground">
              视频上传与资料列表已开放。编目、知识体系与应用能力可先进入演示工作台体验。
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-px border border-border bg-border md:grid-cols-2 lg:grid-cols-4">
            {entries.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex cursor-pointer flex-col bg-background p-5 transition-colors hover:bg-muted md:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center border border-border text-foreground transition-colors group-hover:border-primary group-hover:text-primary">
                    <i aria-hidden="true" className={`${item.icon} text-base leading-none`} />
                  </span>
                  <span className="font-label text-[11px] tracking-[0.22em] text-muted-foreground">
                    {item.index}
                  </span>
                </div>
                <h3 className="mt-5 font-heading text-base text-foreground">{item.title}</h3>
                <p className="mt-2.5 flex-1 text-xs leading-[1.85] text-muted-foreground">
                  {item.desc}
                </p>
                <span className="mt-5 inline-flex items-center gap-1 border-t border-border pt-3 text-[11px] text-primary">
                  {item.action}
                  <i
                    aria-hidden="true"
                    className="ri-arrow-right-line text-xs leading-none transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="border-y border-border bg-inverse">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-8">
            <div className="min-w-0">
              <h2 className="font-heading text-xl text-inverse-foreground md:text-2xl">
                从视听资料，走向可回溯的知识体系
              </h2>
              <p className="mt-2.5 max-w-2xl text-xs leading-[1.8] text-inverse-foreground/65">
                以原始影像为起点，让内容理解、人工审校与知识关联沿同一条工作流逐步展开。
              </p>
            </div>
            <Link
              to="/workbench"
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap bg-primary px-5 py-2.5 text-sm text-primary-foreground transition-colors hover:bg-primary/90"
            >
              打开工作台
              <i aria-hidden="true" className="ri-arrow-right-line text-base leading-none" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between md:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <span className="hidden border-l border-border pl-3 text-[11px] text-muted-foreground sm:inline">
              典藏知识中台
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
            <Link
              to="/workbench/assets"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              媒资库
            </Link>
            <Link
              to="/workbench/review"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              编目台
            </Link>
            <Link
              to="/workbench/knowledge"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              知识体系
            </Link>
            <Link
              to="/workbench/graph"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              知识图谱
            </Link>
            <Link
              to="/workbench/market"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              应用市场
            </Link>
            <Link
              to="/workbench/developer"
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              开发者中心
            </Link>
            <span className="text-muted-foreground">© {currentYear} 藏知</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
