# 博物馆视频资料系统

面向「上传视频 → 提取关键帧 → 标签分类 → 多模态 embedding → 文本检索」的模块化单体。
支持注册登录、分片上传、后台视频分析、按文本搜索馆藏片段和定位播放。

## 当前能力

- Python **3.12**、FastAPI、Dishka；SQLAlchemy 异步 ORM、asyncpg、PostgreSQL，Alembic 管理迁移。
- Go 业务网关使用公开发布的 `stellarmesh-sdk/sdk/go/gateway v0.6.0`。
- React **19**、Vite、Tailwind CSS **4**、shadcn/ui、TanStack Query；普通 API 使用 `@stellarmesh/sdk@0.3.1`，问答流使用 Pydantic AI 和 AI SDK 7。
- RustFS **1.0.5** 私有存储桶、预签名分片直传、断点续传、合并校验与版本固定。
- 对象操作使用 PyPI `stellarmesh-objectstorage==0.1.0`，日志使用 `stellarmesh-logging==0.5.1`。
- OpenAPI 导出 + `openapi-typescript` DTO 生成；Ruff / mypy / Oxlint / Oxfmt。

## 本地启动

> 问答表（含 `museum_agent_stream_chunks`）已直接更新到 `0001_baseline`。已应用旧基线的开发库需要换用空库重新初始化，直接运行 `alembic upgrade head` 不会替换同版本的旧表。需要保留的资料请先备份。

需要 Docker Engine 与 Docker Compose。本地浏览器从前端 Caddy 的 18080 端口访问页面和同源 API。对象上传从 18081 直接进入业务网关，Vite 开发代理使用网关的 18000 端口。本地发布端口均绑定回环地址。

```sh
cp .env.local.example .env.local
docker compose --env-file .env.local up -d --build --wait
```

本地模板中的 `COMPOSE_FILE` 会自动加载 `compose.local.yaml`。从双 Caddy 配置升级时，请在已有的 `.env.local` 中同步 `COMPOSE_FILE=compose.yaml:compose.local.yaml` 和 `FRONTEND_HOST_PORT=18080`。首次启动前停止旧项目的 `edge` 容器，释放 18080、18081。

- 页面：<http://localhost:18080>
- 注册与登录：<http://localhost:18080/register>、<http://localhost:18080/login>
- 正式工作台：<http://localhost:18080/workbench>
- 交互演示：<http://localhost:18080/demo/workbench>（仅示例数据，刷新后重置）
- API 文档：<http://localhost:18080/api/docs>
- OpenAPI：<http://localhost:18080/api/openapi.json>
- 网关就绪检查：<http://localhost:18000/health/ready>
- DBX 选择 PostgreSQL，连接 `127.0.0.1:15432`，数据库名、用户名和密码使用 `.env.local` 中的 `POSTGRES_DB`、`POSTGRES_USER` 和 `POSTGRES_PASSWORD`。可用 `POSTGRES_HOST_PORT` 覆盖本地端口。

首次启动会创建 PostgreSQL 表和私有存储桶，配置版本控制与准确的 CORS origin。
无需构建代理时，`BUILD_HTTP_PROXY` 和 `BUILD_HTTPS_PROXY` 可留空或省略。使用宿主代理时，两项均可填 `http://host.docker.internal:9090`。构建使用 Docker 默认网络，代理需监听 Docker 网桥可达的地址。
本地视频上传走 `浏览器 → Go 网关 → RustFS`。生产的对象域名由系统 Caddy 转发到网关。
### 启用视频分析

在实际使用的 `.env.local` 或 `.env.prod` 填写北京地域百炼密钥 `MUSEUM_ANALYSIS_API_KEY`。将授权处理的画面、音频、相关文本和搜索词发送至该地域的百炼服务。模型分别为 `qwen3-asr-flash`、`qwen3-vl-plus`、`qwen3-vl-embedding`。后台和在线查询均需能访问 `MUSEUM_ANALYSIS_ENDPOINT`。本地无需 GPU，也无需开放 RustFS 给模型服务。

首次启动或更新镜像使用上方完整 Compose 命令。只更换密钥时执行 `docker compose --env-file .env.local up -d backend worker`。留空仍可上传，新旧已确认的视频任务均保存在 PostgreSQL，配置密钥并重建这两个容器后会自动处理积压视频并产生 API 用量。

在 **媒资库** 查看等待分析、分析中、失败原因和可检索状态。点击 **检索片段** 或在顶栏输入自然语言，结果展示时间、分类、标签、片段摘要和讲解转写。点击时间按钮即可从该位置播放。当前使用登录用户共享的馆藏读取范围。

打开工作台的 **AI 编目台** 即可进入馆藏问答。直接提问或描述要找的画面，展开检索步骤可查看并播放候选片段。问答 Agent 通过 Pydantic AI 的 AlibabaProvider 调用百炼，复用上述密钥和地域端点。默认问答模型为 `qwen3.8-flash`，可通过 `MUSEUM_QA_MODEL` 指定支持思考和工具调用的百炼模型。问题与检索到的片段资料会发送给该模型。模型可以直接回复、追问、检索或按段附上可播放的视频引用。首次提问建立私有会话，后续追问携带近期已完成的问答与引用摘要。页面实时显示回答草稿，可展开思考文本与检索过程。刷新或从会话历史重新打开后，可以继续追问，并点击原回答的引用播放片段。流式内容在数据库提交后发送。停止或中断后，刷新可恢复已提交的部分回答，未完成正文中的引用不可播放。[问答模型对照记录](docs/qa-model-evaluation.md)

```sh
# 停止服务，保留数据库与对象存储卷
docker compose --env-file .env.local down

# 使用一个小型 MP4 验证真实上传及并发确认；视频会保留在本地资料库
# 先设置 MUSEUM_SMOKE_USERNAME 与 MUSEUM_SMOKE_PASSWORD 为已有本地验收账号
python3 scripts/smoke_upload.py /absolute/path/to/sample.mp4
```

## 工程目录

```text
backend/              Python 服务、迁移和 API 契约测试
  src/museum/api/     路由装配、系统信息和健康检查
  src/museum/shared/  配置组装、HTTP 信封与错误处理、日志、数据库连接、对象存储
  src/museum/modules/ 账号、视频上传、片段分析与检索，各业务模块在 config.py 声明配置
gateway/              SDK 路由装配、S3 签名 Host 适配
frontend/             React 应用、生成的 API 类型与静态容器 Caddyfile
contracts/            导出的 OpenAPI JSON
deploy/caddy/         生产系统 Caddy 示例
docs/                 旧代码评估与架构边界
data/                 旧原型数据，仅本地保留，忽略 Git 和 Docker 构建
.local/               旧源代码归档、临时验收资料，不进入 Git
```

## 开发和检查

宿主开发工具：Python 3.12、uv、Node.js 24、pnpm 12.17.0、Go 1.26+。
依赖由 `uv.lock`、`pnpm-lock.yaml`、`go.sum` 固定；TypeScript 固定 5.9.3，以满足当前 `openapi-typescript` 的 peer dependency。

```sh
make install
make api                 # 从后端导出 OpenAPI，再生成前端 DTO
make check               # 初始工程全套检查；日常只运行受影响模块
make backend-check
make gateway-check
make frontend-check
```

调整 API 后提交 `contracts/openapi.json` 与 `frontend/src/shared/api/generated.ts`。可在 CI 使用 `make api && git diff --exit-code -- contracts frontend/src/shared/api/generated.ts` 防止契约漂移。

前端按 FSD 页面优先方式组织，UI 放在所属模块的 `ui/`；`pnpm check` 同时检查分层、切片隔离和公共入口。正式页面接真实上传/列表，其余能力显示空态；完整原型交互位于独立的 `/demo/` 入口。目录与浏览器测试说明见 [前端架构](docs/frontend.md)。

前端热更新：先启动 Compose，再将 `.env.local` 的 `MUSEUM_PUBLIC_ORIGIN` 改为 `http://localhost:5173`，执行 `docker compose --env-file .env.local run --rm storage-init` 更新桶 CORS，然后运行 `pnpm dev`。
Vite 把 `/api` 代理到本地网关 18000，上传继续使用预签名对象入口 18081。回到 Compose 页面时恢复 origin 并再次执行初始化命令。

## 账号与网关会话

注册使用用户名与密码，成功后进入登录页。账号保存在 PostgreSQL，密码使用 Argon2id。已登录用户共享当前资料库。登录、退出或会话过期后，前端重新确认当前身份。

网关默认从逗号分隔的 `GATEWAY_PUBLIC_PATHS` 注册精确匹配的公开 API，模板只开放注册和登录。其余 `/api/*`（含本地在线文档）需有效 Cookie。网关使用 Stellarmesh `sessionauth` 向 Redis 创建、查询或撤销随机会话 ID；每个账号最多 3 个会话，第 4 次登录淘汰最早创建的会话。有效期 `GATEWAY_SESSION_TTL=24h`，访问不会续期。Cookie 为 HttpOnly、SameSite=Lax，生产模板开启 Secure。网关就绪检查同时检查 Redis 和后端。健康探针和 RustFS 预签名传输保留各自的路径与认证方式。

Compose 按根环境文件的 `MUSEUM_ENVIRONMENT` 读取 `gateway/.env.local.example` 或 `gateway/.env.prod.example`。需要覆盖时复制为同目录的 `.env.local` 或 `.env.prod` 并修改（需 Compose 2.24+）。网关的监听地址、后端地址、Redis 地址、会话与白名单配置在此维护。根文件持有 Compose 和跨服务共用的对象地址、桶和上传上限，网关宿主映射端口默认 18000，可用根级 `GATEWAY_HOST_PORT` 覆盖。Redis 仅在 Compose 内部网络提供服务，命名卷保存会话数据。

## API 约定

普通 JSON API 使用 POST 和三字段信封；同时使用真实 HTTP 状态码。错误的 `data` 为 `null`，不返回内部异常详情。

```json
{"code":"SUCCESS","message":"操作成功","data":{}}
```

| 路径 | 用途 |
| --- | --- |
| `POST /api/v1/auth/register` | 注册，用户名忽略大小写，重复注册返回 409 |
| `POST /api/v1/auth/login` | 验证凭据并设置会话 Cookie |
| `POST /api/v1/auth/me` | 读取网关认证的当前账号 |
| `POST /api/v1/auth/logout` | 撤销当前会话并清除 Cookie |
| `POST /api/v1/system/info` | 读取系统能力和上传上限 |
| `POST /api/v1/uploads/multipart/start` | 按账号与幂等键创建或恢复任务，返回存储端已收到的分片编号 |
| `POST /api/v1/uploads/multipart/part` | 签发指定分片的 PUT URL |
| `POST /api/v1/uploads/multipart/complete` | 校验清单、合并、校验成品并幂等确认入库 |
| `POST /api/v1/uploads/multipart/abort` | 放弃本账号未完成的任务并释放分片 |
| `POST /api/v1/videos/list` | 分页列出已入库视频及处理状态 |
| `POST /api/v1/segments/search` | 按文本检索已发布版本的片段 |
| `POST /api/v1/qa/ask/stream` | 提交 `question`、`run_id` 和可选的 `session_id`，通过 `X-Session-Id` 返回会话标识，正文为 AI SDK UI Message Stream |
| `POST /api/v1/qa/sessions/list` | 按最近活动分页列出当前账号的会话 |
| `POST /api/v1/qa/sessions/history` | 按运行分页读取会话的 UIMessage 和运行状态 |
| `POST /api/v1/qa/runs/stop` | 停止指定会话中的运行 |
| `POST /api/v1/qa/sessions/delete` | 删除指定会话及所属运行、消息、暂存批次和检查点 |
| `POST /api/v1/segments/playback` | 读取给定片段的起止时间及版本化播放地址 |
| `POST /api/v1/analysis/retry` | 重试已失败的分析任务 |

OpenAPI、健康检查使用 GET；对象传输保留原生 S3 的 PUT / GET / HEAD / OPTIONS 和响应格式。
正式媒资页按 8 MiB 分片，最多同时上传 3 片，单文件默认上限 2 GiB。暂停或网络中断后可继续；刷新或重新打开页面后，在同一浏览器、同一账号下重选原文件，可在 7 天内跳过已收到的分片。如果只剩合并确认，点击重试即可。旧版单次 PUT 接口继续支持升级前的调用方。
预签名有效期通过 `MUSEUM_UPLOAD_EXPIRY_SECONDS` 配置，范围为 60～3600 秒，与对象存储 SDK 的发布版契约一致。

```ts
// entities/video/api/requests.ts
import type { ListVideosRequest, ListVideosResponse } from "@/shared/api/generated";
export const requestVideos = http.post<ListVideosRequest, ListVideosResponse>("/videos/list");

// 使用方
import * as videoApi from "@/entities/video";
const result = await videoApi.requestVideos({ body: { limit: 20, offset: 0 } });
```

项目的轻量适配器把 `{ body }` 解包给 SDK，在线上传输裸 DTO。成功响应由 SDK 按 `code === "SUCCESS"` 解包，避免使用 SDK 默认的数字成功码规则。

## 后端对象存储与日志

HTTP 服务通过 Dishka 在应用生命周期内打开、复用和关闭 Stellarmesh `AsyncClient`。SDK 分别配置内部存储端点和浏览器签名端点，负责签名、对象元数据与桶连通性检查。
桶创建、CORS 和版本控制属于 SDK 明确排除的管理能力，继续由独立 `storage-init` 命令使用 Boto3 管理 API 完成。原有对象键和已登记版本保持兼容。

HTTP 容器通过 `python -m museum` 启动，worker 通过 `python -m museum.modules.analysis.worker` 启动。初始化命令和 Alembic 使用相同 Formatter：

| 配置 | 行为 |
| --- | --- |
| `MUSEUM_LOG_FORMAT=pretty` | 本地模板使用可读日志。省略此变量时后端也使用此格式 |
| `MUSEUM_LOG_FORMAT=json` | 生产模板使用单行 JSON 日志 |
| `MUSEUM_LOG_LEVEL=INFO` | 应用日志级别，可选 DEBUG、INFO、WARNING、ERROR、CRITICAL |

日志包含 `service`、`environment`，HTTP 服务错误附带错误码、路由模板和合法请求 ID。凭据字段、签名地址字段由 SDK 脱敏；异常仅记录类型、cause 类型链和栈位置，不展开异常正文。消息正文不能拼接凭据或签名 URL，Formatter 不扫描任意文本。
访问日志由业务网关记录，Uvicorn 不重复输出带查询串的访问日志；应用 DEBUG 不开启 Boto/HTTP 客户端的签名诊断日志。

## 生产部署配置

仅有 `local` 和 `prod` 两种环境。生产复制 `.env.prod.example` 为 `.env.prod`，填写随机凭据和真实 HTTPS origin，使用同一个 `compose.yaml`；不叠加 `compose.local.yaml`。
外层系统 Caddy 参考 `deploy/caddy/system.Caddyfile.example`，只路由到网关 18000 和前端静态容器 18001。
对象域名单独指向同一个网关；Caddy 不认识后端或 RustFS 地址。

当前注册对外开放，登录账号均可使用资料库。部门、角色、单条视频权限及配额尚未划分。
存储桶不开放匿名读写，预签名 URL 本身是限时授权凭据；不应记录完整签名 URL。
初始化服务目前使用同一组 RustFS 凭据；接入真实用户前应将初始化管理凭据与受限运行凭据拆分。

详见 [架构与演进](docs/architecture.md)、[旧原型评估](docs/legacy-review.md)。
