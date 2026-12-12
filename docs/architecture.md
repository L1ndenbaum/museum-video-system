# 架构与演进

## 部署边界

```mermaid
flowchart LR
    B[浏览器] --> C[系统 Caddy]
    C -->|页面域名 /api| G[Go 业务网关]
    C -->|静态页面| F[前端 Caddy 容器]
    C -->|对象域名| G
    G -->|会话认证| R[Redis]
    G -->|JSON API 与问答流| A[FastAPI 模块化单体]
    G -->|S3 签名请求| S[RustFS]
    A --> P[PostgreSQL + pgvector]
    W[分析 worker] -->|领取任务 / 提交片段| P
    W -->|原视频 / 预览| S
    W --> Q[阿里云百炼]
    A -->|文本向量与问答| Q
    A -->|签名 / HEAD| S
```

上图为生产部署。业务网关固定服务路由、请求体上限、错误信封和请求 ID，系统 Caddy 负责 HTTPS 与两个上游。
本地开发由前端 Caddy 在 18080 提供静态页面并将 `/api/*` 转到业务网关。18081 直接映射到网关，保留独立的预签名 origin，覆盖浏览器的上传预检与签名校验。
本地 Compose 将 PostgreSQL 的 5432 端口映射到宿主机回环地址，默认使用 15432。生产数据库、RustFS 和 Python 后端通过 Compose 内部网络访问。前端产物由 Caddy 直接提供。
Redis 保存网关会话。FastAPI 校验账号密码后，在登录响应中设置内部身份头。仅 FastAPI 上游配置响应 Hook，在登录或退出成功时创建或撤销会话；SDK 随后移除内部身份头。两个上游都通过请求头策略移除浏览器 Cookie 和传入的登录身份头。RustFS 上游单独指定预签名地址的 Host（含端口）。

## 后端组织

`modules/videos` 持有视频路由、DTO、ORM 模型和上传策略。`shared/storage` 持有 Stellarmesh 对象适配器和桶初始化命令。两者分别在自己的 `config.py` 声明配置，由 `shared/config/settings.py` 组装并读取既有 `MUSEUM_*` 环境变量。应用入口用 Dishka 将各组配置注入对应模块。
`shared/http` 统一响应信封与异常处理，`shared/logging` 管理结构化日志。`shared/db/db.py` 通过 SQLAlchemy 的异步引擎和 asyncpg 建立 PostgreSQL 连接。每个应用进程共享一个连接池，请求各自使用独立的 `AsyncSession`。模块拥有事务边界。Alembic 复用相同的引擎工厂，并在独立进程中释放连接池。
对象存储使用 PyPI 发布的 `stellarmesh-objectstorage==0.1.0` 异步客户端，启动时在应用事件循环中打开，生命周期结束时释放。`ObjectStorage` 报告对象元数据、对象缺失和存储故障。视频服务在确认上传时将对象缺失映射为 `UPLOAD_NOT_FOUND`，HTTP 层将存储故障映射为 `STORAGE_UNAVAILABLE`。
数据库迁移和存储初始化是显式的一次性 Compose 服务，不在每个 HTTP worker 启动时执行 DDL。
不引入只有一次转发的通用 repository/unit-of-work 框架；跨模块事务和复杂领域出现后再收敛接口。

## 上传不变量

1. 新上传使用 S3 Multipart。服务端按登录账号和客户端幂等键定位同一任务，生成独立对象键，固定每片 8 MiB；同一个创建请求可重复执行。历史单次 PUT 会话仍通过原接口确认。
2. 分片签名绑定对象键、上传 ID 和分片编号。Python SDK 0.1.0 的 `presign_part` 不签字节数，后端在合并前使用 ListParts 逐片核对实际大小及完整编号，从存储端取得 ETag 后交给 SDK 合并。对象类型在初始化时设定。临时签名 60～3600 秒，会话有效期 7 天。
3. 浏览器使用独立 HTTP SDK 客户端并发上传最多 3 片，对瞬时网络错误重试，同一编号重传覆盖该片。浏览器按账号保存幂等键、文件声明和分块 SHA-256 指纹。刷新后重选文件并校验全部内容，只发送 RustFS 未收到或尺寸不符的分片。所有分片已传完时可单独重试确认。
4. 对会话加数据库行锁，合并后 HEAD 核对成品大小、MIME 和版本，写入同一行的已入库状态与 VersionId。完成请求可重试；若存储端已合并而数据库未提交，按会话独占的对象键恢复确认。资料库仅展示已入库记录。后续读取需使用登记的 VersionId。
5. 暂停保留已传分片；放弃调用 AbortMultipartUpload。桶初始化保留既有生命周期规则，并为 `videos/multipart/` 增加 8 天后回收未合并分片的规则。该规则不删除成品和历史对象版本。

HEAD 核对存储元数据，视频可解码性仍需后续媒体分析验证。

## 视频分析与检索

FastAPI 和单并发 worker 使用同一镜像与 Dishka 依赖配置。入库事务同时写入 `museum_analysis_jobs`，唯一键为视频、源对象版本和流水线版本。缺少密钥时保留待处理状态。模型和采样方案的变化需要新流水线版本及相应的数据迁移。

worker 用短事务和 `SKIP LOCKED` 领取任务，定期续租。写检查点时校验当前租约。进程崩溃后允许重新领取，重试采用指数退避，最多尝试四次。失效租约不能发布结果。原文件按确认的版本下载，FFmpeg 生成带音轨的 H.264/AAC MP4 浏览器预览（无音轨时仅视频），RustFS 保存预览版本。worker 临时磁盘需容纳一个原视频及其预览。

Dishka 在每个进程的应用作用域管理百炼 AlibabaProvider。问答和编目使用 Pydantic AI Agent，ASR 通过同一 Provider 的类型化客户端区分空转写和缺失正文。片段与检索词的向量均由百炼原生多模态接口生成。离线模型调用的失败重试统一由 worker 调度。

片段以 30 秒划分，尾段按画面实际长度截断。每段最多取三张覆盖帧及第一处显著切镜，保存相对于预览时间轴的帧毫秒数。帧以 JPEG 送百炼，无需模型服务访问本地对象地址。存在音轨时按相同区间送 ASR，时间戳精度为片段级。视觉模型产生受控分类、自由标签及摘要，片段记录先提交，再将关键帧、摘要、标签和转写融合为 1024 维向量。重试复用已持久化的预览及片段结果。全部片段完成后统一发布。媒资列表按片段覆盖时长汇总视频主分类，按出现的片段数排序视频标签。

文本检索调用同一 embedding 模型，使用 PostgreSQL 的 `vector(1024)` 和余弦距离精确排序，限于已完成、仍与馆藏源版本匹配的任务。登录账户可在共享馆藏内读取；新素材的手动重试归上传者。播放器在点击后申请带版本号的短期 GET 签名，定位到服务端返回的起点，支持 HTTP Range。原视频单独保留。

## 可复现与验证

- 依赖锁文件与生成的 OpenAPI/DTO 一并提交；无本地路径依赖或 `replace ../stellarmesh-sdk`。
- Python 测试覆盖外部 API 合约，SQLite 仅用于轻量隔离；并发事务语义以真实 PostgreSQL 集成验收为准。
- Go 测试覆盖路由边界、错误信封、S3 路径/查询/Host；完整签名通过真实 RustFS 验证。
- `scripts/smoke_upload.py` 验证 CORS、PUT、VersionId、并发确认和列表，不读取或修改旧 `data/`。
- RustFS 选用核验时最新正式版本 [1.0.5](https://github.com/RustFS/RustFS/releases/tag/1.0.5)，不使用 preview 或 latest。

## 日志边界

使用 `stellarmesh-logging==0.5.1` 的标准库 Formatter。环境模板通过 `MUSEUM_LOG_FORMAT` 显式指定格式，本地为 `pretty`，生产为 `json`，统一写 stdout。
日志不引入远程采集服务，也不承担业务审计事务。网关访问日志用稳定路由名代替请求路径，未命中时记录 `unmatched`。后端记录应用事件、依赖故障和服务生命周期。

SDK 只按字段清洗，不扫描任意消息和异常字符串。项目 Handler 的过滤器复制 LogRecord，将异常转换为类型、cause 类型链和栈位置；生命周期错误在进入 Starlette 的预格式化消息边界前转换为安全通用异常。初始化和迁移命令在记录失败后以非零状态退出。
应用的 DEBUG 配置不下放给 Boto、HTTP 客户端或 SQL 诊断日志，避免请求头与参数进入消息正文。

## 馆藏问答

首次提问建立账号私有会话，后续请求携带 `session_id`。浏览器只提交问题、会话标识和本次生成的 UUIDv7 `run_id`。服务端先提交提问，再通过 `X-Session-Id` 响应头确认会话。重发相同问题和运行标识时，服务端返回已有会话并结束流，浏览器重新获取历史。已确认的失败允许用户用新标识重新提问。

| 表 | 用途 |
| --- | --- |
| `museum_agent_conversations` | 账号归属、标题和最近活动时间 |
| `museum_agent_runs` | 幂等标识、状态、超时和错误。提问的消息序号也是历史分页游标 |
| `museum_agent_messages` | 会话内按 `seq` 递增，每行 `payload` 存一条 Pydantic AI 的 `ModelRequest` 或 `ModelResponse` |
| `museum_agent_stream_chunks` | 按 `(run_id, seq)` 暂存已提交的 AI SDK 事件批次。每次运行从 1 开始编号 |
| `museum_agent_checkpoints` | 预留累计摘要。触发位置和已覆盖位置分别指向同一会话中的具体消息 |

同一会话最多有一次运行在执行。追加、停止和删除使用同一把会话行锁，等待模型时释放数据库连接。下一步模型开始响应时追加此前的工具调用与结果，在完成、异常或取消时保存剩余消息。原始消息在会话存续期间只追加，删除整个会话会同时清理检查点、暂存批次、消息和运行。

### 提交后发送

模型与 SDK 在独立协程中产生事件，通过无缓冲通道交给写入协程。正文、思考与工具参数增量从首条起最多等待 100 毫秒，累计达到 4 KiB 或遇到下一条非增量事件时提前提交。计时器只中断通道读取，供应商暂时没有新输出时也会提交已收到的增量。工具结果直接提交。每批事务提交后才能发送对应的 SSE 内容，写入失败则终止流。

成功时，原生消息、`completed` 和清理暂存批次在同一事务提交，随后才发送 `finish`。已提交但未送达的内容可在刷新后出现。进程崩溃时未提交的增量可能丢失，这些增量尚未发给前端。下一次读取历史或发起新问题时会把超过期限的运行标为中断，不自动重新执行工具或模型。

运行中、停止、失败或中断的回答可从历史响应的 `streamChunks` 恢复。浏览器使用 AI SDK 的 `readUIMessageStream` 回放已提交的前缀，按工具调用 ID 补齐检索结果。未完成的正文标明未经校验，不能通过正文引用播放片段，也不进入追问上下文。暂存批次随会话一起删除。

### 上下文与展示

`capture_run_conversation()` 和 `result.conversation` 提供裁剪前的完整记录。追问时从最近 12 次已完成的问答提取至多 16,000 个字符，将历史引用展开为片名、时间段和摘要。当前不自动生成压缩摘要。将来接入压缩时，`triggered_at_seq` 标记触发时最后一条消息，`covered_through_seq` 标记摘要包含的最后一条消息，后续原文从下一条接续。

Pydantic AI 的 `VercelAIEventStream` 输出 AI SDK UI Message Stream。浏览器通过 `DefaultChatTransport` 和 `useChat` 展示文本、思考和工具步骤。流结束或断开后，从服务端重新读取 `UIMessage`。已完成回答的历史投影使用 `VercelAIAdapter.dump_messages`，只显示用户原问题、思考、检索步骤以及通过校验的最终正文，过滤引用校验重试产生的反馈和废稿。

`search_segments` 返回包含来源序号、稳定的 `segment_id`、时间范围和片段资料的数组。相同检索词复用结果，不同查询按片段 ID 沿用首次分配的序号。模型可直接回答或用 `[片段 2](#source-2)` 引用本次检索结果。服务端校验来源，页面只在已确认的回答正文中将有效引用渲染为播放按钮。
