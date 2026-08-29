package service_test

import (
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

// seqIDGen is a deterministic IDGen for tests.
type seqIDGen struct {
	mu sync.Mutex
	n  int
}

func (g *seqIDGen) New() string {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.n++
	return fmt.Sprintf("id-%03d", g.n)
}

type testEnv struct {
	lobbies *service.LobbyService
	store   store.Store
}

func newEnv(t *testing.T) *testEnv {
	t.Helper()
	st, err := jsonstore.New(t.TempDir(), false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	clock := platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	return &testEnv{
		lobbies: service.NewLobbyService(st, clock, &seqIDGen{}),
		store:   st,
	}
}

func (e *testEnv) addUser(t *testing.T, id string, wallet int, roles ...string) {
	t.Helper()
	if len(roles) == 0 {
		roles = []string{domain.GlobalRoleUser}
	}
	u := &domain.User{ID: id, Email: id + "@x.com", DisplayName: id, Roles: roles, WalletPence: wallet}
	if err := e.store.Users().Create(u); err != nil {
		t.Fatalf("add user %s: %v", id, err)
	}
}

func (e *testEnv) addChallenge(t *testing.T, id string, higherWins bool) {
	t.Helper()
	ch := &domain.Challenge{ID: id, Type: "custom", Title: id, Unit: "reps", HigherWins: higherWins}
	if err := e.store.Challenges().Create(ch); err != nil {
		t.Fatalf("add challenge: %v", err)
	}
}

func (e *testEnv) wallet(t *testing.T, id string) int {
	t.Helper()
	u, err := e.store.Users().Get(id)
	if err != nil {
		t.Fatalf("get wallet %s: %v", id, err)
	}
	return u.WalletPence
}

// runSettle sets up a two-player lobby, submits both results, and settles it.
func runSettle(t *testing.T, higherWins bool, ownerVal, otherVal float64) *testEnv {
	t.Helper()
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addUser(t, "other", 10000)
	e.addChallenge(t, "ch", higherWins)

	lobby, err := e.lobbies.Create("owner", service.CreateLobbyInput{
		ChallengeID: "ch", Name: "Test", Visibility: domain.VisibilityPublic, StakePence: 500, MaxMembers: 4,
	})
	if err != nil {
		t.Fatalf("create lobby: %v", err)
	}
	if _, err := e.lobbies.Join("other", lobby.ID, ""); err != nil {
		t.Fatalf("join: %v", err)
	}
	if _, err := e.lobbies.Lock("owner", lobby.ID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	if _, err := e.lobbies.SubmitResult("owner", lobby.ID, ownerVal, nil); err != nil {
		t.Fatalf("owner result: %v", err)
	}
	if _, err := e.lobbies.SubmitResult("other", lobby.ID, otherVal, nil); err != nil {
		t.Fatalf("other result: %v", err)
	}
	return e
}

func lobbyID(t *testing.T, e *testEnv) string {
	t.Helper()
	ls, _ := e.store.Lobbies().List()
	if len(ls) != 1 {
		t.Fatalf("expected 1 lobby, got %d", len(ls))
	}
	return ls[0].ID
}

func TestSettleHigherWins(t *testing.T) {
	// higherWins=true: other (42) beats owner (30).
	e := runSettle(t, true, 30, 42)
	lobby, err := e.lobbies.Settle("owner", lobbyID(t, e))
	if err != nil {
		t.Fatalf("settle: %v", err)
	}
	if lobby.WinnerUserID != "other" {
		t.Fatalf("expected winner other, got %q", lobby.WinnerUserID)
	}
	if lobby.Status != domain.LobbySettled {
		t.Fatalf("expected settled, got %q", lobby.Status)
	}
	// Pot accounting: both staked 500 (pot 1000). Winner gets the pot.
	if got := e.wallet(t, "other"); got != 10000-500+1000 {
		t.Fatalf("winner wallet = %d, want %d", got, 10500)
	}
	if got := e.wallet(t, "owner"); got != 9500 {
		t.Fatalf("loser wallet = %d, want 9500", got)
	}
	// Ledger: winner has a stake (-500) and a payout (+1000).
	txns, _ := e.store.Transactions().ListByUser("other")
	var stake, payout bool
	for _, tx := range txns {
		if tx.Type == domain.TxStake && tx.AmountPence == -500 {
			stake = true
		}
		if tx.Type == domain.TxPayout && tx.AmountPence == 1000 {
			payout = true
		}
	}
	if !stake || !payout {
		t.Fatalf("winner ledger missing entries: %+v", txns)
	}
}

func TestSettleLowerWins(t *testing.T) {
	// higherWins=false: owner (250) beats other (300).
	e := runSettle(t, false, 250, 300)
	lobby, err := e.lobbies.Settle("owner", lobbyID(t, e))
	if err != nil {
		t.Fatalf("settle: %v", err)
	}
	if lobby.WinnerUserID != "owner" {
		t.Fatalf("expected winner owner, got %q", lobby.WinnerUserID)
	}
	if got := e.wallet(t, "owner"); got != 10000-500+1000 {
		t.Fatalf("winner wallet = %d, want 10500", got)
	}
}

func TestNonOwnerCannotSettle(t *testing.T) {
	e := runSettle(t, true, 30, 42)
	_, err := e.lobbies.Settle("other", lobbyID(t, e))
	if !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for non-owner settle, got %v", err)
	}
}

func TestNonOwnerCannotLock(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addUser(t, "other", 10000)
	e.addChallenge(t, "ch", true)
	lobby, _ := e.lobbies.Create("owner", service.CreateLobbyInput{ChallengeID: "ch", Name: "L", StakePence: 100, MaxMembers: 4})
	if _, err := e.lobbies.Join("other", lobby.ID, ""); err != nil {
		t.Fatalf("join: %v", err)
	}
	if _, err := e.lobbies.Lock("other", lobby.ID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for non-owner lock, got %v", err)
	}
}

func TestSettleNoResults(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addChallenge(t, "ch", true)
	lobby, _ := e.lobbies.Create("owner", service.CreateLobbyInput{ChallengeID: "ch", Name: "L", StakePence: 100, MaxMembers: 4})
	if _, err := e.lobbies.Lock("owner", lobby.ID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	if _, err := e.lobbies.Settle("owner", lobby.ID); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest when no results, got %v", err)
	}
}

func TestJoinRandom(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addUser(t, "joiner", 10000)
	e.addChallenge(t, "ch", true)

	created, err := e.lobbies.Create("owner", service.CreateLobbyInput{
		ChallengeID: "ch", Name: "Public", Visibility: domain.VisibilityPublic, StakePence: 500, MaxMembers: 4,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	joined, err := e.lobbies.JoinRandom("joiner", "", 0)
	if err != nil {
		t.Fatalf("join random: %v", err)
	}
	if joined.ID != created.ID {
		t.Fatalf("joined wrong lobby: %s vs %s", joined.ID, created.ID)
	}
	if joined.Member("joiner") == nil {
		t.Fatalf("joiner not added as member")
	}
	if got := e.wallet(t, "joiner"); got != 9500 {
		t.Fatalf("joiner wallet = %d, want 9500", got)
	}
	if joined.PotPence() != 1000 {
		t.Fatalf("pot = %d, want 1000", joined.PotPence())
	}
}

func TestJoinRandomNoMatch(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "joiner", 10000)
	if _, err := e.lobbies.JoinRandom("joiner", "", 0); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("expected ErrNotFound when no lobby matches, got %v", err)
	}
}

func TestJoinInsufficientFunds(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addUser(t, "broke", 100)
	e.addChallenge(t, "ch", true)
	lobby, _ := e.lobbies.Create("owner", service.CreateLobbyInput{ChallengeID: "ch", Name: "L", StakePence: 500, MaxMembers: 4})
	if _, err := e.lobbies.Join("broke", lobby.ID, ""); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for insufficient funds, got %v", err)
	}
}

func TestPrivateLobbyJoinCode(t *testing.T) {
	e := newEnv(t)
	e.addUser(t, "owner", 10000)
	e.addUser(t, "guest", 10000)
	e.addChallenge(t, "ch", true)
	lobby, err := e.lobbies.Create("owner", service.CreateLobbyInput{
		ChallengeID: "ch", Name: "Private", Visibility: domain.VisibilityPrivate, StakePence: 200, MaxMembers: 4,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if lobby.JoinCode == "" {
		t.Fatalf("expected a join code for a private lobby")
	}
	if _, err := e.lobbies.Join("guest", lobby.ID, "WRONG!"); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for wrong join code, got %v", err)
	}
	if _, err := e.lobbies.Join("guest", lobby.ID, lobby.JoinCode); err != nil {
		t.Fatalf("join with correct code failed: %v", err)
	}
}
