import { useMemo, useState } from "react";
import type { AppItem } from "@/features/catalog-workspace";
import { useWorkspace } from "@/features/catalog-workspace";
import {
  EmptyState,
  Modal,
  PageHeader,
  ghostButton,
  iconButton,
  inputClass,
  primaryButton,
} from "@/shared/ui/primitives";

const categories = ["全部", "展陈与导览", "新媒体传播", "社教研学", "文创与商业"];

export default function Market() {
  const { apps, toggleApp, notify } = useWorkspace();
  const [category, setCategory] = useState("全部");
  const [keyword, setKeyword] = useState("");
  const [detail, setDetail] = useState<AppItem | null>(null);

  const filtered = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    return apps
      .filter((app) => (category === "全部" ? true : app.category === category))
      .filter((app) =>
        key
          ? [app.name, app.desc, app.publisher, ...app.capabilities]
              .join(" ")
              .toLowerCase()
              .includes(key)
          : true,
      );
  }, [apps, category, keyword]);

  const installedCount = apps.filter((app) => app.installed).length;
  const liveDetail = detail ? apps.find((app) => app.id === detail.id) || null : null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="App Market"
        title="应用市场"
        description="把底座的切片流、藏品映射与 RAG 能力，直接变成馆里能用的业务应用。一键启用，按角色分配权限。"
        actions={
          <button
            type="button"
            onClick={() => notify("开发者中心可查看接入文档与上架流程", "info")}
            className={ghostButton}
          >
            <i aria-hidden="true" className="ri-book-open-line text-base leading-none" />
            接入文档
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "已启用", value: `${installedCount} 款`, icon: "ri-checkbox-circle-line" },
          { label: "可安装应用", value: `${apps.length} 款`, icon: "ri-store-2-line" },
          { label: "本月接口调用", value: "32.2 万次", icon: "ri-pulse-line" },
          { label: "待升级", value: "2 款", icon: "ri-arrow-up-circle-line" },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-3 rounded-xl border border-foreground-950/15 bg-background-50 px-4 py-3"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
              <i aria-hidden="true" className={`${item.icon} text-sm leading-none`} />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] text-foreground-500">{item.label}</p>
              <p className="mt-0.5 truncate font-label text-sm text-foreground-950">{item.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded border border-foreground-950/15 bg-background-50 p-1">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`cursor-pointer whitespace-nowrap rounded px-3.5 py-1.5 text-xs transition-colors ${
                category === item
                  ? "bg-foreground-950 text-background-50"
                  : "text-foreground-600 hover:text-foreground-950"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64">
          <i
            aria-hidden="true"
            className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base leading-none text-foreground-400"
          />
          <input
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索应用或能力"
            aria-label="搜索应用"
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="ri-apps-2-line"
          title="没有匹配的应用"
          description="试试其他分类，或清空搜索关键词。"
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((app) => (
            <article
              key={app.id}
              className="flex flex-col rounded-xl border border-foreground-950/15 bg-background-50 p-4 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-foreground-950/10 bg-background-100 text-foreground-800">
                  <i aria-hidden="true" className={`${app.icon} text-lg leading-none`} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-heading text-sm text-foreground-950">
                      {app.name}
                    </h3>
                    {app.installed ? (
                      <span className="shrink-0 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary-700">
                        已启用
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-foreground-500">
                    {app.category} · v{app.version}
                  </p>
                </div>
              </div>

              <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-foreground-600">
                {app.desc}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {app.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className="rounded bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-600"
                  >
                    {cap}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-foreground-950/10 pt-3">
                <div className="min-w-0">
                  <p className="truncate font-label text-xs text-foreground-900">{app.price}</p>
                  <p className="truncate text-[11px] text-foreground-400">{app.publisher}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetail(app)}
                    aria-label={`查看 ${app.name} 详情`}
                    className={iconButton}
                  >
                    <i aria-hidden="true" className="ri-information-line text-sm leading-none" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleApp(app.id)}
                    className={
                      app.installed
                        ? "cursor-pointer whitespace-nowrap rounded-lg border border-foreground-950/15 bg-background-50 px-2.5 py-1.5 text-[12px] text-foreground-600 transition-colors hover:border-secondary-300 hover:text-secondary-700"
                        : `${primaryButton} px-2.5 py-1.5 text-[12px]`
                    }
                  >
                    {app.installed ? "停用" : "启用"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-dashed border-foreground-950/15 bg-background-50 px-4 py-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="font-heading text-sm text-foreground-950">
              应用由第三方厂商上架，馆方可按部门授权
            </p>
            <p className="mt-1 text-xs leading-relaxed text-foreground-500">
              第三方只能流式调用播放链接，无法下载原始高清母带；所有调用都记录在审计日志中。
            </p>
          </div>
          <button
            type="button"
            onClick={() => notify("权限分配演示：可在接入数据库后按部门与角色配置", "info")}
            className={`${ghostButton} shrink-0`}
          >
            <i aria-hidden="true" className="ri-shield-user-line text-base leading-none" />
            分配权限
          </button>
        </div>
      </div>

      <Modal
        open={Boolean(liveDetail)}
        title={liveDetail?.name ?? ""}
        description={
          liveDetail
            ? `${liveDetail.publisher} · v${liveDetail.version} · ${liveDetail.category}`
            : ""
        }
        onClose={() => setDetail(null)}
        footer={
          liveDetail ? (
            <>
              <button type="button" onClick={() => setDetail(null)} className={ghostButton}>
                关闭
              </button>
              <button
                type="button"
                onClick={() => toggleApp(liveDetail.id)}
                className={liveDetail.installed ? ghostButton : primaryButton}
              >
                {liveDetail.installed ? "停用此应用" : "启用此应用"}
              </button>
            </>
          ) : null
        }
      >
        {liveDetail ? (
          <div className="space-y-3.5">
            <p className="text-xs leading-relaxed text-foreground-700">{liveDetail.desc}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-background-100 px-3 py-2">
                <p className="text-[11px] text-foreground-500">订阅价格</p>
                <p className="mt-1 font-label text-xs text-foreground-900">{liveDetail.price}</p>
              </div>
              <div className="rounded-lg bg-background-100 px-3 py-2">
                <p className="text-[11px] text-foreground-500">调用量</p>
                <p className="mt-1 font-label text-xs text-foreground-900">
                  {liveDetail.calls || "尚未产生调用"}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[12px] text-foreground-500">调用的底座能力</p>
              <ul className="mt-2 space-y-1.5">
                {liveDetail.capabilities.map((cap) => (
                  <li
                    key={cap}
                    className="flex items-center gap-2 rounded-lg border border-foreground-950/10 px-2.5 py-1.5 text-[12px] text-foreground-700"
                  >
                    <i
                      aria-hidden="true"
                      className="ri-checkbox-circle-line text-sm leading-none text-primary-600"
                    />
                    {cap}
                  </li>
                ))}
              </ul>
            </div>
            <p className="rounded-lg border border-foreground-950/10 bg-background-100/70 px-3 py-2 text-[11px] leading-relaxed text-foreground-500">
              启用后应用会出现在左侧菜单中，馆员无需二次登录即可使用；第三方仅能获取流式播放地址。
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
