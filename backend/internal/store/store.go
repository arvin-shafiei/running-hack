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
}

// UserRepo persists users.
type UserRepo interface {
	Create(*domain.User) error
	Get(id string) (*domain.User, error)
	GetByEmail(email string) (*domain.User, error)
	Update(*domain.User) error
	List() ([]*domain.User, error)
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
