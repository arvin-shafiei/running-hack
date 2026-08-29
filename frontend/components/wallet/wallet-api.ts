/**
 * Wallet API client — the coins wallet surface from WAVE2-FEATURES.md §B.
 *
 * Contract (exact signatures the screens code against):
 *   walletApi.deposit({ amountPence, card: { brand, last4, expMonth, expYear } })
 *     -> { user, transaction }
 *   walletApi.withdraw({ amountPence }) -> { user, transaction }
 *   walletApi.get() -> { balancePence, transactions }
 *
 * This mirrors the `api.wallet.*` group that BE lands on `lib/api.ts` at
 * integration. `lib/api.ts` is read-only for this agent, so the calls are
 * implemented here directly against the same endpoints/conventions
 * (base URL, bearer token, `{ error: { code, message } }` envelope -> `ApiError`)
 * so the wallet screens are fully functional and type-safe on their own. The
 * request/response shapes are identical to the spec — swap the imports for
 * `api.wallet.*` at integration if desired; the signatures match 1:1.
 *
 * SAFETY: `deposit` accepts only { brand, last4, expMonth, expYear } — never a
 * full card number (PAN) or CVC. The PAN is validated + reduced to brand/last4
 * client-side (see ./card) and is never part of any request payload.
 */

import { API_BASE_URL, ApiError, getAuthToken } from "@/lib/api";
import type { ApiErrorEnvelope, Transaction, User } from "@/lib/types";

const WALLET_BASE = `${API_BASE_URL}/api/v1/wallet`;

/** The reduced, non-sensitive card descriptor sent to the backend. */
export interface DepositCard {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

export interface DepositInput {
  amountPence: number;
  card: DepositCard;
}

export interface WithdrawInput {
  amountPence: number;
}

/** Result of a wallet mutation (deposit/withdraw). */
export interface WalletMutation {
  user: User;
  transaction: Transaction;
}

/** Convenience snapshot: authoritative balance + full ledger. */
export interface WalletSnapshot {
  balancePence: number;
  transactions: Transaction[];
}

interface RequestOptions {
  token?: string | null;
  signal?: AbortSignal;
}

async function request<T>(
  path: string,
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
    res = await fetch(`${WALLET_BASE}${path}`, {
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
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }

  if (!res.ok) {
    const envelope = data as ApiErrorEnvelope | undefined;
    const code = envelope?.error?.code ?? statusToCode(res.status);
    const message = envelope?.error?.message ?? `Request failed (${res.status})`;
    throw new ApiError(message, code, res.status);
  }

  return data as T;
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

export const walletApi = {
  /** GET /api/v1/wallet -> { balancePence, transactions } */
  get: (opts?: RequestOptions) =>
    request<WalletSnapshot>("", "GET", undefined, opts),

  /**
   * POST /api/v1/wallet/deposit -> { user, transaction }
   * Sends ONLY the reduced card descriptor — never the full PAN or CVC.
   */
  deposit: (input: DepositInput, opts?: RequestOptions) =>
    request<WalletMutation>("/deposit", "POST", input, opts),

  /** POST /api/v1/wallet/withdraw -> { user, transaction } */
  withdraw: (input: WithdrawInput, opts?: RequestOptions) =>
    request<WalletMutation>("/withdraw", "POST", input, opts),
};

export type WalletApi = typeof walletApi;
