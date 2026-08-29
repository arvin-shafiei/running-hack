/**
 * The social / callout layer: live standings, head-to-head rivalries, streaks,
 * callouts and the share surface. Colocated helpers in the same spirit as
 * `components/lobby/*` — these compose the shared `@/components/ui` primitives
 * rather than restyling them.
 */
export { Leaderboard } from "./Leaderboard";
export type { LeaderboardProps } from "./Leaderboard";

export { ShareSheet } from "./ShareSheet";
export type { ShareSheetProps } from "./ShareSheet";

export { CalloutDialog } from "./CalloutDialog";
export type { CalloutDialogProps } from "./CalloutDialog";

export { RivalriesStrip } from "./RivalriesStrip";
export type { RivalriesStripProps } from "./RivalriesStrip";

export { StreakCard } from "./StreakCard";
export type { StreakCardProps } from "./StreakCard";

export { useSocialGraph } from "./useSocialGraph";
export type { SocialGraph } from "./useSocialGraph";

export { useCopy, copyText } from "./useCopy";
export type { CopyState } from "./useCopy";

export {
  buildLeaderboard,
  snapshotRanks,
  computeRivalries,
  computeStreak,
  decidedLobbies,
  lobbiesForUser,
  opponentIds,
  recordLabel,
  rivalryEdge,
  EMPTY_STREAK,
} from "./stats";
export type {
  LeaderboardRow,
  Movement,
  Rivalry,
  RivalryEdge,
  StreakSummary,
} from "./stats";
