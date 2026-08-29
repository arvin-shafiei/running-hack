/**
 * flow.ts — the single source of truth for "what do I do now?" in a lobby.
 *
 * The lobby room has one job during the demo: stake in -> record -> settle ->
 * paid. Every panel on the page used to decide independently whether it should
 * render, which is how the page ended up showing a camera recorder in a lobby
 * whose backend refuses results. This module collapses all of that into one
 * derivation so the page can never contradict itself.
 *
 * BACKEND TRUTH (backend/internal/service/lobby.go SubmitResult): results are
 * ONLY accepted while the lobby is `locked` or `active`. An `open` lobby returns
 * 409 "lobby is not accepting results". `canRecord` below encodes exactly that,
 * so we never let a user complete a full camera run that the server will reject.
 *
 * Pure functions only — no React, no side effects.
 */
import type { Lobby, Membership, User } from "@/lib/types";

/* ------------------------------------------------------------------ steps -- */

/**
 * The four stages of the money loop, in order. `stage` is what the step
 * indicator renders; `step` is the finer-grained state that picks the copy and
 * the primary action.
 */
export type FlowStage = "stake" | "record" | "settle" | "paid";

export const FLOW_STAGES: readonly FlowStage[] = [
  "stake",
  "record",
  "settle",
  "paid",
] as const;

export const STAGE_LABEL: Record<FlowStage, string> = {
  stake: "Stake in",
  record: "Record",
  settle: "Settle",
  paid: "Paid out",
};

export type FlowStep =
  /** Anonymous visitor — must sign in before anything else. */
  | "signIn"
  /** Signed in, seat available, can afford it. */
  | "join"
  /** Signed in, wants in, but the wallet is short. */
  | "joinBlockedFunds"
  /** Signed in, seat wanted, but every seat is taken. */
  | "joinBlockedFull"
  /** Watching only — lobby moved past joining and the viewer isn't a member. */
  | "spectate"
  /** Member, lobby still open: the backend won't take results until it locks. */
  | "waitingForLock"
  /** Member, lobby open, viewer owns it: they hold the key. */
  | "ownerShouldLock"
  /** Member, lobby locked/active, no result yet: THE moment. */
  | "record"
  /** Member has posted; others still owe a result. */
  | "waitingForOthers"
  /** Everyone has posted; the owner needs to settle. */
  | "ownerShouldSettle"
  /** Everyone has posted; a non-owner waits on the owner. */
  | "waitingForSettle"
  /** Settled — viewer won. */
  | "won"
  /** Settled — viewer competed and lost. */
  | "lost"
  /** Settled — viewer was a spectator. */
  | "settledSpectator"
  /** Cancelled lobby: terminal, nothing to do. */
  | "cancelled";

/** Which stage a step belongs to (drives the step indicator). */
const STEP_STAGE: Record<FlowStep, FlowStage> = {
  signIn: "stake",
  join: "stake",
  joinBlockedFunds: "stake",
  joinBlockedFull: "stake",
  spectate: "stake",
  waitingForLock: "record",
  ownerShouldLock: "record",
  record: "record",
  waitingForOthers: "settle",
  ownerShouldSettle: "settle",
  waitingForSettle: "settle",
  won: "paid",
  lost: "paid",
  settledSpectator: "paid",
  cancelled: "paid",
};

/* ------------------------------------------------------------------ shape -- */

export interface FlowState {
  step: FlowStep;
  stage: FlowStage;
  /** Index into FLOW_STAGES — what the step indicator highlights. */
  stageIndex: number;

  /* --- role facts, derived once so no panel re-derives them differently --- */
  isAnonymous: boolean;
  isMember: boolean;
  isOwner: boolean;
  isSettled: boolean;
  isCancelled: boolean;
  isTerminal: boolean;

  /* --- capability gates: what the BACKEND will actually accept right now --- */
  canJoin: boolean;
  canLeave: boolean;
  /** True only when `POST /result` will succeed: member + locked|active. */
  canRecord: boolean;
  canLock: boolean;
  canSettle: boolean;

  /* ------------------------------------------------- progress + narrative -- */
  /** How many members have posted a result. */
  posted: number;
  /** How many members are in the lobby (the denominator for "3 of 5"). */
  fieldSize: number;
  /** True once every member has a result — the cue to settle. */
  allPosted: boolean;
  /** This viewer's own result, when they have one. */
  myResult: Membership["result"] | null;

  /** One short sentence: what is happening right now. */
  headline: string;
  /** One line of "so do this" guidance under the headline. */
  detail: string;
}

/* ------------------------------------------------------------- derivation -- */

export interface DeriveFlowInput {
  lobby: Lobby;
  /** The signed-in viewer, or null when anonymous. */
  viewer: User | null;
  /** Session gate — anything other than "authenticated" is a spectator. */
  authenticated: boolean;
}

export function deriveFlow({
  lobby,
  viewer,
  authenticated,
}: DeriveFlowInput): FlowState {
  const isAnonymous = !authenticated || !viewer;
  const membership = viewer
    ? (lobby.members.find((m) => m.userId === viewer.id) ?? null)
    : null;
  const isMember = Boolean(membership);
  const isOwner =
    Boolean(viewer) &&
    (lobby.createdBy === viewer!.id ||
      membership?.role === "owner" ||
      viewer!.roles.includes("admin"));

  const isSettled = lobby.status === "settled";
  const isCancelled = lobby.status === "cancelled";
  const isTerminal = isSettled || isCancelled;
  const isOpen = lobby.status === "open";
  // The backend's result window. Keep this expression in one place — the whole
  // point of this module is that nothing else gets to guess.
  const acceptsResults = lobby.status === "locked" || lobby.status === "active";

  const isFull = lobby.members.length >= lobby.maxMembers;
  const canAfford = (viewer?.walletPence ?? 0) >= lobby.stakePence;

  const fieldSize = lobby.members.length;
  const posted = lobby.members.filter((m) => m.result).length;
  const allPosted = fieldSize > 0 && posted === fieldSize;
  const myResult = membership?.result ?? null;

  const canJoin = !isAnonymous && !isMember && isOpen && !isFull;
  const canLeave = isMember && isOpen && !isOwner;
  const canRecord = isMember && acceptsResults;
  const canLock = isOwner && isOpen;
  const canSettle = isOwner && acceptsResults;

  const step = pickStep({
    isAnonymous,
    isMember,
    isOwner,
    isSettled,
    isCancelled,
    isOpen,
    isFull,
    canAfford,
    acceptsResults,
    hasResult: Boolean(myResult),
    allPosted,
    viewerWon: Boolean(viewer && lobby.winnerUserId === viewer.id),
  });

  const stage = STEP_STAGE[step];

  return {
    step,
    stage,
    stageIndex: FLOW_STAGES.indexOf(stage),
    isAnonymous,
    isMember,
    isOwner,
    isSettled,
    isCancelled,
    isTerminal,
    canJoin,
    canLeave,
    canRecord,
    canLock,
    canSettle,
    posted,
    fieldSize,
    allPosted,
    myResult,
    ...NARRATIVE[step](posted, fieldSize),
  };
}

interface StepFacts {
  isAnonymous: boolean;
  isMember: boolean;
  isOwner: boolean;
  isSettled: boolean;
  isCancelled: boolean;
  isOpen: boolean;
  isFull: boolean;
  canAfford: boolean;
  acceptsResults: boolean;
  hasResult: boolean;
  allPosted: boolean;
  viewerWon: boolean;
}

function pickStep(f: StepFacts): FlowStep {
  if (f.isCancelled) return "cancelled";

  if (f.isSettled) {
    if (!f.isMember) return "settledSpectator";
    return f.viewerWon ? "won" : "lost";
  }

  if (!f.isMember) {
    if (f.isAnonymous) return f.isOpen ? "signIn" : "spectate";
    if (!f.isOpen) return "spectate";
    if (f.isFull) return "joinBlockedFull";
    if (!f.canAfford) return "joinBlockedFunds";
    return "join";
  }

  // --- member from here down ---

  // Open: the server refuses results. The lobby must lock first, so the honest
  // instruction is "wait" (or "lock it") — never "record".
  if (f.isOpen) return f.isOwner ? "ownerShouldLock" : "waitingForLock";

  if (f.acceptsResults) {
    if (!f.hasResult) return "record";
    if (!f.allPosted) return "waitingForOthers";
    return f.isOwner ? "ownerShouldSettle" : "waitingForSettle";
  }

  // `settling` — a transient server state; treat it as "the payout is coming".
  return "waitingForSettle";
}

/* -------------------------------------------------------------- narrative -- */

type Narrative = (posted: number, field: number) => {
  headline: string;
  detail: string;
};

const NARRATIVE: Record<FlowStep, Narrative> = {
  signIn: () => ({
    headline: "Sign in to take a seat",
    detail: "Seats are open. You need an account to stake in and compete.",
  }),
  join: () => ({
    headline: "Stake in to claim your seat",
    detail: "Your buy-in joins the pot. Winner takes all of it.",
  }),
  joinBlockedFunds: () => ({
    headline: "Not enough in your wallet",
    detail: "Top up to cover the buy-in, then claim a seat.",
  }),
  joinBlockedFull: () => ({
    headline: "Every seat is taken",
    detail: "You can still back a competitor on the book below.",
  }),
  spectate: () => ({
    headline: "You're watching this one",
    detail: "Joining has closed, but the book is live — back a competitor.",
  }),
  waitingForLock: () => ({
    headline: "Waiting for the owner to lock the lobby",
    detail:
      "Your stake is in. Only the owner can start this heat — recording opens the moment they lock it.",
  }),
  ownerShouldLock: (posted, field) => ({
    headline: "Lock the lobby to start recording",
    detail: `${field} ${field === 1 ? "player has" : "players have"} staked in. Locking closes the seats and opens the recorder for everyone.`,
  }),
  record: () => ({
    headline: "Record your result",
    detail: "The recorder is set to this challenge. Post a number to compete.",
  }),
  waitingForOthers: (posted, field) => ({
    headline: `${posted} of ${field} have posted`,
    detail: "Your result is in. The pot pays out once the owner settles.",
  }),
  ownerShouldSettle: () => ({
    headline: "Everyone has posted — settle the pot",
    detail: "Settling picks the winner and pays out instantly.",
  }),
  waitingForSettle: (posted, field) => ({
    headline:
      posted >= field && field > 0
        ? "All results are in — waiting on the owner"
        : "Waiting on the owner to settle",
    detail: "The winner is paid the moment the owner settles.",
  }),
  won: () => ({
    headline: "You won the pot",
    detail: "The full pot has landed in your wallet.",
  }),
  lost: () => ({
    headline: "Settled — you didn't take this one",
    detail: "Your stake went to the winner. Find another lobby.",
  }),
  settledSpectator: () => ({
    headline: "This lobby has settled",
    detail: "The pot has been paid out to the winner.",
  }),
  cancelled: () => ({
    headline: "This lobby was cancelled",
    detail: "Every stake was refunded. Nothing is owed.",
  }),
};

/* -------------------------------------------------- progress presentation -- */

/** "3 of 5 have posted" — the phrase that replaces a blank waiting screen. */
export function postedLabel(posted: number, field: number): string {
  return `${posted} of ${field} ${field === 1 ? "has" : "have"} posted`;
}

/** Members who still owe a result, for a "waiting on…" list. */
export function pendingMembers(members: Membership[]): Membership[] {
  return members.filter((m) => !m.result);
}
