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

export type TransactionType =
  | "stake"
  | "payout"
  | "refund"
  | "deposit"
  | "withdrawal"
  | "bet"
  | "bet_payout";
export type TransactionStatus = "settled";

/**
 * Lifecycle of a spectator wager. `won` is reserved by the backend for a
 * resolved-but-uncredited state; a settled winning bet lands on `paid`.
 */
export type BetStatus = "open" | "won" | "lost" | "void" | "paid";

/* --------------------------------------------------------------- entities -- */

/**
 * Public account view. The backend stores a salted password hash/salt on the
 * user, but they are NEVER serialized to the API — so they are intentionally
 * absent from this type.
 */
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
  /** optional proof captured client-side (Wave 2 §C) */
  evidence?: Evidence;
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

/**
 * Non-sensitive card metadata stored on a `deposit` transaction. The full card
 * number is never transmitted to or stored by the backend — only these fields.
 */
export interface CardMetadata {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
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
  /** present on `deposit` transactions (brand/last4/exp only) */
  card?: CardMetadata;
}

/* ------------------------------------------------------------------ bets -- */

/**
 * A spectator wager: a non-competitor backs one competitor in a lobby. Every
 * lobby has ONE pari-mutuel pool — no house, no rake — so odds are never fixed
 * at placement time. They float with the pool until the lobby locks.
 */
export interface Bet {
  id: string;
  lobbyId: string;
  bettorUserId: string;
  /** the competitor being backed */
  onUserId: string;
  amountPence: number;
  status: BetStatus;
  /**
   * Decimal odds in basis points (10000 = 1.00x = stake returned), written only
   * when the bet resolves. Zero while open — live odds come from `BetPool`.
   */
  oddsBps: number;
  /** gross return credited on settle, in pence */
  payoutPence: number;
  createdAt: string;
  /** empty string while the bet is open */
  settledAt: string;
}

/** One competitor's slice of the pari-mutuel pool. */
export interface PoolRunner {
  userId: string;
  /** total backed onto this competitor, in pence */
  stakedPence: number;
  betCount: number;
  /**
   * Live decimal return per unit staked if this competitor wins, in bps.
   * Zero means unbacked (or an empty pool) — render "—", never "0.00x".
   */
  oddsBps: number;
  /** pool-implied win probability in bps (10000 = 100%); zero when unbacked */
  impliedPctBps: number;
}

/** DERIVED live odds board for a lobby — computed on read, never persisted. */
export interface BetPool {
  lobbyId: string;
  totalPence: number;
  betCount: number;
  runners: PoolRunner[];
  /** true once the lobby stops accepting bets (i.e. status !== "open") */
  locked: boolean;
}

/** A bettor's aggregate P&L across their whole betting history. */
export interface BetSummary {
  betCount: number;
  openCount: number;
  wonCount: number;
  lostCount: number;
  /** total ever staked, including open bets */
  stakedPence: number;
  /** staked on still-open bets */
  atRiskPence: number;
  /** gross credited back from resolved bets */
  returnedPence: number;
  /** returned minus staked, on resolved bets only */
  netPence: number;
}

/* -------------------------------------------------- request/response shapes -- */

export interface AuthPayload {
  user: User;
  token: string;
}

export interface RegisterInput {
  email: string;
  displayName: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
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
  /** optional client-side proof (Wave 2 §C); missing evidence still submits */
  evidence?: Evidence;
}

/* --------------------------------------------------------------- wallet -- */

/**
 * Non-sensitive card fields the deposit form derives client-side after a local
 * Luhn + expiry check. The full card number is NEVER sent to the backend.
 */
export interface CardInput {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

/** POST /api/v1/wallet/deposit body. Mock payment — no real money is charged. */
export interface DepositInput {
  amountPence: number;
  card: CardInput;
}

/** POST /api/v1/wallet/withdraw body. */
export interface WithdrawInput {
  amountPence: number;
}

/** Response of deposit/withdraw: the updated user + the recorded ledger entry. */
export interface WalletPayload {
  user: User;
  transaction: Transaction;
}

/** Response of GET /api/v1/wallet: balance + full ledger. */
export interface WalletSummary {
  balancePence: number;
  transactions: Transaction[];
}

/* ------------------------------------------------------------ bet inputs -- */

/** POST /api/v1/lobbies/{id}/bets body. */
export interface PlaceBetInput {
  onUserId: string;
  amountPence: number;
}

/** Response of place/cancel: the bet plus the recomputed pool, in one round trip. */
export interface BetMutationPayload {
  bet: Bet;
  pool: BetPool;
}

/** Response of GET /api/v1/lobbies/{id}/bets. */
export interface LobbyBetsPayload {
  bets: Bet[];
  pool: BetPool;
}

/** Response of GET /api/v1/users/{id}/bets. */
export interface UserBetsPayload {
  bets: Bet[];
  summary: BetSummary;
}

export interface CreateVerificationInput {
  kind: VerificationKind;
  evidence: Evidence;
}

export interface VoteInput {
  decision: VoteDecision;
  note?: string;
}

/* ----------------------------------------------------------- wellness -- */

/**
 * Healf feedback loop. A user picks a goal, logs the interventions they make,
 * and streams daily metrics; the backend answers "is this actually working?"
 * with a signed effect and an honest confidence level — never medical advice.
 */
export type WellnessGoal = "cardio_fitness" | "recovery" | "sleep";
export type MetricSource = "wearable" | "stakes" | "manual";
export type TrendDirection = "improving" | "worsening" | "flat";
export type Confidence = "none" | "low" | "moderate" | "high";

/** A dated change to the user's routine — the "action" half of the loop. */
export interface Intervention {
  id: string;
  label: string;
  /** RFC3339 */
  startedAt: string;
}

/** One day's wellness reading, pulled from a wearable, Stakes, or manual entry. */
export interface MetricPoint {
  /** YYYY-MM-DD */
  date: string;
  restingHr: number;
  hrv: number;
  sleepHours: number;
  activityMinutes: number;
  source: MetricSource;
}

/** One user's wellness profile (one per user; id === userId). */
export interface WellnessProfile {
  id: string;
  userId: string;
  goal: WellnessGoal;
  interventions: Intervention[];
  metrics: MetricPoint[];
  createdAt: string;
  updatedAt: string;
}

/** A single point of the primary metric, tagged by side of the intervention. */
export interface InsightPoint {
  date: string;
  value: number;
  phase: "before" | "after";
}

/** The computed "is this working?" verdict for the user's primary metric. */
export interface WellnessInsight {
  goal: WellnessGoal;
  /** human label, e.g. "Resting heart rate" */
  metric: string;
  /** "restingHr" | "hrv" | "sleepHours" */
  metricKey: string;
  unit: string;
  higherIsBetter: boolean;
  /** latest intervention label ("" if none logged) */
  intervention: string;
  /** RFC3339 ("" if none) */
  interventionAt: string;
  beforeMean: number;
  afterMean: number;
  beforeDays: number;
  afterDays: number;
  /** signed % change, after vs before */
  deltaPct: number;
  direction: TrendDirection;
  confidence: Confidence;
  /** one-line headline */
  verdict: string;
  /** one recommended action */
  nextStep: string;
  /** full script for text-to-speech */
  spoken: string;
  series: InsightPoint[];
  disclaimer: string;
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
