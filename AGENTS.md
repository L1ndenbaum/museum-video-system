# 博物馆视频资料系统

## 按任务读取

| 本次触及的内容 | 开发规则 |
| --- | --- |
| Python 模块、数据库、HTTP API、日志或对象存储 | [后端](docs/dev-rules/backend.md) |
| 表结构、ORM 映射、数据库事务或 Alembic 迁移 | [数据库](docs/dev-rules/database.md) |
| React 页面、组件、状态或生成的 DTO | [前端](docs/dev-rules/frontend.md) |
| 判断是否补测、编写、修改或运行测试 | [测试](docs/dev-rules/testing.md) |
| 网关、Caddy、Docker 构建或环境变量 | [部署与网关](docs/dev-rules/deployment.md) |

跨层变更按实际影响读取对应规则。启动命令见 [README](README.md)，服务关系和上传链路见 [架构说明](docs/architecture.md)。

## 协作约定

- 先从代码、配置和相关文档核对前提。发现更稳妥的做法或维护风险，指出具体影响。只有缺失信息会实质改变目标、外部契约、授权范围或难以回退的结果时才询问，其余采用合理假设继续。
- 在流程关键处用简体中文注释非显然的约束、架构取舍和历史兼容原因。
- 按可独立审核的改动单元提交 Git。使用中文 Conventional Commit，正文交代涉及的行为和原因。
