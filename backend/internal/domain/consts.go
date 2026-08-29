package domain

// Enumerated string values used throughout the domain. Kept as untyped string
// constants (not custom types) so JSON encoding stays trivial and the schema
// remains additive — new values can be introduced without breaking old data.
const (
	// Global user roles.
	GlobalRoleUser  = "user"
	GlobalRoleAdmin = "admin"

	// Lobby status lifecycle.
	LobbyOpen      = "open"
	LobbyLocked    = "locked"
	LobbyActive    = "active"
	LobbySettling  = "settling"
	LobbySettled   = "settled"
	LobbyCancelled = "cancelled"

	// Lobby visibility.
	VisibilityPublic  = "public"
	VisibilityPrivate = "private"

	// Per-lobby membership roles.
	RoleOwner  = "owner"
	RoleMember = "member"

	// Membership stake status.
	StakePending  = "pending"
	StakePaid     = "paid"
	StakeRefunded = "refunded"
	StakeForfeit  = "forfeit"

	// Transaction types.
	TxStake      = "stake"
	TxPayout     = "payout"
	TxRefund     = "refund"
	TxDeposit    = "deposit"
	TxWithdrawal = "withdrawal"
	TxBet        = "bet"        // spectator wager debit
	TxBetPayout  = "bet_payout" // pari-mutuel pool credit

	// Transaction status (single-state ledger for the scaffold).
	TxSettled = "settled"

	// Spectator bet status lifecycle. A bet is "open" until the lobby settles,
	// then "won"/"lost"; "void" means refunded (nobody backed the winner, or the
	// bettor cancelled while the lobby was still open). "paid" marks a winning
	// bet whose payout has been credited.
	BetOpen = "open"
	BetWon  = "won"
	BetLost = "lost"
	BetVoid = "void"
	BetPaid = "paid"

	// Verification kinds.
	VerifyResult   = "result"
	VerifyIdentity = "identity"
	VerifyDispute  = "dispute"

	// Verification status.
	VerifyPending  = "pending"
	VerifyApproved = "approved"
	VerifyRejected = "rejected"

	// Vote decisions.
	DecisionApprove = "approve"
	DecisionReject  = "reject"

	// Wellness goals — each maps to one primary metric the loop tracks.
	GoalCardioFitness = "cardio_fitness" // primary: resting HR (lower is better)
	GoalRecovery      = "recovery"       // primary: HRV (higher is better)
	GoalSleep         = "sleep"          // primary: sleep hours (higher is better)

	// Wellness metric sources.
	MetricSourceWearable = "wearable"
	MetricSourceStakes   = "stakes" // derived from a verified Stakes activity
	MetricSourceManual   = "manual"

	// Insight trend direction relative to the goal.
	TrendImproving = "improving"
	TrendWorsening = "worsening"
	TrendFlat      = "flat"

	// Insight confidence. "none" means not enough data to answer yet — the loop
	// makes uncertainty visible rather than faking a verdict.
	ConfidenceNone     = "none"
	ConfidenceLow      = "low"
	ConfidenceModerate = "moderate"
	ConfidenceHigh     = "high"
)
