ifeq ($(OS),Windows_NT)
SHELL := cmd.exe
endif

DC_DEV = docker compose -f docker-compose.yml -f docker-compose.dev.yml

.DEFAULT_GOAL := help
.PHONY: help setup dev dev-full down logs ps psql redis-cli migrate migration migrate-check migrate-down seed test lint clean backend format data-ephemeris data-catalog data-stars data-lightpollution data-all web-install web web-test web-build graph-seed graph-drafts wonder-run wonder-embed wonder-up
help:
	@echo Commands: setup dev dev-full down logs ps psql redis-cli migrate seed test lint clean

setup:
ifeq ($(OS),Windows_NT)
	@if not exist .env copy .env.example .env
else
	@test -f .env || cp .env.example .env
endif

data-ephemeris:
	$(DC_DEV) --profile app run --rm backend -m scripts.download_ephemeris

data-catalog:
	$(DC_DEV) --profile app run --rm backend -m scripts.import_openngc

data-stars:
	$(DC_DEV) --profile app run --rm backend -m scripts.import_bright_stars

data-lightpollution:
	$(DC_DEV) --profile app run --rm backend -m scripts.build_light_pollution_lookup

data-all: data-ephemeris data-catalog seed

dev: setup
	$(DC_DEV) up -d postgres redis

dev-full: setup
	$(DC_DEV) --profile app up --build

down:
	$(DC_DEV) --profile app down

graph-seed:
	$(DC_DEV) --profile app run --rm backend -m scripts.seed_graph

graph-drafts:
	$(DC_DEV) --profile app run --rm backend -m scripts.generate_node_drafts --limit 5

logs:
	$(DC_DEV) logs -f

ps:
	$(DC_DEV) ps

psql:
	$(DC_DEV) exec postgres sh -c "psql -U $$POSTGRES_USER -d $$POSTGRES_DB"

redis-cli:
	$(DC_DEV) exec redis redis-cli

migrate:
	$(DC_DEV) --profile app run --rm backend -m alembic upgrade head

migration:
	$(DC_DEV) --profile app run --rm backend -m alembic revision --autogenerate -m "$(m)"

migrate-check:
	$(DC_DEV) --profile app run --rm backend -m alembic check

migrate-down:
	$(DC_DEV) --profile app run --rm backend -m alembic downgrade -1

seed:
	$(DC_DEV) --profile app run --rm backend -m scripts.seed_meteor_showers

test:
	$(DC_DEV) --profile app run --rm backend -m pytest -p no:cacheprovider

web-install:
	cd frontend && npm install

web:
	cd frontend && npm run dev

web-test:
	cd frontend && npm run typecheck && npm test

web-build:
	cd frontend && npm run build

wonder-run:
	$(DC_DEV) --profile app run --rm backend -m scripts.run_daily_wonder

wonder-embed:
	$(DC_DEV) --profile app run --rm backend -m scripts.run_embed

wonder-up:
	$(DC_DEV) --profile app up --build worker beat

lint:
	cd backend && ruff check . && ruff format --check .

clean:
	$(DC_DEV) --profile app down -v

backend:  ## Build and run only the API (no worker/frontend yet)
	$(DC_DEV) --profile app up --build backend

format:  ## Auto-format backend code
	cd backend && ruff format .