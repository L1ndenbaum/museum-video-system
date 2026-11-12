ENV_FILE ?= .env.local
LOCAL_COMPOSE = docker compose --env-file $(ENV_FILE) -f compose.yaml -f compose.local.yaml

.PHONY: install api check backend-check gateway-check frontend-check up down smoke

install:
	cd backend && uv sync --frozen
	pnpm install --frozen-lockfile
	cd gateway && go mod download

api:
	cd backend && uv run --frozen python -m museum.export_openapi ../contracts/openapi.json
	pnpm api:generate

backend-check:
	cd backend && uv run --frozen ruff check . && uv run --frozen ruff format --check .
	cd backend && uv run --frozen mypy && uv run --frozen pytest -q

gateway-check:
	cd gateway && test -z "$$(gofmt -l cmd internal)" && go vet ./... && go test ./...

frontend-check:
	pnpm check
	pnpm build

check: backend-check gateway-check frontend-check

up:
	$(LOCAL_COMPOSE) up -d --build --wait

down:
	$(LOCAL_COMPOSE) down

smoke:
	python3 scripts/smoke_upload.py $(VIDEO)
