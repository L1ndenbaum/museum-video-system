# 后端开发规则

- 使用 Python 3.12、FastAPI、Dishka。业务切片放在 `backend/src/museum/modules/<模块>/`，路由、DTO、服务和 ORM 模型与所属业务放在一起。
- 模块从自己的 `routes.py` 导出 `router`，在 `museum/api/router.py` 显式挂载。根路由统一管理 `/api/v1` 前缀和错误响应声明；`create_app()` 单独挂载 `/health`，供部署探针调用。
- 模块在自己的 `config.py` 声明配置类型、默认值和约束。`shared/config/settings.py` 组装配置并处理跨模块校验。入口读取环境变量，Dishka 注入模块实际使用的配置类型。变更配置时核对已有 `MUSEUM_*` 名称、两套模板和 Compose 的传入值。
- 异步 SQLAlchemy 使用 asyncpg 连接 PostgreSQL。`shared/db` 提供应用级引擎和请求级 `AsyncSession`。并发任务各用独立会话，事务边界由业务操作决定。表结构变更通过 Alembic 显式迁移，新增模型需纳入迁移元数据。
- 普通 JSON 接口优先 POST。路由用 `success_response` 返回数据，将同一个 `ApiEnvelope[DTO]` 传给路由与响应函数的 `response_model`，分别用于 OpenAPI 和输出校验。成功码默认为 `SUCCESS`。异常处理器用 `error_response` 返回业务错误码与对应的 HTTP 状态。对外接口变更后运行 `make api`，同时提交 OpenAPI 和生成的前端类型。
- 对象操作使用已发布的 Stellarmesh 异步 SDK。分片签名绑定上传 ID 与编号，合并前以存储端编号、尺寸与 ETag 校验清单，合并后校验成品并固定版本。后续处理读取已确认的版本。桶初始化和 CORS 通过独立的 `storage-init` 入口管理。
- 使用 `shared/logging` 配置的日志。请求失败记录错误码、路由模板和请求 ID。凭据、签名 URL 及底层异常正文不得进入消息文本。
- Python 格式与静态检查使用 Ruff 和严格模式 mypy，依赖与 `backend/uv.lock` 一起维护。
- 项目表名统一使用 `museum_` 前缀。问答表由应用事务维护归属：先按账号锁会话，再修改轮次和消息；调用模型或等待 SSE 时释放数据库连接。
