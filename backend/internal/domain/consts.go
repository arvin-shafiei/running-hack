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

	// Transaction status (single-state ledger for the scaffold).
	TxSettled = "settled"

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
)
