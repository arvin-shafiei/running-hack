# Stakes — challenge your friends, stake the pot 🏃💪

Stakes is a web app for **friendly fitness wagers**. Rally your friends into a
challenge (a mile run, a push-up contest, anything), everyone stakes some money
into a shared pot, compete, verify the results, and the winner takes the pot.
Jump into a friend's private lobby with a code, or drop into a **random public
lobby** and race strangers.

> Status: **scaffold**. This repo is a working, extensible base — not a finished
> product. It is deliberately built so you can **extend, extend, extend** without
> rewriting the core. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## What's in the box

| Layer      | Tech                              | Location    |
| ---------- | --------------------------------- | ----------- |
| Frontend   | Next.js (App Router, TS, Tailwind) | `frontend/` |
| Backend    | Go (net/http, std-lib first)      | `backend/`  |
| "Database" | Local JSON files (swappable)      | `backend/data/` |
| Deploy     | Railway (backend) + Vercel/Railway (frontend) | `backend/railway.json`, `frontend/` |

The **frontend** is designed with the [`impeccable`](https://skills.sh/pbakaus/impeccable)
design skill for a polished, accessible, dark-first UI.

## Core concepts

- **Challenge** — a *definition* of an activity (push-ups, 1-mile run, plank hold).
- **Lobby** — an *instance* where people compete on a challenge and stake money.
- **Stake / Pot** — everyone puts in the same amount; the pot pays out to the winner.
- **Membership** — a user's seat in a lobby, with their submitted result.
- **Verification** — a request to prove a result (browser motion-tracking, video,
  photo, or peer vote) before the pot is released.
- **Permissions** — role-based (global roles + per-lobby owner/member) enforced in
  middleware and services.

## The "browser model" tracking

Challenges can be tracked in the browser (e.g. a pose/motion model counting
push-up reps, or geolocation for a run). The scaffold ships the **contract and
UI seam** for this (`trackingMode: "browser_model"`), with a pluggable
`Tracker` interface on the frontend so a real model can be dropped in later
without touching the rest of the app.

## Quick start

```bash
# 1. Backend (Go) — serves the API + JSON store on :8080
cd backend
cp .env.example .env
make run            # or: go run ./cmd/server

# 2. Frontend (Next.js) — on :3000
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Then open http://localhost:3000.

## Repo layout

```
running-hack/
├── backend/            # Go API + JSON store (hexagonal / ports & adapters)
│   ├── cmd/server/     # composition root (main.go)
│   ├── internal/
│   │   ├── domain/     # entities + business rules (no I/O)
│   │   ├── store/      # storage PORT (interfaces) + JSON ADAPTER
│   │   ├── service/    # use-cases (depend on interfaces only)
│   │   ├── httpapi/    # HTTP handlers, router, middleware (auth, perms)
│   │   └── platform/   # clock, id-gen, config — swappable infra
│   ├── data/           # JSON "database" (gitignored) + seed/
│   └── railway.json    # Railway deploy config
├── frontend/           # Next.js app (impeccable design system)
│   ├── app/            # routes (App Router)
│   ├── components/     # shared UI
│   ├── lib/            # typed API client, trackers, utils
│   └── .env.example
└── docs/
    └── ARCHITECTURE.md # the shared contract every part builds against
```

## Extend, don't break

This scaffold follows a few rules so new features are **additive**:

1. **Ports & adapters** — domain/services depend on interfaces, never concretions.
   Swap JSON for Postgres by writing one new adapter; nothing else changes.
2. **Versioned API** (`/api/v1`) — add `/v2` alongside, never mutate `v1`.
3. **Additive schemas** — new JSON fields are optional; never repurpose old ones.
4. **One composition root** — all wiring happens in `cmd/server/main.go`.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full contract.
