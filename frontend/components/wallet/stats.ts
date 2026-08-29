/**
 * Profile statistics.
 *
 * Two different sources, deliberately kept apart:
 *   - MONEY (staked / won / net) comes from the transaction ledger, which is
 *     the authoritative record of what actually moved.
 *   - OUTCOMES (played / won / win rate / streak) come from settled lobbies.
 *
 * The ledger alone cannot tell a loss from a lobby still in progress — a stake
 * with no matching payout looks identical in both cases. Deriving outcomes from
 * the ledger therefore reports every open lobby as a loss. Outcomes are only
 * ever counted from lobbies that have actually settled.
 *
 * Pure + server-safe.
 */

import type { Lobby, Transaction } from "@/lib/types";
import { decidedLobbies, lobbiesForUser } from "@/components/social/stats";

export interface ProfileStats {
  /** Settled lobbies the user competed in. */
  played: number;
  /** Settled lobbies the user won. */
  won: number;
  /** Win rate as a percentage 0..100, or null when nothing has settled yet. */
  winRatePct: number | null;
  /** Lobbies staked into that have not settled yet. */
  inFlight: number;
  /** Total staked across all entries, integer pence (positive). */
  stakedPence: number;
  /** Total won, integer pence (positive). */
  wonPence: number;
  /** Net across won vs staked, integer pence (may be negative). */
  netPence: number;
  /** Biggest single payout, integer pence. */
  biggestWinPence: number;
  /** Consecutive wins counting back from the most recent settled lobby. */
  currentStreak: number;
  /** Longest run of consecutive wins ever. */
  bestStreak: number;
}

export const EMPTY_PROFILE_STATS: ProfileStats = {
  played: 0,
  won: 0,
  winRatePct: null,
  inFlight: 0,
  stakedPence: 0,
  wonPence: 0,
  netPence: 0,
  biggestWinPence: 0,
  currentStreak: 0,
  bestStreak: 0,
};

/** Settle time, for ordering outcomes. `endsAt` is the closest signal we have. */
function settledAtMs(lobby: Lobby): number {
  const t = new Date(lobby.endsAt ?? lobby.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Outcomes for `userId`, newest first: `true` = won that lobby.
 * Only settled lobbies with a recorded winner are included.
 */
export function settledOutcomes(
  lobbies: Lobby[],
  userId: string,
): boolean[] {
  return decidedLobbies(lobbiesForUser(lobbies, userId))
    .sort((a, b) => settledAtMs(b) - settledAtMs(a))
    .map((l) => l.winnerUserId === userId);
}

/**
 * Combine the ledger (money) with the user's lobbies (outcomes).
 *
 * `lobbies` may be null while the social graph is still loading — money
 * figures still render, and outcome figures stay at zero rather than guessing.
 */
export function computeProfileStats(
  transactions: Transaction[],
  lobbies: Lobby[] | null,
  userId: string | undefined,
): ProfileStats {
  let stakedPence = 0;
  let wonPence = 0;
  let biggestWinPence = 0;

  for (const tx of transactions) {
    const amount = Math.abs(tx.amountPence);
    if (tx.type === "stake") {
      stakedPence += amount;
    } else if (tx.type === "payout") {
      wonPence += amount;
      biggestWinPence = Math.max(biggestWinPence, amount);
    }
  }

  const outcomes =
    lobbies && userId ? settledOutcomes(lobbies, userId) : [];

  const played = outcomes.length;
  const won = outcomes.filter(Boolean).length;

  let currentStreak = 0;
  for (const isWin of outcomes) {
    if (!isWin) break;
    currentStreak += 1;
  }

  let bestStreak = 0;
  let run = 0;
  for (const isWin of outcomes) {
    if (isWin) {
      run += 1;
      bestStreak = Math.max(bestStreak, run);
    } else {
      run = 0;
    }
  }

  const inFlight =
    lobbies && userId
      ? lobbiesForUser(lobbies, userId).length - played
      : 0;

  return {
    played,
    won,
    winRatePct: played > 0 ? Math.round((won / played) * 100) : null,
    inFlight: Math.max(inFlight, 0),
    stakedPence,
    wonPence,
    netPence: wonPence - stakedPence,
    biggestWinPence,
    currentStreak,
    bestStreak,
  };
}

/** Recent settled results, newest first — for the form guide. */
export function recentOutcomes(
  lobbies: Lobby[] | null,
  userId: string | undefined,
  limit = 10,
): Array<"win" | "loss"> {
  if (!lobbies || !userId) return [];
  return settledOutcomes(lobbies, userId)
    .slice(0, limit)
    .map((isWin) => (isWin ? "win" : "loss"));
}
