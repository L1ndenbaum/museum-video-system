# 本地验收记录

日期：2026-11-12（Asia/Shanghai）。范围为本机独立 `museum-video-local` Compose 项目，不代表生产环境验收。

## 已通过

| 层次 | 检查与证据 |
| --- | --- |
| Python | Python 3.12；Ruff lint/format、mypy strict；11 项 API 契约测试通过 |
| Go 网关 | gofmt、go vet、go test；代理路径/查询/签名 Host、请求 ID、错误信封、路由边界 |
| 前端 | Oxlint、Oxfmt、TypeScript、Vite 生产构建；无 peer dependency 冲突 |
| 契约生成 | 后端重复导出 OpenAPI、前端重复生成 DTO，产物完全一致 |
| Compose | local 与填入临时非生产值的 prod 模板通过 config 校验；各镜像构建成功 |
| 初始化 | PostgreSQL 迁移成功；RustFS 存储桶、CORS、版本控制初始化成功；运行服务健康 |
| 真实上传 | 经 Caddy → Go → RustFS，OPTIONS/PUT 成功、返回正确 CORS 和 VersionId |
| 并发确认 | PostgreSQL 下两个并发确认请求返回一致响应，列表只登记一个视频 |
| 版本固定 | 重放相同上传 URL 产生新版本；确认响应和数据库保存的原版本均不改变 |
| 签名约束 | 匿名对象读取、改变签名字节数的 PUT 均返回 403 |
| 浏览器 | 使用本机已有 Playwright/Chromium，验证 SDK 声明、`{ body }` 适配、浏览器跨域上传、确认与列表刷新；无页面运行异常 |
| 页面布局 | 检查桌面和 390px 移动页面，未出现水平溢出；小文件显示 KB |

桌面和移动截图保存在 `.local/desktop.png`、`.local/mobile.png`；工具日志和临时视频同样位于 `.local/`，均不进入 Git。
验收使用自行生成的一秒 MP4，未读取或导入旧 `data/` 视频资料。验收后停止本次项目的容器，保留命名卷与测试记录供继续开发。

## 当前未覆盖

- 大体积/弱网/断点续传压力测试，以及非 Chromium 浏览器的实机验收。
- 生产域名、TLS、真实身份权限、配额、备份和恢复。
- 视频可解码性校验、关键帧抽取、模型调用、标签分类、embedding 和检索；这些能力尚未实现。

Python 测试存在 Starlette 对旧 `httpx` 测试客户端的弃用提示，不影响当前结果；升级测试适配器时应按上游兼容情况处理。

## 原型页面迁移与 FSD 验收

同日新增前端页面迁移验收；后端接口未改动，因此本轮不重复运行后端测试。

- FSD 导入边界、Oxlint、Oxfmt、TypeScript（含浏览器测试代码）及 Vite 生产构建通过，依赖无 peer 冲突。
- OpenAPI 类型迁移到 `frontend/src/shared/api/schema.d.ts`，重新生成后的内容与迁移前一致。
- 八项浏览器用例分别通过：正式页面数据/错误边界、演示页面业务请求隔离、素材增删改与弹窗焦点、摘要确认和逐字稿、图谱布局与移动导航、知识点/片段/应用状态联动、上传确认失败重试，以及真实 RustFS 上传。
- 最终 Caddy 静态镜像验证了 16 个正式/演示深层路由，直接访问正常，图片资源加载正常，无页面运行异常。
- 图谱修复了知识单元与知识点重叠；摘要确认不会使当前素材跳转；弹窗支持 Esc 和关闭后的焦点恢复。
- 截图在 `.local/fsd-screenshots/`，包含首页、真实媒资库、演示概览、编目台、图谱和移动端知识体系。
- 验收临时使用的 CORS origin 已恢复为 `.env.local` 中的 `http://localhost:18080`；验收后停止开发预览和本项目容器，保留命名卷。

页面完整性与真实业务能力须区分：正式环境的 AI 编目、知识管理、图谱、应用市场和开放平台仍为空态；演示入口中的对应交互只修改内存状态。
