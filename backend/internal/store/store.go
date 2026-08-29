// Package store defines the persistence PORT (interfaces) for the application.
// Services depend only on these interfaces; concrete adapters (e.g. jsonstore)
// are plugged in at the composition root. Swapping the "database" means writing
// one new Store implementation and changing nothing else.
package store

import "github.com/arvin-shafiei/running-hack/backend/internal/domain"

// Sentinel errors re-exported from the domain so adapters and services share a
// single identity for errors.Is matching across layers.
var (
	ErrNotFound = domain.ErrNotFound
	ErrConflict = domain.ErrConflict
)

// Store aggregates every per-entity repository.
type Store interface {
	Users() UserRepo
	Challenges() ChallengeRepo
	Lobbies() LobbyRepo
	Verifications() VerificationRepo
	Transactions() TransactionRepo
	Bets() BetRepo
	Wellness() WellnessRepo
}

// UserRepo persists users.
type UserRepo interface {
	Create(*domain.User) error
	Get(id string) (*domain.User, error)
	GetByEmail(email string) (*domain.User, error)
	Update(*domain.User) error
	List() ([]*domain.User, error)
	// AdjustBalance applies deltaPence to a user's wallet atomically: the
	// sufficient-funds check and the write happen under a single lock, so two
	// concurrent debits can never both observe the same pre-debit balance.
	// A debit that would overdraw the wallet is rejected with
	// domain.ErrInsufficientFunds and no mutation occurs. Returns the updated
	// user. Callers MUST use this for every balance movement — a Get/mutate/
	// Update sequence is a time-of-check-to-time-of-use double-spend.
	AdjustBalance(id string, deltaPence int) (*domain.User, error)
}

// ChallengeRepo persists challenge definitions.
type ChallengeRepo interface {
	Create(*domain.Challenge) error
	Get(id string) (*domain.Challenge, error)
	Update(*domain.Challenge) error
	List() ([]*domain.Challenge, error)
}

// LobbyRepo persists lobbies.
type LobbyRepo interface {
	Create(*domain.Lobby) error
	Get(id string) (*domain.Lobby, error)
	Update(*domain.Lobby) error
	List() ([]*domain.Lobby, error)
	// ListOpenPublic returns open, public lobbies (for random join & browse).
	ListOpenPublic() ([]*domain.Lobby, error)
}

// VerificationRepo persists verification requests.
type VerificationRepo interface {
	Create(*domain.Verification) error
	Get(id string) (*domain.Verification, error)
	Update(*domain.Verification) error
	List() ([]*domain.Verification, error)
	ListByLobby(lobbyID string) ([]*domain.Verification, error)
}

// BetRepo persists spectator wagers.
type BetRepo interface {
	Create(*domain.Bet) error
	Get(id string) (*domain.Bet, error)
	Update(*domain.Bet) error
	List() ([]*domain.Bet, error)
	// ListByLobby returns every bet placed on a lobby (for pool odds).
	ListByLobby(lobbyID string) ([]*domain.Bet, error)
	// ListByUser returns every bet placed BY a user (betting history).
	ListByUser(userID string) ([]*domain.Bet, error)
}

// TransactionRepo persists the append-only wallet ledger.
type TransactionRepo interface {
	Create(*domain.Transaction) error
	Get(id string) (*domain.Transaction, error)
	Update(*domain.Transaction) error
	List() ([]*domain.Transaction, error)
	ListByUser(userID string) ([]*domain.Transaction, error)
}

// WellnessRepo persists one wellness profile per user (keyed by the user's ID).
type WellnessRepo interface {
	Create(*domain.WellnessProfile) error
	Get(userID string) (*domain.WellnessProfile, error)
	Update(*domain.WellnessProfile) error
	List() ([]*domain.WellnessProfile, error)
}
