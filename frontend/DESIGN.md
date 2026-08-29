# Stakes — Design System & Frontend Foundation

This is the handoff for the **next wave** of agents building feature pages
(`/lobbies`, `/lobbies/new`, `/lobbies/[id]`, `/challenges`, `/verify`,
`/profile`). The foundation — tokens, app shell, shared components, typed API
client, session, and the tracker seam — is already built. **Reuse it.**

## The two rules that keep pages consistent

1. **REUSE the shared components and tokens.** Build feature pages out of the
   components in `@/components/ui` and style with the semantic tokens below.
   Do not hand-roll buttons, cards, inputs, badges, or money formatting.
2. **DO NOT edit the shared shell or token layer.** Specifically, never modify:
   - `app/layout.tsx` (root layout, fonts, theme script, shell placement)
   - `components/AppShell.tsx`, `components/Footer.tsx`, `components/Providers.tsx`
   - `app/globals.css` (the token source of truth) or `tailwind.config.ts`

   Feature pages add **their own route folder + colocated components only**. If
   you think a token or shared component is missing, add it in a dedicated pass —
   don't fork the styling inside a feature page.

Design direction: **"The Timing Board"** — a race-timing / stadium scoreboard,
dark-first. Ink ground, hi-vis athletic **lime** = action, **gold** = the pot,
**emerald** = wins, and **tabular monospace numerals** for every figure. Energetic
and competitive, but precise — precision is where trust comes from.

---

## Design tokens

Defined in `app/globals.css` (Tailwind v4 `@theme`). **Tailwind v4 is CSS-first**
— there is no active `tailwind.config` for tokens; that file is documentation +
a plugin slot. Components consume **semantic** tokens only (never the raw
`--lime-500` scales, never `dark:` variants — theme swaps automatically).

### Color utilities (each is a Tailwind color → `bg-*`, `text-*`, `border-*`, `ring-*`)

| Token | Role |
|---|---|
| `canvas`, `canvas-subtle` | page background / recessed background |
| `surface`, `surface-2`, `surface-3` | card / input / raised surfaces |
| `line`, `line-strong`, `line-subtle` | borders & dividers (default border color = `line`) |
| `ink`, `ink-strong`, `ink-muted`, `ink-subtle` | body / heading / secondary / tertiary text |
| `brand`, `brand-strong`, `brand-fg`, `brand-text`, `brand-soft` | lime action color, its fills, on-fill text, link text, tinted bg |
| `success`, `success-fg`, `success-text`, `success-soft` | emerald — win / paid / verified |
| `pot`, `pot-fg`, `pot-text`, `pot-soft` | gold — money / the pot |
| `danger`, `danger-fg`, `danger-text`, `danger-soft` | rose — forfeit / reject / errors |
| `info`, `info-fg`, `info-text`, `info-soft` | azure — neutral status |
| `ring` | focus ring color · `overlay` | modal scrim |

Rule of thumb: `*-soft` = tinted background for a badge/chip, `*-text` = accessible
text/icon on dark or on that soft bg, `*-fg` = text on the **solid** color fill.
All pairs verified ≥ WCAG AA in both themes.

### Type
- `font-sans` = Inter (UI/body) · `font-display` = Archivo (headings, numbers of
  scale) · `font-mono` = JetBrains Mono (all figures — money, times, counts;
  emits `tabular-nums slashed-zero` automatically).
- Fluid display sizes: `text-display-sm` · `-md` · `-lg` · `-xl`.

### Radius / elevation / motion
- `rounded-sm` 6 · `rounded-md` 10 · `rounded-lg` 14 (cards) · `rounded-xl` 20 · `rounded-2xl` 28.
- `shadow-sm` · `-md` · `-lg` · `-xl` · `shadow-brand`. Declare elevation once
  (border **or** shadow, not a border under a wide shadow).
- `ease-out` · `ease-in-out`; `animate-shimmer`, `animate-rise`.
- Utility `bg-lanes` = the running-lane/timing-grid texture (mask it to fade).

### Theming
Dark is default (`:root`). Light is `:root[data-theme="light"]`, set pre-hydration
by the inline script in `layout.tsx`. Toggle via the header `ThemeToggle`. Persisted
under `localStorage["stakes.theme"]`.

---

## Shared components (`@/components/ui`)

Import from `@/components/ui`. Every prop signature below is stable API.

### Button
`Button({ variant?, size?, loading?, fullWidth?, iconLeft?, iconRight?, href?, ...button })`
- `variant`: `"primary" | "secondary" | "outline" | "ghost" | "danger"` (default `primary`)
- `size`: `"sm" | "md" | "lg"` (default `md`)
- Pass `href` to render a Next `<Link>` styled identically (nav/CTAs). Pass
  `loading` for the in-flight spinner state. Use for every action.

### Card + parts
`Card({ padding?: "none"|"sm"|"md"|"lg", interactive?, elevated?, ...div })`
plus `CardHeader`, `CardTitle` (`as?: "h2"|"h3"|"h4"`), `CardDescription`,
`CardBody`, `CardFooter`. The standard surface container. `interactive` for
clickable cards (lobby tiles). Don't nest cards.

### Badge
`Badge({ variant?, size?, dot?, mono? })`
- `variant`: `"neutral" | "brand" | "success" | "pot" | "danger" | "info"`
- `size`: `"sm" | "md"`; `dot` adds a status dot; `mono` for code/status text.
- **Status → variant map** (use these consistently):
  - Lobby status: `open`→success · `locked`→info · `active`→brand · `settling`→pot ·
    `settled`→neutral · `cancelled`→danger
  - Stake status: `paid`→success · `pending`→pot · `refunded`→neutral · `forfeit`→danger
  - Verification status: `approved`→success · `pending`→pot · `rejected`→danger

### Money
`Money({ pence, compact?, signed?, currency?, tone?, size?, weight?, dimSubunit? })`
- Renders integer **pence** as a currency string with tabular mono figures
  (`1500` → `£15.00`). `compact` drops `.00`; `signed` shows `+` on credits;
  `tone`: `"inherit"|"pot"|"success"|"danger"|"muted"|"auto"` (`auto` = green/red
  by sign — use for the transaction ledger). **Use for all money, everywhere.**

### Avatar
`Avatar({ name?, src?, size? })` — `size`: `"xs"|"sm"|"md"|"lg"|"xl"`. Shows the
image or deterministic initials + hue. Use for members, owners, reviewers.

### StakeMeter
`StakeMeter({ paid, capacity, stakePence, joined?, label?, showAmounts?, size? })`
Visualizes a lobby's pot filling toward its target (gold fill; seats for small
lobbies, a bar for large). `paid` = members with `stakeStatus: "paid"`,
`capacity` = `maxMembers`, `joined` = members present. Use on lobby cards and the
lobby room.

### EmptyState
`EmptyState({ icon?, title, description?, action?, secondaryAction?, size? })`
Zero-data placeholder for lists/panels. `icon` from `@/components/ui/icons`,
`action` typically a `<Button>`.

### Skeleton
`Skeleton({ variant?: "rect"|"text"|"circle", width?, height?, radius?, className? })`
and `SkeletonText({ lines?, className? })`. Loading placeholders — match the size
of the real content so layout doesn't jump.

### Field set (client)
- `Field({ label?, hint?, error?, required?, id?, children })` — wrap ONE control;
  auto-wires `htmlFor`, `aria-describedby`, and the invalid state.
- `Input({ inputSize?, invalid?, prefix?, suffix?, ...input })` — `prefix`/`suffix`
  for adornments (e.g. a `£` prefix on a stake input).
- `Textarea({ invalid?, ...textarea })`, `Select({ inputSize?, invalid?, ...select })`.

### Icons
`import { IconTrophy, IconWallet, ... } from "@/components/ui/icons"` (or
`Icons` namespace from the barrel). One authored family — **never** use emoji or
unicode glyphs as icons. Size with `className` (`h-5 w-5`).

---

## Data layer

### `lib/types.ts`
Exact mirror of ARCHITECTURE.md §2: `User`, `Challenge`, `Lobby`, `Membership`,
`Result`, `Verification`, `Evidence`, `Vote`, `Transaction`, all enums, the input
types, and `ApiErrorEnvelope` / `ApiErrorCode`. Money is integer pence.

### `lib/api.ts` — typed client (covers every ARCHITECTURE.md §6 endpoint)
Reads base URL from `NEXT_PUBLIC_API_URL` (default `http://localhost:8080`), sends
`Authorization: Bearer <token>`, and throws a typed **`ApiError`** (`.code`,
`.status`, `.isNotFound`, `.isForbidden`, …) parsed from the `{error:{code,message}}`
envelope. Grouped methods:

- `api.health.root()` · `api.health.v1()`
- `api.auth.register(input)` · `api.auth.login(input)` · `api.auth.me()`
- `api.users.get(id)` · `api.users.transactions(id)`
- `api.challenges.list()` · `api.challenges.create(input)` · `api.challenges.get(id)`
- `api.lobbies.list(query?)` · `api.lobbies.create(input)` · `api.lobbies.joinRandom(input?)`
  · `api.lobbies.get(id)` · `api.lobbies.join(id, input?)` · `api.lobbies.leave(id)`
  · `api.lobbies.lock(id)` · `api.lobbies.submitResult(id, {value})` · `api.lobbies.settle(id)`
- `api.lobbies.verifications.list(lobbyId)` · `api.lobbies.verifications.create(lobbyId, input)`
- `api.verifications.vote(id, input)`

Each method unwraps the envelope and returns the resource (e.g. `api.lobbies.get`
→ `Lobby`; `api.auth.register` → `{ user, token }`). Pass `{ token }` as the last
arg for server-side calls.

### `lib/auth.tsx` — session
`useSession()` (under the `SessionProvider` already mounted in the root layout)
returns `{ status: "loading"|"authenticated"|"anonymous", user, token, signIn,
register, login, signOut, refresh, updateUser }`. Token + user persist in
localStorage and stay in sync with `lib/api.ts`. Use `register`/`login` in forms;
`updateUser` after wallet changes.

### `lib/trackers/` — the tracker seam
`Tracker` interface: `{ start(): void; stop(): Promise<Result>; subscribe(cb): () => void }`.
`createTracker(trackingMode, { unit, higherWins? })` returns the right one:
- `HonorTracker` (for `"honor"` and `"manual"`) — working manual entry; call
  `.report(value)` as the user enters their number.
- `BrowserModelTracker` (for `"browser_model"`) — **placeholder**; `stop()` rejects
  with `TrackerNotImplementedError` (see the TODO in the file). `static isAvailable
  = false` — offer a manual fallback.

**UI must depend on the `Tracker` interface, not a concrete class.**

### `lib/utils.ts`
`cn(...)` (class join), `formatMoney(pence, opts)`, `currencySymbol`, `initials`,
`hashBucket`.

---

## Building a feature page — checklist

- New route folder under `app/…`; colocated components in that folder.
- Compose from `@/components/ui`; style with semantic tokens; figures use `Money`
  or `font-mono tabular-nums`.
- Cover the real states: loading (`Skeleton`), empty (`EmptyState`), error (catch
  `ApiError`, show `err.message`), and populated.
- Money is pence end-to-end; render with `Money`.
- Gate actions on `useSession()` (`status`, `user`, per-lobby role from `Lobby`).
- Keyboard focus + labels come for free from the components — keep it that way.
- Do **not** touch the shell, layout, or `globals.css`.
