/**
 * Social derivations — rivalries, streaks and head-to-head records computed
 * purely from lobbies the signed-in user appears in. Pure + server-safe, in the
 * same spirit as `components/lobby/meta.ts`.
 *
 * There is no results/history endpoint, so every figure here is derived from
 * `GET /lobbies` filtered to the viewer's memberships. That means a lobby only
 * counts once it is `settled` and carries a `winnerUserId`.
 */
import type { Lobby, Membership } from "@/lib/types";

/* ------------------------------------------------------------ settled set -- */

/** Lobbies that have a decided outcome — the only ones a record can use. */
export function decidedLobbies(lobbies: Lobby[]): Lobby[] {
  return lobbies.filter(
    (l) => l.status === "settled" && Boolean(l.winnerUserId),
  );
}

/** Only the lobbies `userId` actually held a seat in. */
export function lobbiesForUser(lobbies: Lobby[], userId: string): Lobby[] {
  return lobbies.filter((l) => l.members.some((m) => m.userId === userId));
}

/**
 * Oldest-first by settle time. `endsAt` is the closest thing to a settled
 * timestamp the domain exposes; `createdAt` is the stable fallback.
 */
function chronological(lobbies: Lobby[]): Lobby[] {
  return [...lobbies].sort(
    (a, b) => settledAtMs(a) - settledAtMs(b),
  );
}

function settledAtMs(lobby: Lobby): number {
  const raw = lobby.endsAt ?? lobby.createdAt;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/* ---------------------------------------------------------------- streaks -- */

export interface StreakSummary {
  /** Consecutive wins up to and including the most recent decided lobby. */
  current: number;
  /** Longest run of consecutive wins ever recorded. */
  best: number;
  /** True when the most recent decided lobby was a loss (streak just broke). */
  broken: boolean;
  /** Decided lobbies counted. */
  played: number;
  wins: number;
  losses: number;
}

export const EMPTY_STREAK: StreakSummary = {
  current: 0,
  best: 0,
  broken: false,
  played: 0,
  wins: 0,
  losses: 0,
};

/**
 * Current + best win streak across the user's decided lobbies, oldest first.
 * A loss resets the current streak; the best streak is the longest run seen.
 */
export function computeStreak(
  lobbies: Lobby[],
  userId: string,
): StreakSummary {
  const mine = chronological(decidedLobbies(lobbiesForUser(lobbies, userId)));
  if (mine.length === 0) return EMPTY_STREAK;

  let current = 0;
  let best = 0;
  let wins = 0;

  for (const lobby of mine) {
    if (lobby.winnerUserId === userId) {
      current += 1;
      wins += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }

  const last = mine[mine.length - 1]!;
  return {
    current,
    best,
    broken: last.winnerUserId !== userId,
    played: mine.length,
    wins,
    losses: mine.length - wins,
  };
}

/* -------------------------------------------------------------- rivalries -- */

export interface Rivalry {
  /** The opponent's user id. */
  userId: string;
  /** Lobbies where both competed and an outcome was decided. */
  played: number;
  /** Decided lobbies the viewer won. */
  wins: number;
  /** Decided lobbies the opponent won. */
  losses: number;
  /**
   * Decided lobbies where a third player took the pot — both lost, so neither
   * side of the head-to-head is credited.
   */
  draws: number;
  /** Total pence the viewer staked across every meeting (decided or not). */
  stakedPence: number;
  /** Most recent meeting, RFC3339, for ordering ties. */
  lastMetAt: string;
}

/**
 * Head-to-head records against everyone the user has shared a lobby with,
 * ranked by how often they have met (then by recency).
 *
 * `wins`/`losses` only count lobbies where one of the two actually won — a
 * lobby taken by a third player is a `draw` for this pairing.
 */
export function computeRivalries(
  lobbies: Lobby[],
  userId: string,
): Rivalry[] {
  const mine = lobbiesForUser(lobbies, userId);
  const byOpponent = new Map<string, Rivalry>();

  for (const lobby of mine) {
    const decided =
      lobby.status === "settled" && Boolean(lobby.winnerUserId);
    const metAt = lobby.endsAt ?? lobby.createdAt;

    for (const member of lobby.members) {
      if (member.userId === userId) continue;

      const existing =
        byOpponent.get(member.userId) ??
        ({
          userId: member.userId,
          played: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          stakedPence: 0,
          lastMetAt: metAt,
        } satisfies Rivalry);

      existing.stakedPence += lobby.stakePence;
      if (new Date(metAt).getTime() > new Date(existing.lastMetAt).getTime()) {
        existing.lastMetAt = metAt;
      }

      if (decided) {
        existing.played += 1;
        if (lobby.winnerUserId === userId) existing.wins += 1;
        else if (lobby.winnerUserId === member.userId) existing.losses += 1;
        else existing.draws += 1;
      }

      byOpponent.set(member.userId, existing);
    }
  }

  return [...byOpponent.values()].sort((a, b) => {
    if (b.played !== a.played) return b.played - a.played;
    return new Date(b.lastMetAt).getTime() - new Date(a.lastMetAt).getTime();
  });
}

/** Every distinct opponent id, most-met first — the callout roster. */
export function opponentIds(lobbies: Lobby[], userId: string): string[] {
  return computeRivalries(lobbies, userId).map((r) => r.userId);
}

/** "3–1" style record, using an en-dash. Draws are omitted when zero. */
export function recordLabel(rivalry: Rivalry): string {
  const base = `${rivalry.wins}–${rivalry.losses}`;
  return rivalry.draws > 0 ? `${base}–${rivalry.draws}` : base;
}

/** Who is ahead in a head-to-head, for tinting the record. */
export type RivalryEdge = "ahead" | "behind" | "level";

export function rivalryEdge(rivalry: Rivalry): RivalryEdge {
  if (rivalry.wins > rivalry.losses) return "ahead";
  if (rivalry.wins < rivalry.losses) return "behind";
  return "level";
}

/* ----------------------------------------------------------- leaderboard -- */

export type Movement = "up" | "down" | "same" | "new";

export interface LeaderboardRow {
  member: Membership;
  /** 1-based standing among members with a submitted result; null if none. */
  rank: number | null;
  /** Change since the previous snapshot. */
  movement: Movement;
  /** How many places moved (0 when `movement` is "same" or "new"). */
  delta: number;
}

/**
 * Rank members for the live board and diff against a previous ordering so the
 * UI can show movement arrows.
 *
 * `previousRanks` maps userId -> rank from the last snapshot. A member absent
 * from it is "new"; one whose rank number fell is "up" (rank 1 is best).
 */
export function buildLeaderboard(
  members: Membership[],
  higherWins: boolean,
  previousRanks?: Map<string, number>,
): LeaderboardRow[] {
  const withResult = members.filter((m) => m.result);
  const withoutResult = members.filter((m) => !m.result);

  withResult.sort((a, b) => {
    const av = a.result!.value;
    const bv = b.result!.value;
    return higherWins ? bv - av : av - bv;
  });

  // Ties share a rank ("1, 1, 3") so a dead heat never looks decided.
  const ranks: number[] = [];
  withResult.forEach((member, i) => {
    const prev = withResult[i - 1];
    const tied =
      prev !== undefined && prev.result!.value === member.result!.value;
    ranks.push(tied ? ranks[i - 1]! : i + 1);
  });

  const rows: LeaderboardRow[] = withResult.map((member, i) => {
    const rank = ranks[i]!;
    const before = previousRanks?.get(member.userId);
    let movement: Movement = "same";
    let delta = 0;
    if (previousRanks === undefined || previousRanks.size === 0) {
      movement = "same";
    } else if (before === undefined) {
      movement = "new";
    } else if (before > rank) {
      movement = "up";
      delta = before - rank;
    } else if (before < rank) {
      movement = "down";
      delta = rank - before;
    }
    return { member, rank, movement, delta };
  });

  withoutResult.sort((a, b) => {
    if (a.role === b.role) return 0;
    return a.role === "owner" ? -1 : 1;
  });

  return [
    ...rows,
    ...withoutResult.map<LeaderboardRow>((member) => ({
      member,
      rank: null,
      movement: "same",
      delta: 0,
    })),
  ];
}

/** Snapshot the current standings so the next build can diff against them. */
export function snapshotRanks(rows: LeaderboardRow[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.rank !== null) map.set(row.member.userId, row.rank);
  }
  return map;
}
