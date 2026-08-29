# Architecture & Shared Contract

This document is the **single source of truth** for the Stakes scaffold. Every
part of the system (and every subagent building it) conforms to this contract so
the pieces fit together and stay **extensible**.

---

## 1. Design doctrine — "extend, don't break"

Hexagonal / ports-and-adapters. The **domain** and **services** know nothing
about HTTP or JSON files — they depend only on interfaces (ports). Infrastructure
(JSON store, clock, id generator, auth) are **adapters** plugged in at the
composition root (`cmd/server/main.go`).

Rules:
1. Domain/service code imports **interfaces**, never concrete adapters.
2. API is versioned: `/api/v1`. New behavior is added additively (`/v2`), old
   endpoints are never mutated.
3. JSON schemas are **additive**: new fields are optional; existing fields are
   never repurposed or removed.
4. All dependency wiring lives in **one** place: `cmd/server/main.go`.
5. Swapping the "database" = writing one new `store.Store` adapter. Nothing else
   in the codebase changes.

---

## 2. Domain model

All ids are string UUIDs. All money is integer **pence** (GBP), never floats.
All timestamps are RFC3339 strings (UTC).

### User
```
id            string
email         string
displayName   string
avatarUrl     string        // optional
roles         []string      // global roles: "user" | "admin"
walletPence   int           // play-money wallet balance
createdAt     string
```

### Challenge  (a *definition* of an activity)
```
id            string
type          string        // "pushup" | "run" | "plank" | "custom"
title         string
description   string
unit          string        // "reps" | "miles" | "seconds"
higherWins    bool          // true: more is better (reps); false: less is better (time)
trackingMode  string        // "browser_model" | "manual" | "honor"
createdBy     string        // userId
createdAt     string
```

### Lobby  (an *instance* where people compete + stake)
```
id            string
challengeId   string
name          string
visibility    string        // "public" | "private"
joinCode      string        // for private lobbies (empty for public)
stakePence    int           // per-member stake
currency      string        // "GBP"
maxMembers    int
status        string        // "open" | "locked" | "active" | "settling" | "settled" | "cancelled"
members       []Membership
winnerUserId  string        // set when settled
createdBy     string
createdAt     string
startsAt      string        // optional
endsAt        string        // optional
```
`potPence` is **derived** = sum of paid stakes (not stored).

### Membership  (embedded in Lobby)
```
userId        string
role          string        // "owner" | "member"
joinedAt      string
stakeStatus   string        // "pending" | "paid" | "refunded" | "forfeit"
result        *Result       // nil until submitted
```
### Result
```
value         float64
unit          string
submittedAt   string
verified      bool
```

### Verification  (a request to prove a claim before payout)
```
id                string
lobbyId           string
userId            string    // claimant
kind              string    // "result" | "identity" | "dispute"
evidence          Evidence
status            string    // "pending" | "approved" | "rejected"
requiredApprovals int
votes             []Vote
createdAt         string
resolvedAt        string    // optional
```
### Evidence
```
type          string        // "browser_model" | "video" | "photo" | "note"
payload       map[string]any // e.g. { "reps": 42, "modelConfidence": 0.91 }
```
### Vote
```
reviewerId    string
decision      string        // "approve" | "reject"
note          string
at            string
```

### Transaction  (wallet ledger — append only)
```
id            string
userId        string
lobbyId       string        // optional
type          string        // "stake" | "payout" | "refund"
amountPence    int          // positive = credit, negative = debit
status        string        // "settled"
createdAt     string
```

---

## 3. Storage PORT (interfaces)  — `internal/store`

```go
package store

type Store interface {
    Users()         UserRepo
    Challenges()    ChallengeRepo
    Lobbies()       LobbyRepo
    Verifications() VerificationRepo
    Transactions()  TransactionRepo
}

type UserRepo interface {
    Create(*domain.User) error
    Get(id string) (*domain.User, error)
    GetByEmail(email string) (*domain.User, error)
    Update(*domain.User) error
    List() ([]*domain.User, error)
}
// ChallengeRepo, LobbyRepo, VerificationRepo, TransactionRepo follow the same
// shape (Create/Get/Update/List + query helpers noted below).

// LobbyRepo also: ListOpenPublic() ([]*domain.Lobby, error)  // for random join & browse
// VerificationRepo also: ListByLobby(lobbyId string) ([]*domain.Verification, error)
// TransactionRepo also: ListByUser(userId string) ([]*domain.Transaction, error)
```

Errors: `store.ErrNotFound`, `store.ErrConflict` (sentinel errors).

**JSON ADAPTER** — `internal/store/jsonstore`:
- One file per collection under `data/` (e.g. `data/users.json` = `[]User`).
- Guarded by a single `sync.RWMutex` per repo.
- **Atomic writes**: write to `*.tmp` then `os.Rename` over the target.
- Loads on startup; seeds from `data/seed/*.json` if `data/` is empty.

---

## 4. Platform ports  — `internal/platform`
- `Clock` interface → `Now() time.Time` (real + fixed test clock).
- `IDGen` interface → `New() string` (UUID adapter).
- `Config` → loaded from env: `PORT`, `DATA_DIR`, `CORS_ORIGIN`, `SEED`.

---

## 5. Services (use-cases)  — `internal/service`
Depend only on ports (`store.Store`, `Clock`, `IDGen`). Hold the business rules:
- **AuthService**: register/login (mock: issues an opaque token = userId; behind an
  `AuthProvider` interface so real JWT/OAuth slots in later), `me`.
- **ChallengeService**: create/list/get challenges.
- **LobbyService**: create, join (with stake debit), joinRandom, leave, lock,
  submitResult, settle (pick winner via `higherWins`, credit pot to winner as a
  `payout` transaction, mark settled). Enforces stake balance + membership rules.
- **VerificationService**: open request, vote, auto-resolve when `requiredApprovals`
  reached; on approve of a `result`, mark that membership result `verified`.

Permission checks live here too (see §7), so they're enforced regardless of
transport.

---

## 6. HTTP API  — `internal/httpapi`   (base `/api/v1`)

Std-lib `net/http` + a tiny router (Go 1.22 `http.ServeMux` patterns are fine).
JSON in/out. Middleware chain: `RequestID → Logger → CORS → Recover → Auth`.

**Mock auth**: client sends `Authorization: Bearer <userId>` (or `X-User-Id`).
The `Auth` middleware resolves the user and puts it on the request context. This
is deliberately swappable — the seam is the `AuthProvider` interface.

### Endpoints
```
GET    /health
GET    /api/v1/health

POST   /api/v1/auth/register      { email, displayName } -> { user, token }
POST   /api/v1/auth/login         { email }              -> { user, token }
GET    /api/v1/auth/me            -> { user }

GET    /api/v1/users/{id}         -> { user }
GET    /api/v1/users/{id}/transactions -> { transactions }

GET    /api/v1/challenges         -> { challenges }
POST   /api/v1/challenges         { type,title,description,unit,higherWins,trackingMode } -> { challenge }
GET    /api/v1/challenges/{id}    -> { challenge }

GET    /api/v1/lobbies?status=&visibility=&challengeId=   -> { lobbies }   (browse)
POST   /api/v1/lobbies            { challengeId,name,visibility,stakePence,maxMembers } -> { lobby }
POST   /api/v1/lobbies/join/random { challengeId?, maxStakePence? }        -> { lobby }
GET    /api/v1/lobbies/{id}       -> { lobby }   (potPence included in response)
POST   /api/v1/lobbies/{id}/join  { joinCode? } -> { lobby }
POST   /api/v1/lobbies/{id}/leave -> { lobby }
POST   /api/v1/lobbies/{id}/lock  -> { lobby }   (owner only)
POST   /api/v1/lobbies/{id}/result { value } -> { lobby }
POST   /api/v1/lobbies/{id}/settle -> { lobby } (owner only; sets winner + payout)

GET    /api/v1/lobbies/{id}/verifications -> { verifications }
POST   /api/v1/lobbies/{id}/verifications { kind, evidence } -> { verification }
POST   /api/v1/verifications/{id}/vote    { decision, note } -> { verification }
```

### Response envelope
Success: the resource object(s) as named above, HTTP 2xx.
Error: `{ "error": { "code": "not_found|forbidden|bad_request|conflict|unauthorized", "message": "..." } }` with matching status.

CORS: allow `CORS_ORIGIN` (default `http://localhost:3000`), methods GET/POST/PUT/DELETE, headers Authorization/Content-Type.

---

## 7. Permission model
- **Global roles** on the user: `user`, `admin`.
- **Per-lobby role**: `owner` (creator) vs `member`.
- Policy (enforced in services):
  - Only lobby `owner` (or `admin`) may `lock` / `settle`.
  - Only a `member` may submit their own `result` or open a `result` verification
    for themselves.
  - Any `member` (not the claimant) or `admin` may `vote` on a verification.
  - Joining requires: lobby `open`, not full, sufficient `walletPence`, not already a member.
- Middleware exposes helpers `RequireAuth`, `CurrentUser(ctx)`. Fine-grained checks
  are in services and return `domain.ErrForbidden`.

---

## 8. Frontend contract  — `frontend/`
- Next.js App Router + TypeScript + Tailwind. Dark-first, accessible, built with
  the **impeccable** design skill. Design tokens in `app/globals.css` +
  `tailwind.config`.
- `lib/api.ts`: a typed client mirroring §6. Base URL = `process.env.NEXT_PUBLIC_API_URL`
  (default `http://localhost:8080`). Types in `lib/types.ts` mirror §2 exactly.
- Auth token stored client-side (localStorage) and sent as `Authorization: Bearer`.
- **Tracker seam**: `lib/trackers/` exports a `Tracker` interface
  `{ start(), stop(): Promise<Result>, subscribe(cb) }` with a stub
  `HonorTracker` and a `BrowserModelTracker` placeholder (documented TODO for a
  real pose/geo model). UI depends on the interface only.
- Routes (screens):
  - `/`                     landing / hero + how it works
  - `/onboarding`           register / pick display name
  - `/lobbies`              browse + join random public lobbies
  - `/lobbies/new`          create a lobby (pick challenge, stake, visibility)
  - `/lobbies/[id]`         lobby room: members, pot, track & submit result, settle
  - `/challenges`           browse / create challenge definitions
  - `/verify`               verification center: pending requests + vote
  - `/profile`              wallet + transaction history
- Shared components: nav/app-shell, Button, Card, Badge, Money, Avatar, StakeMeter,
  EmptyState. Feature pages must NOT edit the shared app-shell/layout/globals —
  they add their own route folder + colocated components only.

---

## 9. Deploy
- **Backend → Railway**: `backend/railway.json` (build `go build -o bin/server ./cmd/server`,
  start `./bin/server`), plus a `Dockerfile` fallback and `nixpacks.toml`. Reads
  `PORT` from env (Railway provides it). Health check `/health`.
- **Frontend → Vercel or Railway**: standard Next.js build. `NEXT_PUBLIC_API_URL`
  points at the deployed backend.
