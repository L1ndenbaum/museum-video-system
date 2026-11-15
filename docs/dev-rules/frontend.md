# 前端开发规则

- 使用 pnpm、React 19、Tailwind CSS 4，优先复用 shadcn/ui 和已有无障碍组件。通用操作图标从 `lucide-react` 具名导入；纯装饰图标设置 `aria-hidden`，仅含图标的交互控件提供可访问名称。
- 按 FSD 组织为 `app → pages → features → entities → shared`。UI 直接进所属切片的 `ui/`，项目省略 `widgets/`。跨切片通过公共入口访问，页面专用状态跟随页面。
- 用 `import type` 从 `@/shared/api/generated` 直接导入同名 DTO，修改接口从后端 OpenAPI 开始。业务 API 在所属实体的 `api/` 声明 `http.post<TRequest, TResponse>(url)`，调用方通过命名空间导入并传 `{ body }`。对象直传走独立客户端。
- 正式页面呈现接口数据、加载态、错误或空态。`/demo` 使用会话内的演示状态，不请求业务接口。保持两个入口的数据与缓存隔离。
- 格式与 lint 使用 Oxfmt 和 Oxlint，`pnpm check` 包含 FSD 边界和 TypeScript 检查。路由、交互和目录示例见 [前端架构](../frontend.md)。
- 页面颜色从主题语义中选择：背景与表面用 `background`、`muted`，文字用 `foreground`、`muted-foreground`，主操作用 `primary` 与 `primary-foreground`，分隔用 `border`，提示用 `notice`，固定深色区域用 `inverse` 与 `inverse-foreground`。明暗主题统一在样式入口取值，字号与控件大小继续使用 xs、sm 等尺寸。
