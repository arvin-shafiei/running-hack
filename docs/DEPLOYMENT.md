# Deployment (Railway) & hackathon config

Hackathon posture (user's call): **wide open, no auth friction.** CORS allows any
origin, everything is plain HTTP-friendly, play-money only. Do not treat this as a
hardened production security config.

## Backend on Railway

- **Service**: deploy `backend/` (Railway detects `railway.json` / `Dockerfile`).
- **Build**: `go build -o bin/server ./cmd/server`  → **Start**: `./bin/server`
- **Health check**: `/health`
- **Port**: Railway injects `PORT`; the server already honors `$PORT`.

### Volume (persistent JSON "database")
- Create a Railway **Volume**, mount path = **`/data`**.
- Set env **`DATA_DIR=/data`** so the JSON store writes to the volume (persists across
  deploys). Without this it defaults to `./data`, which is ephemeral.
- **Seeding**: seed JSON is baked into the image at `./data/seed`. Seeding must NOT
  depend on `DATA_DIR`, or a fresh empty volume would start blank. Integration fix:
  read seeds from a separate baked-in `SEED_DIR` (default `./data/seed`) and seed the
  (empty) `DATA_DIR` collections on first boot.

### Env vars (backend)
| Var | Value (hackathon) | Notes |
|---|---|---|
| `PORT` | (Railway-provided) | don't set manually |
| `DATA_DIR` | `/data` | must match the volume mount path |
| `SEED` | `true` | seed on first empty boot |
| `CORS_ORIGIN` | `*` | wide open — allow any origin |

## Frontend

- Deploy `frontend/` to Vercel or Railway (standard Next.js build).
- Env **`NEXT_PUBLIC_API_URL`** = the backend's public URL.

### Robust backend-URL handling (integration change to `lib/api.ts`)
The client must not break on a sloppy value:
- If `NEXT_PUBLIC_API_URL` has **no scheme**, prepend `https://`
  (e.g. `backend-xyz.up.railway.app` → `https://backend-xyz.up.railway.app`).
- Trim whitespace and strip any trailing `/`.
- Accept a bare hostname (lowercase, no spaces/underscores), per how the Railway
  service domain is named.

## CORS (integration change to backend middleware)
- Default `CORS_ORIGIN=*` → respond `Access-Control-Allow-Origin: *`.
- Allow all methods; reflect requested headers (incl. `Authorization`, `Content-Type`).
- Handle `OPTIONS` preflight. (Safe with `*` because auth is a Bearer token, not cookies.)

## Post-integration TODO (I apply these after Wave 2 lands)
1. Backend CORS → wide-open (`*`) with the default flipped to `*`.
2. `lib/api.ts` → normalize base URL (add `https://` if missing, strip trailing slash).
3. Seed source dir decoupled from `DATA_DIR` so fresh Railway volumes seed correctly.
4. Live test in Chrome: flows + upload-video into the tracker + **mobile viewport**.
