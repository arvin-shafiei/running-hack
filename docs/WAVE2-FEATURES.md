# Wave 2 — Accounts, Coins, and the Client-Side Exercise Model

This is an **additive** spec (per ARCHITECTURE.md §1: extend, don't break). Nothing
here removes or repurposes existing fields/endpoints — it only adds. Every agent in
this wave conforms to the exact signatures below so the pieces fit with zero
coordination.

Money/coins unit: the wallet stays an **integer** field `walletPence` (from
ARCHITECTURE.md §2). We present it in the UI as **coins** (1 coin = 1p) and also show
the £ equivalent. Do not add a second currency field — reuse `walletPence`.

---

## A. Accounts & password auth  (owner: **BE**)

Extend the existing mock auth into real (hackathon-grade) auth. It's a hackathon —
keep it simple, but do the one cheap responsible thing: **store a salted SHA-256 hash,
never plaintext** (std-lib `crypto/sha256` + `crypto/rand` salt — no new deps).

Domain additions to `User` (additive, optional in JSON):
```
passwordHash  string   // hex(sha256(salt + password))
passwordSalt  string   // hex, per-user, from crypto/rand
```
Never serialize these two to API responses (strip them in the HTTP layer / use a
public user view).

Endpoints (replace the bodies of the existing register/login — same paths):
```
POST /api/v1/auth/register  { email, displayName, password }  -> { user, token }
POST /api/v1/auth/login     { email, password }               -> { user, token }
GET  /api/v1/auth/me        -> { user }        (unchanged)
```
- register: 409 `conflict` if email exists; hash+salt the password; new users start
  with a welcome balance (e.g. `walletPence: 500` = 500 coins) so there's something to
  bet with.
- login: 401 `unauthorized` on bad email/password.
- token stays the opaque `userId` bearer (the AuthProvider seam is unchanged).

---

## B. Coins wallet — deposit / withdraw / ledger  (owner: **BE** for API, **WALLET-UI** for screens)

Transaction.type enum gains (additive): `"deposit"`, `"withdrawal"` (alongside the
existing `stake`/`payout`/`refund`).

New endpoints:
```
POST /api/v1/wallet/deposit
     { amountPence, card: { brand, last4, expMonth, expYear } }   -> { user, transaction }
POST /api/v1/wallet/withdraw
     { amountPence }                                              -> { user, transaction }
GET  /api/v1/wallet   -> { balancePence, transactions }   (convenience; may reuse
                          /auth/me + /users/{id}/transactions)
```

**Mock-payment safety (required):** this is play money, no real charge. The **frontend
must NEVER transmit or store a full card number.** The deposit form validates the card
client-side (Luhn + expiry), then derives and sends ONLY `{ brand, last4, expMonth,
expYear }` plus the amount. The backend stores only those on the transaction. Label the
UI clearly: "Mock deposit — no real money is charged." Do not build anything that could
pass as a real payment collector.

- deposit: validate amount > 0, credit wallet, record a `deposit` transaction (with
  last4/brand in a metadata field).
- withdraw: 400 `bad_request` if amount > balance; debit wallet, record `withdrawal`.

---

## C. Client-side exercise model — the browser IS the tracker  (owner: **TRACK**)

Doctrine (user's words): **everything runs client-side; the client sends everything;
the backend is a shadow that just records the numbers.** The browser computes reps /
distance; only the final `value` (+ optional evidence blob) is POSTed.

Implement the `Tracker` seam from ARCHITECTURE.md §8 for real:

1. **Pose-based rep counting** (push-ups, star jumps) using a client-side pose model.
   Recommended: `@mediapipe/tasks-vision` `PoseLandmarker` (WASM, model from the official
   MediaPipe CDN — fine in a real Next.js app; lazy-load in a client-only component,
   `ssr: false`). TF.js MoveNet is an acceptable alternative. Rep logic = joint-angle
   state machine:
   - **Push-up:** elbow angle (shoulder–elbow–wrist); "down" < ~95°, "up" > ~150°; count
     on down→up; require torso roughly horizontal to reject noise.
   - **Star jump / jumping jack:** "open" = wrists above shoulders AND ankles wide;
     "closed" = wrists down AND ankles together; count on open→closed cycles.
   - Expose live partial counts via `Tracker.subscribe`, final via `stop()`.
2. **Run tracking (GPS):** `navigator.geolocation.watchPosition`, accumulate haversine
   distance, track time/pace. Include a **simulate mode** that replays a hard-coded
   coordinate track (real GPS can't be faked in dev) so it's testable.
3. **Validation page `app/track`:** pick exercise; source = webcam OR uploaded video
   file; draw the skeleton overlay; show live rep count; a "submit result" affordance.
4. **Validate against real clips (do this, report real numbers):** fetch a few short,
   openly/freely-licensed clips (Pexels / Pixabay / Coverr are free-license) of push-ups
   and jumping jacks into `frontend/public/samples/` (keep them small, a few MB total),
   run the model against them, and report the actual counted reps vs. the true count. If
   a download source is unreliable, fall back to the upload harness and say so — **be
   honest about accuracy; this is heuristic, not perfect.** Don't claim it works if it
   doesn't.

**Component contract for the game pages:** export a client component at
`components/tracker/TrackerPanel.tsx` with props:
```ts
{ mode: "pushup" | "starjump" | "run";
  onComplete: (result: { value: number; unit: string; evidence?: Evidence }) => void }
```
The lobby room (GAME) imports this by path; TRACK owns its implementation.

Only **TRACK** may add npm packages / edit `frontend/package.json`. No other frontend
agent runs `npm install`.

Optional backend touch (owner: **BE**): let the result submit accept optional evidence
(additive) so the shadow backend can store it:
```
POST /api/v1/lobbies/{id}/result  { value, evidence? }   // evidence per §2 Evidence
```

---

## D. Core game loop screens  (owner: **GAME**)

Build the pages the earlier waves left as stubs, reusing A2's shared components +
`frontend/DESIGN.md` tokens (do NOT edit `app/layout.tsx`, the app shell, or
`globals.css`):
- `app/lobbies` — browse open public lobbies + a "Join random" action.
- `app/lobbies/new` — create a lobby: pick a challenge, set the coin stake, public/private.
- `app/lobbies/[id]` — the room: members + live pot (`StakeMeter`), embed
  `TrackerPanel` to record your result, owner can lock + settle, show winner + payout.
- `app/challenges` — browse / create challenge definitions.
- `app/verify` — verification center: list pending requests, vote approve/reject.

---

## Ownership map (prevents file collisions between parallel agents)

| File / dir | Sole owner |
|---|---|
| `backend/**` | **BE** |
| `frontend/lib/api.ts`, `frontend/lib/types.ts` | **BE** (defines both sides of the contract) |
| `frontend/lib/auth.ts`, auth/signup+login screens | **AUTH-UI** |
| `frontend/app/profile`, `frontend/app/wallet`, `frontend/components/wallet` | **WALLET-UI** |
| `frontend/lib/trackers/**`, `frontend/components/tracker`, `frontend/app/track`, `frontend/public/samples`, `frontend/package.json` | **TRACK** |
| `frontend/app/lobbies`, `frontend/app/challenges`, `frontend/app/verify`, `frontend/components/lobby` | **GAME** |
| **FROZEN — nobody edits:** `frontend/app/layout.tsx`, app shell/nav, `frontend/app/globals.css`, `frontend/tailwind.config.*`, shared primitives in `frontend/components/*` (Button/Card/…) | — |

Rules for all frontend feature agents (AUTH-UI, WALLET-UI, TRACK, GAME):
- Consume `lib/api.ts` and `lib/types.ts` **read-only** — code against the exact
  method names/signatures in this spec even if BE hasn't landed them yet (the final
  integrated build resolves it).
- Do **not** run `npm run build` or `npm install` (except TRACK for its model deps).
  Write files + best-effort typecheck your own module only. The orchestrator runs the
  authoritative install + build at integration.
