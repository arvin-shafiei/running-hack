/**
 * Domain & transport types — a 1:1 mirror of ARCHITECTURE.md §2 (domain model)
 * and §6 (response envelope + error shape).
 *
 * Contract rules honored here:
 * - All ids are string UUIDs.
 * - All money is integer **pence** (GBP) — never floats. (Result.value is the
 *   one exception: it is a measured quantity, e.g. miles/seconds/reps.)
 * - All timestamps are RFC3339 strings (UTC).
 * - Schemas are additive: new fields are optional and never repurpose old ones.
 */

/* ------------------------------------------------------------------ enums -- */

export type UserRole = "user" | "admin";

export type ChallengeType = "pushup" | "run" | "plank" | "custom";
export type ChallengeUnit = "reps" | "miles" | "seconds";
export type TrackingMode = "browser_model" | "manual" | "honor";

export type LobbyVisibility = "public" | "private";
export type LobbyStatus =
  | "open"
  | "locked"
  | "active"
  | "settling"
  | "settled"
  | "cancelled";

export type MembershipRole = "owner" | "member";
export type StakeStatus = "pending" | "paid" | "refunded" | "forfeit";

export type VerificationKind = "result" | "identity" | "dispute";
export type VerificationStatus = "pending" | "approved" | "rejected";
export type EvidenceType = "browser_model" | "video" | "photo" | "note";
export type VoteDecision = "approve" | "reject";

export type TransactionType = "stake" | "payout" | "refund";
export type TransactionStatus = "settled";

/* --------------------------------------------------------------- entities -- */

export interface User {
  id: string;
  email: string;
  displayName: string;
  /** optional */
  avatarUrl?: string;
  /** global roles: "user" | "admin" */
  roles: UserRole[];
  /** play-money wallet balance, in pence */
  walletPence: number;
  createdAt: string;
}

/** A *definition* of an activity. */
export interface Challenge {
  id: string;
  type: ChallengeType;
  title: string;
  description: string;
  unit: ChallengeUnit;
  /** true: more is better (reps); false: less is better (time) */
  higherWins: boolean;
  trackingMode: TrackingMode;
  /** userId */
  createdBy: string;
  createdAt: string;
}

export interface Result {
  value: number;
  unit: string;
  submittedAt: string;
  verified: boolean;
}

/** A user's seat in a lobby (embedded in Lobby.members). */
export interface Membership {
  userId: string;
  role: MembershipRole;
  joinedAt: string;
  stakeStatus: StakeStatus;
  /** nil until submitted */
  result: Result | null;
}

/** An *instance* where people compete on a challenge and stake money. */
export interface Lobby {
  id: string;
  challengeId: string;
  name: string;
  visibility: LobbyVisibility;
  /** for private lobbies (empty for public) */
  joinCode: string;
  /** per-member stake, in pence */
  stakePence: number;
  currency: string;
  maxMembers: number;
  status: LobbyStatus;
  members: Membership[];
  /** set when settled */
  winnerUserId: string;
  createdBy: string;
  createdAt: string;
  /** optional */
  startsAt?: string;
  /** optional */
  endsAt?: string;
  /**
   * DERIVED = sum of paid stakes (not stored). The API includes it on
   * single-lobby responses (GET /lobbies/{id}); it may be absent in list
   * responses, hence optional.
   */
  potPence?: number;
}

export interface Evidence {
  type: EvidenceType;
  /** e.g. { "reps": 42, "modelConfidence": 0.91 } */
  payload: Record<string, unknown>;
}

export interface Vote {
  reviewerId: string;
  decision: VoteDecision;
  note: string;
  at: string;
}

/** A request to prove a claim before payout. */
export interface Verification {
  id: string;
  lobbyId: string;
  /** claimant */
  userId: string;
  kind: VerificationKind;
  evidence: Evidence;
  status: VerificationStatus;
  requiredApprovals: number;
  votes: Vote[];
  createdAt: string;
  /** optional */
  resolvedAt?: string;
}

/** Wallet ledger entry — append only. */
export interface Transaction {
  id: string;
  userId: string;
  /** optional */
  lobbyId?: string;
  type: TransactionType;
  /** positive = credit, negative = debit */
  amountPence: number;
  status: TransactionStatus;
  createdAt: string;
}

/* -------------------------------------------------- request/response shapes -- */

export interface AuthPayload {
  user: User;
  token: string;
}

export interface RegisterInput {
  email: string;
  displayName: string;
}

export interface LoginInput {
  email: string;
}

export interface CreateChallengeInput {
  type: ChallengeType;
  title: string;
  description: string;
  unit: ChallengeUnit;
  higherWins: boolean;
  trackingMode: TrackingMode;
}

export interface CreateLobbyInput {
  challengeId: string;
  name: string;
  visibility: LobbyVisibility;
  stakePence: number;
  maxMembers: number;
}

export interface JoinRandomInput {
  challengeId?: string;
  maxStakePence?: number;
}

export interface LobbyQuery {
  status?: LobbyStatus;
  visibility?: LobbyVisibility;
  challengeId?: string;
}

export interface JoinLobbyInput {
  joinCode?: string;
}

export interface SubmitResultInput {
  value: number;
}

export interface CreateVerificationInput {
  kind: VerificationKind;
  evidence: Evidence;
}

export interface VoteInput {
  decision: VoteDecision;
  note?: string;
}

/* ------------------------------------------------------- error envelope -- */

/** Error codes returned by the API (ARCHITECTURE.md §6). */
export type ApiErrorCode =
  | "not_found"
  | "forbidden"
  | "bad_request"
  | "conflict"
  | "unauthorized";

/** Wire shape of an error response: `{ "error": { code, message } }`. */
export interface ApiErrorEnvelope {
  error: {
    code: ApiErrorCode;
    message: string;
  };
}
