# 架构与演进

## 部署边界

```mermaid
flowchart LR
    B[浏览器] --> C[系统 Caddy]
    C -->|页面域名 /api| G[Go 业务网关]
    C -->|静态页面| F[前端 Caddy 容器]
    C -->|对象域名| G
    G -->|会话认证| R[Redis]
    G -->|JSON API| A[FastAPI 模块化单体]
    G -->|S3 签名请求| S[RustFS]
    A --> P[PostgreSQL]
    A -->|签名 / HEAD| S
```

上图为生产部署。业务网关固定服务路由、请求体上限、错误信封和请求 ID，系统 Caddy 负责 HTTPS 与两个上游。
本地开发由前端 Caddy 在 18080 提供静态页面并将 `/api/*` 转到业务网关。18081 直接映射到网关，保留独立的预签名 origin，覆盖浏览器的上传预检与签名校验。
RustFS、数据库、Python 后端没有宿主发布端口。前端产物是纯静态文件，不依赖 Node 服务器。
Redis 保存网关会话。账号密码校验在后端完成，SDK 会话 ID 由网关签发，经 HttpOnly Cookie 返回。网关动态覆盖转发身份头；浏览器的会话 Cookie 不传给上游。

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

## 演进方向

参考用户提供的「视频RAG开源方案」对话，其产品方向包括 API 优先的模型调用、时间戳片段、标签与向量检索。模型名称、价格、额度和规格在真正接入时重新核对官方资料，不把历史对话当作当前接口契约。

建议依次推进：

1. 资源授权：在已有账号和会话认证基础上增加馆藏归属、资源读取范围和配额。
2. 持久任务：先在同一后端代码库增加独立 worker 进程；数据库任务表/outbox、幂等键、重试次数、租约与失败状态。不要使用 FastAPI BackgroundTasks 承担长视频处理。
3. 媒体阶段：校验、片段切分、场景帧与覆盖帧；存储视频版本、片段起止毫秒和每帧时间戳。
4. 理解阶段：生成式 VL API 输出摘要、标签和受控分类；Pydantic 校验结构，保留模型配置与证据关联。ASR/OCR 按业务需要接入。
5. 索引阶段：多模态 embedding API 编码片段；独立维护 embedding 模型、维度、归一化、预处理/分段版本。查询文字使用相同模型与配置。
6. 检索阶段：按视频权限过滤的向量检索，返回时间片段；按实际规模决定 PostgreSQL pgvector 或 Milvus，再评测混合召回与 rerank。

生成式 VL 与 embedding 是两种端口。前者输出可校验的业务内容；后者输出向量，不能承担自由生成标签的职责。
暂不定义空模型接口或返回假检索结果；第一条真实任务接入时再按实际服务协议落地端口。

## 可复现与验证

- 依赖锁文件与生成的 OpenAPI/DTO 一并提交；无本地路径依赖或 `replace ../stellarmesh-sdk`。
- Python 测试覆盖外部 API 合约，SQLite 仅用于轻量隔离；并发事务语义以真实 PostgreSQL 集成验收为准。
- Go 测试覆盖路由边界、错误信封、S3 路径/查询/Host；完整签名通过真实 RustFS 验证。
- `scripts/smoke_upload.py` 验证 CORS、PUT、VersionId、并发确认和列表，不读取或修改旧 `data/`。
- RustFS 选用核验时最新正式版本 [1.0.5](https://github.com/RustFS/RustFS/releases/tag/1.0.5)，不使用 preview 或 latest。

## 日志边界

使用 `stellarmesh-logging==0.5.1` 的标准库 Formatter。环境模板通过 `MUSEUM_LOG_FORMAT` 显式指定格式，本地为 `pretty`，生产为 `json`，统一写 stdout。
日志不引入远程采集服务，也不承担业务审计事务。HTTP 访问事件沿用网关日志；后端记录应用事件、依赖故障和服务生命周期。

SDK 只按字段清洗，不扫描任意消息和异常字符串。项目 Handler 的过滤器复制 LogRecord，将异常转换为类型、cause 类型链和栈位置；生命周期错误在进入 Starlette 的预格式化消息边界前转换为安全通用异常。初始化和迁移命令在记录失败后以非零状态退出。
应用的 DEBUG 配置不下放给 Boto、HTTP 客户端或 SQL 诊断日志，避免请求头与参数进入消息正文。
