import { useWorkspace } from "@/features/catalog-workspace";
import { PageHeader, Panel } from "@/shared/ui/primitives";
import { FeatureEmpty } from "@/shared/ui/feature-empty";
import DemoPage from "./demo-page";

function LivePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Developer Center"
        title="开发者中心"
        description="通过明确的 API 契约连接视频资料与业务应用。当前提供账号、视频上传与资料列表接口。"
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="API 密钥与应用授权">
          <FeatureEmpty
            title="开放平台授权尚未开放"
            description="当前未提供 API 密钥签发、OAuth 或第三方应用授权。"
            path="developer"
          />
        </Panel>
        <Panel title="接口响应约定">
          <p className="text-sm leading-7 text-foreground-600">
            普通 JSON 接口使用 POST。成功响应的 code 为 SUCCESS，错误响应使用对应 HTTP 状态码。
          </p>
          <pre className="mt-4 overflow-x-auto border border-foreground-950/10 bg-background-100 p-4 text-xs">
            {JSON.stringify({ code: "SUCCESS", message: "操作成功", data: {} }, null, 2)}
          </pre>
          <p className="mt-3 text-xs text-foreground-500">请求与响应类型由后端 OpenAPI 生成。</p>
        </Panel>
      </div>
      <Panel title="当前接口" subtitle="已接入单体后端的业务能力">
        <ul className="divide-y divide-foreground-950/10">
          {[
            { path: "/api/v1/auth/register", description: "注册账号" },
            { path: "/api/v1/auth/login", description: "验证密码并建立会话" },
            { path: "/api/v1/auth/me", description: "读取当前账号" },
            { path: "/api/v1/auth/logout", description: "退出当前会话" },
            { path: "/api/v1/system/info", description: "读取服务能力与上传上限" },
            { path: "/api/v1/uploads/multipart/start", description: "创建或恢复分片会话" },
            { path: "/api/v1/uploads/multipart/part", description: "签发分片上传地址" },
            { path: "/api/v1/uploads/multipart/abort", description: "放弃分片上传" },
            { path: "/api/v1/uploads/multipart/complete", description: "合并、校验对象并确认入库" },
            { path: "/api/v1/qa/ask/stream", description: "按馆藏片段回答问题并返回引用" },
            { path: "/api/v1/segments/search", description: "按文本检索已发布片段" },
            { path: "/api/v1/segments/playback", description: "获取片段时间和版本化播放地址" },
            { path: "/api/v1/analysis/retry", description: "重新提交失败的分析任务" },
            { path: "/api/v1/videos/list", description: "分页读取已入库视频" },
          ].map((item) => (
            <li key={item.path} className="flex flex-wrap items-center gap-3 py-3">
              <span className="border border-accent-300 bg-accent-50 px-2 py-1 font-label text-[11px] text-accent-900">
                POST
              </span>
              <code className="break-all text-xs">{item.path}</code>
              <span className="text-xs text-foreground-500 sm:ml-auto">{item.description}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
export default function Page() {
  return useWorkspace().mode === "demo" ? <DemoPage /> : <LivePage />;
}
