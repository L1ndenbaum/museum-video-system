import { useState } from "react";
import type { ApiKey } from "@/features/catalog-workspace";
import { useWorkspace } from "@/features/catalog-workspace";
import {
  Modal,
  PageHeader,
  Panel,
  dangerButton,
  ghostButton,
  iconButton,
  primaryButton,
} from "@/shared/ui/primitives";
import { TierPill } from "@/entities/video";
import { maskKey } from "@/shared/lib/format";

const endpoints = [
  { method: "GET", path: "/v1/slices", desc: "按知识点或标签查询影像切片", quota: "12.4 万" },
  {
    method: "GET",
    path: "/v1/stream/{slice_id}",
    desc: "获取带鉴权的流式播放地址",
    quota: "18.6 万",
  },
  {
    method: "GET",
    path: "/v1/knowledge-points/{id}",
    desc: "读取知识点定义、标签与多模态证据",
    quota: "4.1 万",
  },
  { method: "POST", path: "/v1/qa", desc: "基于知识库的 RAG 问答", quota: "3.2 万" },
  { method: "GET", path: "/v1/graph/nodes", desc: "拉取知识图谱节点与关系", quota: "1.2 万" },
  { method: "POST", path: "/v1/oauth/token", desc: "第三方应用免登凭证换取", quota: "8,640" },
];

const methodTone: Record<string, string> = {
  GET: "border-primary-200 bg-primary-50 text-primary-700",
  POST: "border-accent-300 bg-accent-50 text-accent-900",
};

export default function Developer() {
  const { apiKeys, apps, regenerateKey, notify } = useWorkspace();
  const [revealed, setRevealed] = useState<string[]>([]);
  const [regenerating, setRegenerating] = useState<ApiKey | null>(null);

  const toggleReveal = (id: string) => {
    setRevealed((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      notify("密钥已复制到剪贴板");
    } catch {
      notify("浏览器未授权剪贴板，请手动选择复制", "error");
    }
  };

  const myApps = apps.filter((app) => app.publisher !== "藏知官方").slice(0, 2);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Developer Center"
        title="开发者中心"
        description="把底座的知识点、切片流与 RAG 能力接入你自己的应用。密钥即调用凭证，请勿写入前端代码。"
        actions={
          <button
            type="button"
            onClick={() => notify("沙箱环境需要连接后端后开通", "info")}
            className={ghostButton}
          >
            <i aria-hidden="true" className="ri-terminal-box-line text-base leading-none" />
            API 沙箱
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="API 密钥"
          subtitle="每个密钥可绑定一个应用，按范围授权"
          action={
            <button
              type="button"
              onClick={() => notify("演示环境最多创建 2 个密钥", "info")}
              className="cursor-pointer whitespace-nowrap text-xs text-primary-700 hover:text-primary-800"
            >
              + 新建密钥
            </button>
          }
          bodyClassName="p-0 md:p-0"
        >
          <ul className="divide-y divide-foreground-950/10">
            {apiKeys.map((item) => {
              const visible = revealed.includes(item.id);
              return (
                <li key={item.id} className="px-4 py-3.5 md:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-foreground-900">{item.name}</p>
                    <span className="rounded border border-foreground-950/15 bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-600">
                      {item.scope}
                    </span>
                    <span className="ml-auto font-label text-[11px] text-foreground-400">
                      创建于 {item.createdAt}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-foreground-950/15 bg-background-100 px-2.5 py-2 font-mono text-[12px] text-foreground-700">
                      {visible ? item.key : maskKey(item.key)}
                    </code>
                    <button
                      type="button"
                      onClick={() => toggleReveal(item.id)}
                      aria-label={visible ? "隐藏密钥" : "显示密钥"}
                      title={visible ? "隐藏" : "显示"}
                      className={iconButton}
                    >
                      <i
                        aria-hidden="true"
                        className={`${visible ? "ri-eye-off-line" : "ri-eye-line"} text-sm leading-none`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => copyKey(item.key)}
                      aria-label="复制密钥"
                      title="复制"
                      className={iconButton}
                    >
                      <i aria-hidden="true" className="ri-file-copy-line text-sm leading-none" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegenerating(item)}
                      aria-label="重新生成密钥"
                      title="重新生成"
                      className={`${iconButton} hover:border-secondary-300 hover:text-secondary-700`}
                    >
                      <i aria-hidden="true" className="ri-refresh-line text-sm leading-none" />
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-foreground-400">累计调用 {item.calls} 次</p>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-foreground-950/10 bg-background-100/60 px-4 py-2.5 text-[11px] leading-relaxed text-foreground-500 md:px-5">
            这里展示的 demo_ 密钥均为演示值，不具有 API 访问权限；可体验显示、复制与重置交互。
          </div>
        </Panel>

        <Panel title="能力与鉴权说明" subtitle="以下为规划中的开放平台能力，尚未接入实际鉴权服务">
          <ul className="space-y-2.5">
            {[
              {
                icon: "ri-shield-keyhole-line",
                title: "统一身份",
                desc: "馆员一次登录，进入第三方应用无需二次登录。",
              },
              {
                icon: "ri-play-circle-line",
                title: "流式播放",
                desc: "只下发带时效的播放地址，原始母带不出域。",
              },
              {
                icon: "ri-speed-up-line",
                title: "限流与审计",
                desc: "默认 60 次／分钟，超限返回 429，全程留痕。",
              },
              {
                icon: "ri-code-s-slash-line",
                title: "组件 SDK",
                desc: "支持微前端方式嵌入工作台左侧菜单。",
              },
            ].map((item) => (
              <li
                key={item.title}
                className="flex gap-2.5 rounded-lg border border-foreground-950/10 px-3 py-2.5"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary-50 text-primary-700">
                  <i aria-hidden="true" className={`${item.icon} text-xs leading-none`} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-foreground-900">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-foreground-500">
                    {item.desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel
        title="开放接口"
        subtitle="六类标准能力，覆盖切片、播放、档案、问答与鉴权"
        bodyClassName="p-0 md:p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-foreground-950/10 text-[12px] text-foreground-500">
                <th className="px-4 py-2.5 font-normal md:px-5">方法</th>
                <th className="px-3 py-2.5 font-normal">路径</th>
                <th className="px-3 py-2.5 font-normal">说明</th>
                <th className="px-4 py-2.5 text-right font-normal md:px-5">近 30 天调用</th>
              </tr>
            </thead>
            <tbody>
              {endpoints.map((item) => (
                <tr
                  key={item.path}
                  className="border-b border-foreground-950/10 last:border-0 hover:bg-background-100/60"
                >
                  <td className="px-4 py-2.5 md:px-5">
                    <span
                      className={`inline-flex rounded border px-1.5 py-0.5 font-label text-[11px] ${methodTone[item.method]}`}
                    >
                      {item.method}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[12px] text-foreground-800">
                    {item.path}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-foreground-600">{item.desc}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-label text-[12px] text-foreground-500 md:px-5">
                    {item.quota}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.15fr]">
        <Panel title="我上架的应用" subtitle="版本审核与灰度状态" bodyClassName="p-0 md:p-0">
          <ul className="divide-y divide-foreground-950/10">
            {myApps.map((app, index) => (
              <li key={app.id} className="flex items-center gap-3 px-4 py-3 md:px-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background-100 text-foreground-700">
                  <i aria-hidden="true" className={`${app.icon} text-base leading-none`} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground-900">{app.name}</p>
                  <p className="mt-0.5 text-[11px] text-foreground-500">
                    v{app.version} · {app.price}
                  </p>
                </div>
                <span
                  className={`whitespace-nowrap rounded border px-2 py-0.5 text-[11px] ${
                    index === 0
                      ? "border-accent-300 bg-accent-50 text-accent-900"
                      : "border-primary-200 bg-primary-50 text-primary-700"
                  }`}
                >
                  {index === 0 ? "审核中" : "已上架"}
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-foreground-950/10 px-4 py-3 md:px-5">
            <button
              type="button"
              onClick={() => notify("上架申请需要接入后端与开发者资质审核", "info")}
              className={`${ghostButton} w-full`}
            >
              <i aria-hidden="true" className="ri-upload-2-line text-base leading-none" />
              提交新版本
            </button>
          </div>
        </Panel>

        <Panel title="调用审计" subtitle="最近的应用调用记录">
          <ul className="space-y-2.5">
            {[
              { app: "展柜微导览", path: "/v1/stream/SL-0391", time: "刚刚", status: 200 },
              { app: "短视频一键混剪", path: "/v1/slices?tag=工艺", time: "3 分钟前", status: 200 },
              { app: "数字人讲解员", path: "/v1/qa", time: "8 分钟前", status: 200 },
              { app: "纹样灵感检索", path: "/v1/graph/nodes", time: "12 分钟前", status: 429 },
            ].map((item) => (
              <li
                key={`${item.app}-${item.time}`}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-foreground-950/10 px-3 py-2"
              >
                <span className="text-[12px] text-foreground-800">{item.app}</span>
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground-500">
                  {item.path}
                </code>
                <span
                  className={`font-label text-[11px] ${item.status === 200 ? "text-primary-700" : "text-secondary-700"}`}
                >
                  {item.status}
                </span>
                <span className="whitespace-nowrap text-[11px] text-foreground-400">
                  {item.time}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-background-100 px-3 py-2">
            <TierPill tier="research" />
            <p className="text-[11px] leading-relaxed text-foreground-500">
              研究级素材的调用需要额外授权，第三方应用默认不可访问。
            </p>
          </div>
        </Panel>
      </div>

      <Modal
        open={Boolean(regenerating)}
        title="重新生成密钥？"
        description="旧密钥会立即失效，已经使用旧密钥的应用需要更新配置。"
        onClose={() => setRegenerating(null)}
        footer={
          <>
            <button type="button" onClick={() => setRegenerating(null)} className={ghostButton}>
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                if (regenerating) regenerateKey(regenerating.id);
                setRegenerating(null);
              }}
              className={dangerButton}
            >
              确认重新生成
            </button>
          </>
        }
      >
        {regenerating ? (
          <div className="rounded-lg border border-foreground-950/15 bg-background-100 px-3.5 py-3">
            <p className="text-sm text-foreground-900">{regenerating.name}</p>
            <p className="mt-1 text-[12px] text-foreground-500">{regenerating.scope}</p>
          </div>
        ) : null}
      </Modal>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-foreground-950/15 bg-background-50 px-4 py-3">
        <p className="text-xs text-foreground-500">需要完整的接口文档与 SDK 示例？</p>
        <button
          type="button"
          onClick={() => notify("文档站点将在接入后端后开放", "info")}
          className={primaryButton}
        >
          <i aria-hidden="true" className="ri-book-open-line text-base leading-none" />
          查看文档
        </button>
      </div>
    </div>
  );
}
