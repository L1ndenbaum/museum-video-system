FROM postgres:18-alpine AS build
# 与现有数据卷使用同一 PostgreSQL/Alpine 基座和排序规则。
RUN apk add --no-cache build-base git && \
    git clone --depth 1 --branch v0.8.7 https://github.com/pgvector/pgvector.git /tmp/vector && \
    make -C /tmp/vector OPTFLAGS="" with_llvm=no && \
    make -C /tmp/vector install with_llvm=no DESTDIR=/extension

FROM postgres:18-alpine
COPY --from=build /extension/ /
