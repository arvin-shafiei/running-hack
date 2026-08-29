// Package jsonstore is a store.Store adapter that persists each collection as a
// single JSON file under DATA_DIR. It guards each collection with a RWMutex,
// writes atomically, loads lazily on startup, and seeds from DATA_DIR/seed/*.json
// when a collection file is missing or empty and seeding is enabled.
package jsonstore

import (
	"path/filepath"
	"strings"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// Store implements store.Store on top of local JSON files.
type Store struct {
	users         *userRepo
	challenges    *challengeRepo
	lobbies       *lobbyRepo
	verifications *verificationRepo
	transactions  *transactionRepo
	bets          *betRepo
	wellness      *wellnessRepo
}

// Ensure the adapter satisfies the port at compile time.
var _ store.Store = (*Store)(nil)

// New builds a Store rooted at dataDir, seeding empty/missing collections from
// dataDir/seed/*.json. Kept for backward compatibility (and tests); prefer
// NewWithSeedDir when the seed directory differs from the data directory (e.g. a
// mounted volume).
func New(dataDir string, seed bool) (*Store, error) {
	return NewWithSeedDir(dataDir, filepath.Join(dataDir, "seed"), seed)
}

// NewWithSeedDir builds a Store whose collection files live under dataDir and
// whose seed files are read from seedDir. When seed is true, empty/missing
// collections are hydrated from seedDir/*.json and written through to dataDir.
func NewWithSeedDir(dataDir, seedDir string, seed bool) (*Store, error) {
	users, err := newCollection[*domain.User](dataDir, seedDir, "users", func(u *domain.User) string { return u.ID }, seed)
	if err != nil {
		return nil, err
	}
	challenges, err := newCollection[*domain.Challenge](dataDir, seedDir, "challenges", func(c *domain.Challenge) string { return c.ID }, seed)
	if err != nil {
		return nil, err
	}
	lobbies, err := newCollection[*domain.Lobby](dataDir, seedDir, "lobbies", func(l *domain.Lobby) string { return l.ID }, seed)
	if err != nil {
		return nil, err
	}
	verifications, err := newCollection[*domain.Verification](dataDir, seedDir, "verifications", func(v *domain.Verification) string { return v.ID }, seed)
	if err != nil {
		return nil, err
	}
	transactions, err := newCollection[*domain.Transaction](dataDir, seedDir, "transactions", func(t *domain.Transaction) string { return t.ID }, seed)
	if err != nil {
		return nil, err
	}
	bets, err := newCollection[*domain.Bet](dataDir, seedDir, "bets", func(b *domain.Bet) string { return b.ID }, seed)
	if err != nil {
		return nil, err
	}
	wellness, err := newCollection[*domain.WellnessProfile](dataDir, seedDir, "wellness", func(p *domain.WellnessProfile) string { return p.ID }, seed)
	if err != nil {
		return nil, err
	}
	return &Store{
		users:         &userRepo{c: users},
		challenges:    &challengeRepo{c: challenges},
		lobbies:       &lobbyRepo{c: lobbies},
		verifications: &verificationRepo{c: verifications},
		transactions:  &transactionRepo{c: transactions},
		bets:          &betRepo{c: bets},
		wellness:      &wellnessRepo{c: wellness},
	}, nil
}

func (s *Store) Users() store.UserRepo                 { return s.users }
func (s *Store) Challenges() store.ChallengeRepo       { return s.challenges }
func (s *Store) Lobbies() store.LobbyRepo              { return s.lobbies }
func (s *Store) Verifications() store.VerificationRepo { return s.verifications }
func (s *Store) Transactions() store.TransactionRepo   { return s.transactions }
func (s *Store) Bets() store.BetRepo                   { return s.bets }
func (s *Store) Wellness() store.WellnessRepo          { return s.wellness }

// ---- User ----

type userRepo struct{ c *collection[*domain.User] }

func (r *userRepo) Create(u *domain.User) error         { return r.c.create(u) }
func (r *userRepo) Get(id string) (*domain.User, error) { return r.c.get(id) }
func (r *userRepo) Update(u *domain.User) error         { return r.c.update(u) }
func (r *userRepo) List() ([]*domain.User, error)       { return r.c.list() }
func (r *userRepo) GetByEmail(email string) (*domain.User, error) {
	return r.c.findOne(func(u *domain.User) bool { return strings.EqualFold(u.Email, email) })
}

// AdjustBalance applies deltaPence under the collection's write lock so the
// funds check and the write are a single atomic step.
func (r *userRepo) AdjustBalance(id string, deltaPence int) (*domain.User, error) {
	return r.c.mutate(id, func(u *domain.User) error {
		if u.WalletPence+deltaPence < 0 {
			return domain.ErrInsufficientFunds
		}
		u.WalletPence += deltaPence
		return nil
	})
}

// ---- Challenge ----

type challengeRepo struct {
	c *collection[*domain.Challenge]
}

func (r *challengeRepo) Create(ch *domain.Challenge) error        { return r.c.create(ch) }
func (r *challengeRepo) Get(id string) (*domain.Challenge, error) { return r.c.get(id) }
func (r *challengeRepo) Update(ch *domain.Challenge) error        { return r.c.update(ch) }
func (r *challengeRepo) List() ([]*domain.Challenge, error)       { return r.c.list() }

// ---- Lobby ----

type lobbyRepo struct{ c *collection[*domain.Lobby] }

func (r *lobbyRepo) Create(l *domain.Lobby) error         { return r.c.create(l) }
func (r *lobbyRepo) Get(id string) (*domain.Lobby, error) { return r.c.get(id) }
func (r *lobbyRepo) Update(l *domain.Lobby) error         { return r.c.update(l) }
func (r *lobbyRepo) List() ([]*domain.Lobby, error)       { return r.c.list() }
func (r *lobbyRepo) ListOpenPublic() ([]*domain.Lobby, error) {
	return r.c.find(func(l *domain.Lobby) bool {
		return l.Status == domain.LobbyOpen && l.Visibility == domain.VisibilityPublic
	})
}

// ---- Verification ----

type verificationRepo struct {
	c *collection[*domain.Verification]
}

func (r *verificationRepo) Create(v *domain.Verification) error         { return r.c.create(v) }
func (r *verificationRepo) Get(id string) (*domain.Verification, error) { return r.c.get(id) }
func (r *verificationRepo) Update(v *domain.Verification) error         { return r.c.update(v) }
func (r *verificationRepo) List() ([]*domain.Verification, error)       { return r.c.list() }
func (r *verificationRepo) ListByLobby(lobbyID string) ([]*domain.Verification, error) {
	return r.c.find(func(v *domain.Verification) bool { return v.LobbyID == lobbyID })
}

// ---- Transaction ----

type transactionRepo struct {
	c *collection[*domain.Transaction]
}

func (r *transactionRepo) Create(t *domain.Transaction) error         { return r.c.create(t) }
func (r *transactionRepo) Get(id string) (*domain.Transaction, error) { return r.c.get(id) }
func (r *transactionRepo) Update(t *domain.Transaction) error         { return r.c.update(t) }
func (r *transactionRepo) List() ([]*domain.Transaction, error)       { return r.c.list() }
func (r *transactionRepo) ListByUser(userID string) ([]*domain.Transaction, error) {
	return r.c.find(func(t *domain.Transaction) bool { return t.UserID == userID })
}

// ---- Bet ----

type betRepo struct{ c *collection[*domain.Bet] }

func (r *betRepo) Create(b *domain.Bet) error         { return r.c.create(b) }
func (r *betRepo) Get(id string) (*domain.Bet, error) { return r.c.get(id) }
func (r *betRepo) Update(b *domain.Bet) error         { return r.c.update(b) }
func (r *betRepo) List() ([]*domain.Bet, error)       { return r.c.list() }
func (r *betRepo) ListByLobby(lobbyID string) ([]*domain.Bet, error) {
	return r.c.find(func(b *domain.Bet) bool { return b.LobbyID == lobbyID })
}
func (r *betRepo) ListByUser(userID string) ([]*domain.Bet, error) {
	return r.c.find(func(b *domain.Bet) bool { return b.BettorUserID == userID })
}

// ---- Wellness ----

type wellnessRepo struct{ c *collection[*domain.WellnessProfile] }

func (r *wellnessRepo) Create(p *domain.WellnessProfile) error { return r.c.create(p) }
func (r *wellnessRepo) Get(userID string) (*domain.WellnessProfile, error) {
	return r.c.get(userID)
}
func (r *wellnessRepo) Update(p *domain.WellnessProfile) error      { return r.c.update(p) }
func (r *wellnessRepo) List() ([]*domain.WellnessProfile, error) { return r.c.list() }
