/**
 * Ledger presentation helpers — how coins and transactions render.
 *
 * Coins: the wallet is stored as integer `walletPence`. We present it as coins
 * where 1 coin = 1p (so the coin count equals the pence value) and also show the
 * £ equivalent via <Money>.
 */

import type { BadgeVariant } from "@/components/ui";
import type { Transaction } from "@/lib/types";

/**
 * All ledger transaction types. `deposit`/`withdrawal` are the additive Wave 2
 * types; the base `lib/types` union may not include them until BE lands them,
 * so this superset keeps the maps exhaustive and lookups type-safe.
 */
export type LedgerTxType =
  | "deposit"
  | "withdrawal"
  | "stake"
  | "payout"
  | "refund";

/** Format an integer pence value as a coin count (1 coin = 1p). */
export function formatCoins(pence: number): string {
  return Math.abs(pence).toLocaleString("en-GB");
}

/** Badge variant for each transaction type (semantic, per DESIGN tokens). */
export const TX_VARIANT: Record<LedgerTxType, BadgeVariant> = {
  deposit: "brand", // money you added — a lime user action
  payout: "success", // a win paid to you — emerald
  stake: "pot", // staked into a pot — gold
  refund: "neutral", // returned stake — neutral
  withdrawal: "info", // money taken out — neutral status
};

/** Short human label for each transaction type. */
export const TX_LABEL: Record<LedgerTxType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  stake: "Stake",
  payout: "Payout",
  refund: "Refund",
};

export function txVariant(type: Transaction["type"]): BadgeVariant {
  return TX_VARIANT[type as LedgerTxType] ?? "neutral";
}

export function txLabel(type: Transaction["type"]): string {
  return TX_LABEL[type as LedgerTxType] ?? String(type);
}

/** Sort transactions newest-first by createdAt (stable, non-mutating). */
export function newestFirst(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/** Format an RFC3339 timestamp as a compact, readable local date + time. */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
