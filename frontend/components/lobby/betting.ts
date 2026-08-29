/**
 * Pure helpers for the spectator betting surface. Server-safe (no hooks, no
 * side effects) — same contract as `meta.ts`.
 *
 * The one rule that governs everything here: this is a PARI-MUTUEL pool. There
 * is no house and no rake, so odds are never fixed at placement time — they are
 * a function of the pool as it stands *right now*, and they move every time
 * anyone bets. That means a projection quoted to the user is an estimate, and
 * the UI has to say so rather than implying a locked-in return.
 *
 * Money is integer pence throughout. Every division that lands on a payout
 * floors, matching the backend's largest-remainder allocation closely enough
 * for a projection while never over-promising a penny.
 */
import type { Bet, BetPool, BetStatus, Membership, PoolRunner } from "@/lib/types";
import type { BadgeVariant } from "@/components/ui";

/** Basis-point scale shared with the backend: 10000 bps == 1.00x == 100%. */
export const ODDS_SCALE = 10_000;

/* --------------------------------------------------------------- display -- */

/** Decimal odds multiplier from bps, e.g. 13333 -> 1.3333. */
export function oddsMultiplier(oddsBps: number): number {
  return oddsBps / ODDS_SCALE;
}

/**
 * Odds as a display string. Zero bps means "unbacked runner" or "empty pool" —
 * a bet placed now would take the whole pool, so the return is unbounded and
 * we render an em-dash rather than a nonsensical "0.00x".
 */
export function formatOddsBps(oddsBps: number): string {
  if (!oddsBps) return "—";
  return `${oddsMultiplier(oddsBps).toFixed(2)}x`;
}

/** Implied probability as a 0..1 fraction, for `<OddsPill probability>`. */
export function impliedProbability(runner: PoolRunner): number {
  return runner.impliedPctBps / ODDS_SCALE;
}

/** Implied win chance as a percentage string, e.g. 7500 -> "75%". */
export function formatImpliedPct(impliedPctBps: number): string {
  if (!impliedPctBps) return "—";
  const pct = impliedPctBps / 100;
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%`;
}

/* ---------------------------------------------------------- bet lifecycle -- */

export function betStatusVariant(status: BetStatus): BadgeVariant {
  switch (status) {
    case "open":
      return "info";
    case "won":
    case "paid":
      return "success";
    case "lost":
      return "danger";
    case "void":
    default:
      return "neutral";
  }
}

const BET_STATUS_LABEL: Record<BetStatus, string> = {
  open: "Open",
  won: "Won",
  paid: "Paid",
  lost: "Lost",
  void: "Void",
};

export function betStatusLabel(status: BetStatus): string {
  return BET_STATUS_LABEL[status] ?? status;
}

/** A bet is resolved once it is no longer open. */
export function isResolved(bet: Bet): boolean {
  return bet.status !== "open";
}

/**
 * Realised profit/loss on a RESOLVED bet, in pence. Open bets have not returned
 * anything yet, so they net zero rather than showing a phantom loss.
 */
export function realisedNetPence(bet: Bet): number {
  if (!isResolved(bet)) return 0;
  return bet.payoutPence - bet.amountPence;
}

/* -------------------------------------------------------------- projection -- */

/**
 * What a stake of `amountPence` on `onUserId` would return if that competitor
 * wins, given the pool as it stands.
 *
 * Crucially this models the bet as ALREADY IN the pool — placing it grows both
 * the total and the backed side, which is exactly why big bets shorten their
 * own odds. Quoting the pre-bet odds would systematically overstate the return.
 *
 * Returns the GROSS payout (stake included), so `gross - amount` is the profit.
 */
export function projectPayoutPence(
  pool: BetPool | null,
  onUserId: string,
  amountPence: number,
): number {
  if (amountPence <= 0) return 0;
  const backedNow = pool?.runners.find((r) => r.userId === onUserId)?.stakedPence ?? 0;
  const totalNow = pool?.totalPence ?? 0;

  const backedAfter = backedNow + amountPence;
  const totalAfter = totalNow + amountPence;

  // Pro-rata share of the whole pool. Floor so we never quote a penny more than
  // the pool can actually pay.
  return Math.floor((totalAfter * amountPence) / backedAfter);
}

/** Projected profit (payout minus stake) for a hypothetical bet. */
export function projectProfitPence(
  pool: BetPool | null,
  onUserId: string,
  amountPence: number,
): number {
  return projectPayoutPence(pool, onUserId, amountPence) - amountPence;
}

/**
 * Effective decimal odds in bps for a hypothetical bet — the projection
 * expressed the same way the pool expresses live odds, so the two can sit side
 * by side without unit confusion.
 */
export function projectOddsBps(
  pool: BetPool | null,
  onUserId: string,
  amountPence: number,
): number {
  if (amountPence <= 0) return 0;
  const payout = projectPayoutPence(pool, onUserId, amountPence);
  return Math.round((payout * ODDS_SCALE) / amountPence);
}

/**
 * Live projected return on an ALREADY-PLACED open bet: its pro-rata slice of
 * the current pool if its runner wins. Unlike `projectPayoutPence`, the stake
 * is already counted in the pool, so nothing is added.
 */
export function liveReturnPence(bet: Bet, pool: BetPool | null): number {
  if (!pool) return bet.amountPence;
  const backed = pool.runners.find((r) => r.userId === bet.onUserId)?.stakedPence ?? 0;
  if (backed <= 0) return bet.amountPence;
  return Math.floor((pool.totalPence * bet.amountPence) / backed);
}

/* -------------------------------------------------------------- the board -- */

/** One row of the book: a competitor and everything staked on them. */
export interface BookRunner {
  userId: string;
  runner: PoolRunner;
  /** 0..1 implied win probability, for OddsPill. */
  probability: number;
  /** The signed-in user's own open stake on this runner, in pence. */
  myStakePence: number;
}

/**
 * Build the book rows in display order: most-backed first, then unbacked
 * runners (which all sit at zero) in stable membership order behind them.
 *
 * Members without a pool entry still get a row — a competitor nobody has backed
 * is the most interesting bet on the board, not an omission.
 */
export function buildBook(
  members: Membership[],
  pool: BetPool | null,
  myBets: Bet[],
  viewerId: string | undefined,
): BookRunner[] {
  const byUser = new Map<string, PoolRunner>();
  for (const r of pool?.runners ?? []) byUser.set(r.userId, r);

  const myStakes = new Map<string, number>();
  for (const bet of myBets) {
    if (bet.status !== "open") continue;
    if (viewerId && bet.bettorUserId !== viewerId) continue;
    myStakes.set(bet.onUserId, (myStakes.get(bet.onUserId) ?? 0) + bet.amountPence);
  }

  // Decorate with the membership index so ties fall back to roster order
  // rather than depending on sort stability.
  const rows = members.map((m, index) => {
    const runner: PoolRunner = byUser.get(m.userId) ?? {
      userId: m.userId,
      stakedPence: 0,
      betCount: 0,
      oddsBps: 0,
      impliedPctBps: 0,
    };
    const row: BookRunner = {
      userId: m.userId,
      runner,
      probability: impliedProbability(runner),
      myStakePence: myStakes.get(m.userId) ?? 0,
    };
    return { row, index };
  });

  rows.sort((a, b) => {
    const diff = b.row.runner.stakedPence - a.row.runner.stakedPence;
    return diff !== 0 ? diff : a.index - b.index;
  });

  return rows.map((r) => r.row);
}

/* ------------------------------------------------------------ my position -- */

/** The viewer's aggregate position on a single lobby. */
export interface LobbyPosition {
  openBets: Bet[];
  resolvedBets: Bet[];
  /** total staked on still-open bets */
  atRiskPence: number;
  /** what the open bets would return at current odds, if every one of them won */
  projectedReturnPence: number;
  /** realised P&L across resolved bets on this lobby */
  realisedNetPence: number;
}

/** Split and total the viewer's bets on one lobby. */
export function lobbyPosition(bets: Bet[], pool: BetPool | null): LobbyPosition {
  const openBets = bets.filter((b) => b.status === "open");
  const resolvedBets = bets.filter((b) => b.status !== "open");

  return {
    openBets,
    resolvedBets,
    atRiskPence: openBets.reduce((sum, b) => sum + b.amountPence, 0),
    projectedReturnPence: openBets.reduce(
      (sum, b) => sum + liveReturnPence(b, pool),
      0,
    ),
    realisedNetPence: resolvedBets.reduce((sum, b) => sum + realisedNetPence(b), 0),
  };
}

/* ------------------------------------------------------------ stake chips -- */

/** Quick-stake presets, in pence. `max` is computed from the wallet at runtime. */
export const STAKE_CHIPS_PENCE = [100, 500, 1000] as const;

/**
 * Clamp a stake to something placeable: a whole number of pence, at least 1p,
 * never more than the wallet holds. Returns 0 when nothing can be staked, which
 * the caller treats as "no bet".
 */
export function clampStakePence(amountPence: number, walletPence: number): number {
  if (!Number.isFinite(amountPence)) return 0;
  const whole = Math.floor(amountPence);
  if (whole < 1) return 0;
  return Math.min(whole, Math.max(walletPence, 0));
}

/** Whether betting is open on a lobby, from the pool's own view of the world. */
export function isBettingOpen(pool: BetPool | null): boolean {
  return pool !== null && !pool.locked;
}
