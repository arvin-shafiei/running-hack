/**
 * Typed API client — mirrors ARCHITECTURE.md §6 exactly.
 *
 * - Base URL from `process.env.NEXT_PUBLIC_API_URL` (default http://localhost:8080).
 * - Sends `Authorization: Bearer <token>` from the client session (mock auth:
 *   the token is the userId). A token can also be passed per-call for SSR.
 * - Parses the `{ error: { code, message } }` envelope into a thrown `ApiError`.
 * - Methods are grouped by resource: auth, users, challenges, lobbies,
 *   verifications, health.
 */

import type {
  ApiErrorCode,
  ApiErrorEnvelope,
  AuthPayload,
  Bet,
  BetMutationPayload,
  Challenge,
  CreateChallengeInput,
  CreateLobbyInput,
  CreateVerificationInput,
  DepositInput,
  JoinLobbyInput,
  JoinRandomInput,
  LobbyBetsPayload,
  LobbyQuery,
  Lobby,
  PlaceBetInput,
  SubmitResultInput,
  Transaction,
  User,
  UserBetsPayload,
  Verification,
  VoteInput,
  WalletPayload,
  WalletSummary,
  WellnessGoal,
  WellnessInsight,
  WellnessProfile,
  WithdrawInput,
} from "./types";

/**
 * Normalize the configured backend URL so a sloppy value can't break the app:
 * - empty/unset → local dev default (works with zero env config)
 * - a bare hostname (no scheme, e.g. "backend-xyz.up.railway.app") → prepend
 *   https:// so it just works in production
 * - trim whitespace and strip any trailing slash(es)
 */
function normalizeBaseUrl(raw: string | undefined): string {
  const v = raw?.trim();
  if (!v) return "http://localhost:8080";
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  return withScheme.replace(/\/+$/, "");
}

export const API_BASE_URL: string = normalizeBaseUrl(process.env.NEXT_PUBLIC_API_URL);

const API_V1 = `${API_BASE_URL}/api/v1`;
const TOKEN_STORAGE_KEY = "stakes.token";

/* ---------------------------------------------------------------- errors -- */

/** Thrown for any non-2xx response, carrying the parsed error envelope. */
export class ApiError extends Error {
  readonly code: ApiErrorCode | "network_error" | "unknown";
  readonly status: number;

  constructor(
    message: string,
    code: ApiError["code"],
    status: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }

  get isUnauthorized(): boolean {
    return this.code === "unauthorized" || this.status === 401;
  }
  get isForbidden(): boolean {
    return this.code === "forbidden" || this.status === 403;
  }
  get isNotFound(): boolean {
    return this.code === "not_found" || this.status === 404;
  }
  get isConflict(): boolean {
    return this.code === "conflict" || this.status === 409;
  }
}

/* ------------------------------------------------------------ token store -- */

let inMemoryToken: string | null = null;

/** Set the bearer token used by subsequent requests (call on sign in/out). */
export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode, etc.) — memory token still works */
  }
}

let onUnauthorized: (() => void) | null = null;

/**
 * Register a callback fired when an authenticated request is rejected with 401,
 * so the session layer can clear a token the server no longer recognises.
 */
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn;
}

/** Read the current bearer token (memory first, then localStorage). */
export function getAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------- request -- */

interface RequestOptions {
  /** Override the session token (e.g. for server-side calls). */
  token?: string | null;
  signal?: AbortSignal;
}

async function send<T>(
  url: string,
  method: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const token = opts.token !== undefined ? opts.token : getAuthToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? err.message : "Network request failed",
      "network_error",
      0,
    );
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data: unknown = text ? safeJson(text) : undefined;

  if (!res.ok) {
    const envelope = data as ApiErrorEnvelope | undefined;
    const code = envelope?.error?.code ?? statusToCode(res.status);
    const message =
      envelope?.error?.message ?? `Request failed (${res.status})`;
    const error = new ApiError(message, code, res.status);
    // A token that stops resolving mid-session (the store reseeds on restart,
    // dropping runtime signups) would otherwise leave the UI signed in while
    // every write 401s. Tell the session so it can clear itself once.
    if (error.isUnauthorized && token) onUnauthorized?.();
    throw error;
  }

  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function statusToCode(status: number): ApiError["code"] {
  switch (status) {
    case 400:
      return "bad_request";
    case 401:
      return "unauthorized";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    default:
      return "unknown";
  }
}

function withQuery(path: string, query?: Record<string, string | undefined>): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/* ----------------------------------------------------------- API surface -- */

export const api = {
  /** Liveness — `GET /health` and `GET /api/v1/health`. */
  health: {
    root: (opts?: RequestOptions) =>
      send<{ status?: string }>(`${API_BASE_URL}/health`, "GET", undefined, opts),
    v1: (opts?: RequestOptions) =>
      send<{ status?: string }>(`${API_V1}/health`, "GET", undefined, opts),
  },

  auth: {
    /** POST /api/v1/auth/register -> { user, token } */
    register: (
      email: string,
      displayName: string,
      password: string,
      opts?: RequestOptions,
    ) =>
      send<AuthPayload>(
        `${API_V1}/auth/register`,
        "POST",
        { email, displayName, password },
        opts,
      ),
    /** POST /api/v1/auth/login -> { user, token } */
    login: (email: string, password: string, opts?: RequestOptions) =>
      send<AuthPayload>(
        `${API_V1}/auth/login`,
        "POST",
        { email, password },
        opts,
      ),
    /** GET /api/v1/auth/me -> { user } */
    me: async (opts?: RequestOptions) =>
      (await send<{ user: User }>(`${API_V1}/auth/me`, "GET", undefined, opts))
        .user,
  },

  users: {
    /** GET /api/v1/users/{id} -> { user } */
    get: async (id: string, opts?: RequestOptions) =>
      (await send<{ user: User }>(`${API_V1}/users/${id}`, "GET", undefined, opts))
        .user,
    /** GET /api/v1/users/{id}/transactions -> { transactions } */
    transactions: async (id: string, opts?: RequestOptions) =>
      (
        await send<{ transactions: Transaction[] }>(
          `${API_V1}/users/${id}/transactions`,
          "GET",
          undefined,
          opts,
        )
      ).transactions,
    /** GET /api/v1/users/{id}/bets -> { bets, summary } */
    bets: (id: string, opts?: RequestOptions) =>
      send<UserBetsPayload>(`${API_V1}/users/${id}/bets`, "GET", undefined, opts),
  },

  wallet: {
    /**
     * POST /api/v1/wallet/deposit -> { user, transaction }
     *
     * Mock play-money deposit. `input.card` carries ONLY the derived brand /
     * last4 / expiry — never a full card number.
     */
    deposit: (input: DepositInput, opts?: RequestOptions) =>
      send<WalletPayload>(`${API_V1}/wallet/deposit`, "POST", input, opts),
    /** POST /api/v1/wallet/withdraw -> { user, transaction } */
    withdraw: (input: WithdrawInput, opts?: RequestOptions) =>
      send<WalletPayload>(`${API_V1}/wallet/withdraw`, "POST", input, opts),
    /** GET /api/v1/wallet -> { balancePence, transactions } */
    get: (opts?: RequestOptions) =>
      send<WalletSummary>(`${API_V1}/wallet`, "GET", undefined, opts),
  },

  challenges: {
    /** GET /api/v1/challenges -> { challenges } */
    list: async (opts?: RequestOptions) =>
      (
        await send<{ challenges: Challenge[] }>(
          `${API_V1}/challenges`,
          "GET",
          undefined,
          opts,
        )
      ).challenges,
    /** POST /api/v1/challenges -> { challenge } */
    create: async (input: CreateChallengeInput, opts?: RequestOptions) =>
      (
        await send<{ challenge: Challenge }>(
          `${API_V1}/challenges`,
          "POST",
          input,
          opts,
        )
      ).challenge,
    /** GET /api/v1/challenges/{id} -> { challenge } */
    get: async (id: string, opts?: RequestOptions) =>
      (
        await send<{ challenge: Challenge }>(
          `${API_V1}/challenges/${id}`,
          "GET",
          undefined,
          opts,
        )
      ).challenge,
  },

  lobbies: {
    /** GET /api/v1/lobbies?status=&visibility=&challengeId= -> { lobbies } */
    list: async (query?: LobbyQuery, opts?: RequestOptions) =>
      (
        await send<{ lobbies: Lobby[] }>(
          withQuery(`${API_V1}/lobbies`, {
            status: query?.status,
            visibility: query?.visibility,
            challengeId: query?.challengeId,
          }),
          "GET",
          undefined,
          opts,
        )
      ).lobbies,
    /** POST /api/v1/lobbies -> { lobby } */
    create: async (input: CreateLobbyInput, opts?: RequestOptions) =>
      (await send<{ lobby: Lobby }>(`${API_V1}/lobbies`, "POST", input, opts))
        .lobby,
    /** POST /api/v1/lobbies/join/random -> { lobby } */
    joinRandom: async (input: JoinRandomInput = {}, opts?: RequestOptions) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/join/random`,
          "POST",
          input,
          opts,
        )
      ).lobby,
    /** GET /api/v1/lobbies/{id} -> { lobby } (potPence included) */
    get: async (id: string, opts?: RequestOptions) =>
      (await send<{ lobby: Lobby }>(`${API_V1}/lobbies/${id}`, "GET", undefined, opts))
        .lobby,
    /** POST /api/v1/lobbies/{id}/join -> { lobby } */
    join: async (id: string, input: JoinLobbyInput = {}, opts?: RequestOptions) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/${id}/join`,
          "POST",
          input,
          opts,
        )
      ).lobby,
    /** POST /api/v1/lobbies/{id}/leave -> { lobby } */
    leave: async (id: string, opts?: RequestOptions) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/${id}/leave`,
          "POST",
          undefined,
          opts,
        )
      ).lobby,
    /** POST /api/v1/lobbies/{id}/lock -> { lobby } (owner only) */
    lock: async (id: string, opts?: RequestOptions) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/${id}/lock`,
          "POST",
          undefined,
          opts,
        )
      ).lobby,
    /** POST /api/v1/lobbies/{id}/result -> { lobby } (input.evidence optional) */
    submitResult: async (
      id: string,
      input: SubmitResultInput,
      opts?: RequestOptions,
    ) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/${id}/result`,
          "POST",
          input,
          opts,
        )
      ).lobby,
    /** POST /api/v1/lobbies/{id}/settle -> { lobby } (owner only) */
    settle: async (id: string, opts?: RequestOptions) =>
      (
        await send<{ lobby: Lobby }>(
          `${API_V1}/lobbies/${id}/settle`,
          "POST",
          undefined,
          opts,
        )
      ).lobby,

    bets: {
      /**
       * GET /api/v1/lobbies/{id}/bets -> { bets, pool }
       *
       * Unauthenticated, like the lobby read it mirrors — the odds board is
       * public so spectators can size up a lobby before signing in.
       */
      list: (lobbyId: string, opts?: RequestOptions) =>
        send<LobbyBetsPayload>(
          `${API_V1}/lobbies/${lobbyId}/bets`,
          "GET",
          undefined,
          opts,
        ),
      /** POST /api/v1/lobbies/{id}/bets -> { bet, pool } (pool is recomputed) */
      place: (lobbyId: string, input: PlaceBetInput, opts?: RequestOptions) =>
        send<BetMutationPayload>(
          `${API_V1}/lobbies/${lobbyId}/bets`,
          "POST",
          input,
          opts,
        ),
    },

    verifications: {
      /** GET /api/v1/lobbies/{id}/verifications -> { verifications } */
      list: async (lobbyId: string, opts?: RequestOptions) =>
        (
          await send<{ verifications: Verification[] }>(
            `${API_V1}/lobbies/${lobbyId}/verifications`,
            "GET",
            undefined,
            opts,
          )
        ).verifications,
      /** POST /api/v1/lobbies/{id}/verifications -> { verification } */
      create: async (
        lobbyId: string,
        input: CreateVerificationInput,
        opts?: RequestOptions,
      ) =>
        (
          await send<{ verification: Verification }>(
            `${API_V1}/lobbies/${lobbyId}/verifications`,
            "POST",
            input,
            opts,
          )
        ).verification,
    },
  },

  bets: {
    /** GET /api/v1/bets/{id} -> { bet } */
    get: async (id: string, opts?: RequestOptions) =>
      (await send<{ bet: Bet }>(`${API_V1}/bets/${id}`, "GET", undefined, opts))
        .bet,
    /** DELETE /api/v1/bets/{id} -> { bet, pool } — void your own open bet. */
    cancel: (id: string, opts?: RequestOptions) =>
      send<BetMutationPayload>(`${API_V1}/bets/${id}`, "DELETE", undefined, opts),
  },

  verifications: {
    /** POST /api/v1/verifications/{id}/vote -> { verification } */
    vote: async (id: string, input: VoteInput, opts?: RequestOptions) =>
      (
        await send<{ verification: Verification }>(
          `${API_V1}/verifications/${id}/vote`,
          "POST",
          input,
          opts,
        )
      ).verification,
  },

  /**
   * Wellness — the Healf feedback loop. All private to the caller. `profile`
   * and `insight` are `null` until the user has data, so the UI can render its
   * empty state without treating "no data yet" as an error.
   */
  wellness: {
    /** GET /api/v1/wellness -> { profile } */
    get: async (opts?: RequestOptions) =>
      (
        await send<{ profile: WellnessProfile | null }>(
          `${API_V1}/wellness`,
          "GET",
          undefined,
          opts,
        )
      ).profile,
    /** GET /api/v1/wellness/insight -> { insight } */
    insight: async (opts?: RequestOptions) =>
      (
        await send<{ insight: WellnessInsight | null }>(
          `${API_V1}/wellness/insight`,
          "GET",
          undefined,
          opts,
        )
      ).insight,
    /** POST /api/v1/wellness/goal -> { profile } */
    setGoal: async (goal: WellnessGoal, opts?: RequestOptions) =>
      (
        await send<{ profile: WellnessProfile }>(
          `${API_V1}/wellness/goal`,
          "POST",
          { goal },
          opts,
        )
      ).profile,
    /** POST /api/v1/wellness/interventions -> { profile } */
    addIntervention: async (label: string, opts?: RequestOptions) =>
      (
        await send<{ profile: WellnessProfile }>(
          `${API_V1}/wellness/interventions`,
          "POST",
          { label },
          opts,
        )
      ).profile,
    /** POST /api/v1/wellness/demo -> { profile } (seeds a synthetic history) */
    generateDemo: async (opts?: RequestOptions) =>
      (
        await send<{ profile: WellnessProfile }>(
          `${API_V1}/wellness/demo`,
          "POST",
          undefined,
          opts,
        )
      ).profile,
  },
};

export type Api = typeof api;
