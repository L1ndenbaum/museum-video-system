# 前端页面与 FSD 边界

前端根据用户提供的 `../project-15843991` 原型落地，保留「藏知」品牌、宣纸底色、墨色侧栏、朱红强调色、档案式细边框，以及入口页和七个工作台模块。
原型目录保持只读；没有引入其 Firebase、Supabase、Stripe、旧版 Tailwind 或 CDN 图标依赖。

## 正式入口与演示入口

| 页面 | 正式路由 | 当前正式能力 |
| --- | --- | --- |
| 首页 | `/` | 品牌与模块导航，入口明确区分正式工作台和交互演示 |
| 概览 | `/workbench` | 真实视频总数、最近入库、各阶段开放状态 |
| 媒资库 | `/workbench/assets` | 分片上传、暂停、失败重试、跨刷新续传、分页列表、当前页文件名筛选 |
| AI 编目 | `/workbench/review` | Markdown 流式问答、历史回放、按需检索与片段播放 |
| 知识体系 | `/workbench/knowledge` | 知识域、知识点和数据集区域的空态 |
| 知识图谱 | `/workbench/graph` | 图谱区域空态 |
| 应用市场 | `/workbench/market` | 应用分类展示与未开放说明 |
| 开发者中心 | `/workbench/developer` | 账号、视频和系统 POST 接口与真实响应约定；密钥授权为空态 |

正式工作台需要登录。登录入口为 `/login`，注册入口为 `/register`，成功登录后返回原工作台深链。

相同路由加 `/demo` 前缀进入演示环境，例如 `/demo/workbench/review`。演示采用单独的 Router basename 和按需加载的数据 Provider；入口切换使用完整页面导航，清空内存状态和查询缓存。

- 正式页面不加载演示种子、不向缺失接口发出请求，也不在错误时降级为示例数据。
- 演示页面始终标明「示例数据、刷新后重置」，不请求业务 API、不上传对象、不调用模型。
- 演示支持素材增删改、摘要确认、逐字稿修正、标签选择、知识点创建和片段关联、图谱节点聚焦、应用启停及演示密钥操作。
- 演示播放器展示静态封面与可交互时间轴，不声称实际播放视频；导出入口明确说明未生成文件。
- 正式媒资列表按文件名筛选当前页；顶栏搜索和编目台对整个已发布馆藏做语义检索。

## 目录约定

采用 FSD 的页面优先方式，按项目约定省略 `widgets` 层。UI 放在所属模块的 `ui/`，没有顶层 `components/` 或跨页面私有组件导入。

```text
src/
├── app/
│   ├── app.tsx                 # 路由、懒加载、Provider 装配
│   ├── ui/                     # 工作台外壳、导航、异常边界
│   ├── providers/              # 演示装配入口
│   ├── demo/data/              # 原型种子，仅演示时加载
│   └── styles/                 # Tailwind 4 与设计 token
├── pages/
│   └── <页面>/
│       ├── index.ts            # 页面公共入口
│       ├── ui/                 # 页面、表单、面板等局部组件
│       └── model/              # 页面专属查询、上传状态或图谱布局
├── features/catalog-workspace/
│   ├── index.ts                # 工作台上下文与正式空态入口
│   ├── demo.ts                 # 独立演示公共入口
│   └── model/                  # 媒资、知识关联、应用三类演示状态与编排
├── entities/
│   ├── video/                  # 视频 API、编目视图类型与状态标记
│   ├── knowledge/              # 知识实体、状态与知识域元信息
│   ├── application/            # 应用与演示密钥视图类型
│   └── activity/               # 活动记录视图类型
└── shared/
    ├── api/                    # SDK 适配、生成的 OpenAPI 类型
    ├── ui/                     # shadcn Button、Radix 弹窗、通用展示组件
    └── lib/                    # 时间、文件大小、错误消息与样式合并
```

后端上传 DTO 由 OpenAPI 生成，上传结果使用 `VideoResponse`。原型的编目视图类型不代表已有后端契约；后续接入服务时需要显式映射，不能用虚构时长、标签或用户信息填充实际视频。

`pnpm check` 包含 FSD 导入边界检查，约束 `app → pages → features → entities → shared` 单向依赖、同层切片隔离和公共入口访问。命名公共入口（如 `demo.ts`）允许按需加载，`model/`、`ui/` 等私有路径不对外暴露。

参考：[FSD v2.1 页面优先说明](https://feature-sliced.design/docs/guides/migration/from-v2-0)。官方仍保留可选 Widgets 层，本项目选择不使用。

## 组件和静态资源

- Tailwind 4 使用 `app/styles/index.css` 中的设计 token，未保留 Tailwind 3 配置。
- 通用操作图标从 `lucide-react` 按名称导入，工作台顶栏与通用弹窗已使用 Lucide。原型页面及数据中的 `ri-*` 图标继续通过 `remixicon` 本地构建。图片从原型提供的 URL 保存到 `public/images/prototype/`；未成功获取的图片使用本地占位图，运行时不依赖原型平台。
- 通用弹窗和逐字稿抽屉使用 Radix Dialog，支持焦点锁定、Esc、焦点返回与滚动锁定。表单在打开或切换编辑对象时挂载，不通过 effect 反复覆盖输入。
- 图谱按子节点数量分配纵向空间，画布使用固定可读尺寸和容器滚动；不再把知识点放到知识单元的同一位置。
- 审校页固定当前素材，确认摘要导致状态变化时不会自动切到下一条视频。

## 验证与继续开发

```sh
pnpm check
pnpm build
pnpm --filter @museum/frontend test:e2e
```

浏览器首次使用需要安装 Chromium：`pnpm --filter @museum/frontend exec playwright install chromium`。
常规浏览器测试独立模拟正式 API，演示测试禁止业务 API 请求。真实上传测试默认跳过；启动本地 Compose 后，将桶 CORS 临时设为开发入口再执行：

```sh
MUSEUM_PUBLIC_ORIGIN=http://localhost:5173 docker compose --env-file .env.local run --rm storage-init
# 已设置 MUSEUM_SMOKE_USERNAME 和 MUSEUM_SMOKE_PASSWORD
MUSEUM_E2E_VIDEO=/absolute/path/to/sample.mp4 pnpm --filter @museum/frontend test:e2e
docker compose --env-file .env.local run --rm storage-init
```

测试结果位于根目录 `.local/playwright-results/`，不进入 Git。API 修改后运行 `make api`，生成文件位于 `frontend/src/shared/api/generated.ts`。

在独立 Compose 测试环境中验证注册、登录、退出和三会话上限，可执行 `MUSEUM_AUTH_E2E_ORIGIN=http://localhost:18080 pnpm --filter @museum/frontend test:e2e account.spec.ts`。用例创建独立账号，由该测试环境一并回收。

分片中断与刷新恢复的真实浏览器用例使用独立项目验证，入口由 `MUSEUM_MULTIPART_E2E_ORIGIN` 指定。运行 `pnpm --filter @museum/frontend test:e2e multipart.spec.ts` 会创建临时账号与一条两片视频记录。测试在第二片注入可重试故障，核对首次已成功的分片在刷新后没有重复发送。
