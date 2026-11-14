FROM node:24-alpine AS build
RUN npm install -g pnpm@12.17.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/package.json
RUN pnpm install --frozen-lockfile
COPY frontend/ ./frontend/
RUN pnpm build

FROM caddy:2-alpine
COPY frontend/Caddyfile frontend/static.caddy /etc/caddy/
COPY --from=build /app/frontend/dist /srv
EXPOSE 8080
