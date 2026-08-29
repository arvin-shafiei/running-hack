# Stakes — root convenience targets. These delegate to backend/frontend tooling.
# Run `make help` for a list.

.PHONY: help dev backend frontend install build test up down

help:
	@echo "Stakes — make targets:"
	@echo "  make dev        Run backend + frontend together (local, via scripts/dev.sh)"
	@echo "  make backend    Run the Go backend only  (backend/ make run)"
	@echo "  make frontend   Run the Next.js frontend only (frontend/ npm run dev)"
	@echo "  make install    Install frontend dependencies"
	@echo "  make build      Build backend (go build) + frontend (next build)"
	@echo "  make test       Run backend go tests + frontend build"
	@echo "  make up         Start the full stack in Docker (compose up --build)"
	@echo "  make down       Stop the Docker stack"

# --- Local dev (no Docker) ---
dev:
	./scripts/dev.sh

backend:
	cd backend && make run

frontend:
	cd frontend && npm run dev

install:
	cd frontend && npm install

# --- Build & test ---
build:
	cd backend && go build ./...
	cd frontend && npm run build

test:
	cd backend && go test ./...
	cd frontend && npm run build

# --- Docker ---
up:
	docker compose up --build

down:
	docker compose down
