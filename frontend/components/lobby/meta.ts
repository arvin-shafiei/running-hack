/**
 * Presentational helpers shared across the game-loop screens (browse, room,
 * challenges, verify). Pure functions + status→variant maps — no side effects,
 * safe to import from server or client components.
 *
 * The status→variant maps mirror the table in frontend/DESIGN.md so every screen
 * badges a domain status the same way.
 */
import type { BadgeVariant } from "@/components/ui";
import type {
  Challenge,
  ChallengeType,
  LobbyStatus,
  Membership,
  Result,
  StakeStatus,
  TrackingMode,
  VerificationStatus,
} from "@/lib/types";

/** The three modes TrackerPanel understands (owned by the TRACK agent). */
export type TrackerMode = "pushup" | "starjump" | "run";

/* ------------------------------------------------------- status → variant -- */

export function lobbyStatusVariant(status: LobbyStatus): BadgeVariant {
  switch (status) {
    case "open":
      return "success";
    case "locked":
      return "info";
    case "active":
      return "brand";
    case "settling":
      return "pot";
    case "cancelled":
      return "danger";
    case "settled":
    default:
      return "neutral";
  }
}

export function stakeStatusVariant(status: StakeStatus): BadgeVariant {
  switch (status) {
    case "paid":
      return "success";
    case "pending":
      return "pot";
    case "forfeit":
      return "danger";
    case "refunded":
    default:
      return "neutral";
  }
}

export function verificationStatusVariant(
  status: VerificationStatus,
): BadgeVariant {
  switch (status) {
    case "approved":
      return "success";
    case "rejected":
      return "danger";
    case "pending":
    default:
      return "pot";
  }
}

/* --------------------------------------------------------------- labels --- */

const TITLE_CASE: Record<string, string> = {
  open: "Open",
  locked: "Locked",
  active: "Live",
  settling: "Settling",
  settled: "Settled",
  cancelled: "Cancelled",
  paid: "Staked",
  pending: "Unpaid",
  refunded: "Refunded",
  forfeit: "Forfeit",
  approved: "Approved",
  rejected: "Rejected",
};

/** A human label for any domain status string (falls back to Title Case). */
export function statusLabel(status: string): string {
  return (
    TITLE_CASE[status] ??
    status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " ")
  );
}

export function challengeTypeLabel(type: ChallengeType): string {
  switch (type) {
    case "pushup":
      return "Push-ups";
    case "run":
      return "Run";
    case "plank":
      return "Plank";
    case "custom":
    default:
      return "Custom";
  }
}

export function trackingModeLabel(mode: TrackingMode): string {
  switch (mode) {
    case "browser_model":
      return "Auto — on-camera model";
    case "manual":
      return "Manual entry";
    case "honor":
    default:
      return "Honor system";
  }
}

/** "Highest wins" / "Fastest wins" depending on the win rule + unit. */
export function winRuleLabel(challenge: {
  higherWins: boolean;
  unit: string;
}): string {
  if (challenge.higherWins) return "Highest wins";
  return challenge.unit === "seconds" ? "Fastest wins" : "Lowest wins";
}

/**
 * Map a challenge definition to the TrackerPanel mode it should record with.
 * Runs map to GPS, star-jump/jumping-jack titles to the star-jump counter, and
 * everything else (rep work) defaults to the push-up counter.
 */
export function trackerModeForChallenge(
  challenge: Challenge | undefined,
): TrackerMode {
  if (!challenge) return "pushup";

  // `type` is authoritative — it is what the challenge was created as. Title
  // keywords are only a fallback for free-text challenges, because they
  // misfire otherwise: "Push-up Sprint" is a rep challenge, not a run.
  const title = challenge.title.toLowerCase();
  if (challenge.type === "run") return "run";
  if (challenge.type === "pushup" || challenge.type === "plank") {
    // Rep/hold work is never a run. Star jumps ship under the pushup type, so
    // the title still picks between the two rep counters.
    return STAR_JUMP_TITLE.test(title) ? "starjump" : "pushup";
  }

  // "custom" only: nothing authoritative to go on, so fall back to the title.
  if (challenge.unit === "miles" || RUN_TITLE.test(title)) return "run";
  if (STAR_JUMP_TITLE.test(title)) return "starjump";
  return "pushup";
}

const RUN_TITLE = /\b(run|jog|mile|sprint|dash|5k|10k|marathon)\b/;
const STAR_JUMP_TITLE = /star ?jump|jumping ?jack|\bjack(s|ing)?\b/;

/* ------------------------------------------------------------ quantities -- */

/** Trim a measured value to a clean string (no trailing zeros). */
export function formatQuantity(value: number, unit: string): string {
  const rounded =
    Number.isInteger(value) || Math.abs(value) >= 1000
      ? Math.round(value).toString()
      : value.toFixed(2).replace(/\.?0+$/, "");
  return `${rounded} ${unit}`;
}

/** A member's submitted result as a display string, or a dash placeholder. */
export function resultDisplay(result: Result | null | undefined): string {
  if (!result) return "—";
  return formatQuantity(result.value, result.unit);
}

/* ---------------------------------------------------------- pot + ranking -- */

export function countPaid(members: Membership[]): number {
  return members.filter((m) => m.stakeStatus === "paid").length;
}

/** Derived pot: sum of paid stakes. Prefer the API's `potPence` when present. */
export function derivePotPence(
  members: Membership[],
  stakePence: number,
): number {
  return countPaid(members) * stakePence;
}

export interface RankedMember {
  member: Membership;
  /** 1-based rank among members who have submitted a result; null otherwise. */
  rank: number | null;
}

/**
 * Order members for the scoreboard: those with results first (best per the win
 * rule), then everyone still to submit — owner floated ahead among ties.
 */
export function rankMembers(
  members: Membership[],
  higherWins: boolean,
): RankedMember[] {
  const withResult = members.filter((m) => m.result);
  const withoutResult = members.filter((m) => !m.result);

  withResult.sort((a, b) => {
    const av = a.result!.value;
    const bv = b.result!.value;
    return higherWins ? bv - av : av - bv;
  });

  const ranked: RankedMember[] = withResult.map((member, i) => ({
    member,
    rank: i + 1,
  }));

  withoutResult.sort((a, b) => {
    if (a.role === b.role) return 0;
    return a.role === "owner" ? -1 : 1;
  });

  return [...ranked, ...withoutResult.map((member) => ({ member, rank: null }))];
}
