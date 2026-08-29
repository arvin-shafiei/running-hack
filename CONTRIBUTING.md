# Contributing to Stakes

Thanks for helping build Stakes. This repo is a deliberately **extensible
scaffold** — the goal is to add features without rewriting the core. Please read
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) first; it is the single source of
truth for how the pieces fit together.

## Running locally

Prerequisites: **Go 1.23+** and **Node 20+**.

```bash
# 1. One-time: copy the env templates
cp backend/.env.example  backend/.env
cp frontend/.env.example frontend/.env.local

# 2. Install frontend deps
make install            # (cd frontend && npm install)

# 3a. Run both together
make dev                # backend on :8080, frontend on :3000

# 3b. …or run them separately in two terminals
make backend            # Go API   -> http://localhost:8080  (health: /health)
make frontend           # Next.js   -> http://localhost:3000
```

Prefer containers? `make up` builds and runs the whole stack with Docker
(`docker compose up --build`); `make down` stops it.

Other targets: `make build` (build both), `make test` (backend `go test` +
frontend build). Run `make help` for the full list.

## Extend, don't break

The architecture is **hexagonal / ports-and-adapters** (see ARCHITECTURE.md §1).
Follow these rules so every change stays additive:

1. **Depend on interfaces, not concretions.** Domain and service code import
   ports (interfaces); concrete adapters (JSON store, clock, id-gen, auth) are
   wired in at the composition root only.
2. **Version the API.** The HTTP API is `/api/v1`. Add new behavior additively
   (e.g. `/api/v2`); never mutate or remove existing endpoints.
3. **Additive schemas.** New JSON/model fields are optional. Existing fields are
   never repurposed or removed.
4. **One composition root.** All dependency wiring lives in
   `backend/cmd/server/main.go` — nowhere else.
5. **Swapping the "database" = one new adapter.** Implement the `store.Store`
   interface; nothing else in the codebase should change.

Frontend equivalent: feature pages add their own route folder + colocated
components. Do **not** edit the shared app-shell, layout, or `globals.css`.

## Branch & PR conventions

- Never commit directly to `main`. Branch off `main`:
  - `feat/<short-name>` — new feature
  - `fix/<short-name>` — bug fix
  - `chore/<short-name>` / `docs/<short-name>` — tooling, docs, etc.
- Keep PRs small and focused on one change.
- Before opening a PR: `make test` must pass, and `go vet ./...` must be clean.
- Open the PR against `main`. CI (`.github/workflows/ci.yml`) runs the backend
  (`go vet` / `go build` / `go test`) and frontend (`npm ci` / `npm run build`)
  jobs and must be green before merge.
- Write a clear PR description; call out any change to the shared contract.

## Where the contract lives

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — domain model, storage ports,
services, the full HTTP API surface, permission model, and the frontend
contract. If a change affects the contract, update that document in the same PR.
