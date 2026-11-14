# 部署与网关规则

- 使用根目录 `compose.yaml` 和 local、prod 两套环境模板。本地叠加 `compose.local.yaml`。网关专用配置在 gateway/ 的同名模板维护，Compose 读取对应模板和可选的本地覆盖。实际凭据只写入未跟踪的环境文件。
- 生产系统入口配置示例位于 `deploy/caddy/`，只路由到业务网关和静态前端。本地 Compose 为前端容器挂载 `frontend/Caddyfile.local`，复用生产配置的 `static.caddy` 静态缓存与深链回退规则，代理同源 API，并将对象端口直接映射到网关。
- 网关通过发布版 Stellarmesh Go SDK 装配业务路由。转发预签名请求时保留签名 Host、路径与查询参数，避免记录完整签名 URL。媒体流由网关转发至 RustFS。
- 构建代理使用 `BUILD_HTTP_PROXY`、`BUILD_HTTPS_PROXY`。宿主别名映射位于公共 `build.extra_hosts`，镜像构建中的依赖下载可通过 `host.docker.internal` 访问宿主代理。运行时所需配置单独通过服务的 `environment` 声明。
