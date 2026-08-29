package service_test

import (
	"errors"
	"testing"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

type betEnv struct {
	lobbies *service.LobbyService
	bets    *service.BetService
	store   store.Store
}

func newBetEnv(t *testing.T) *betEnv {
	t.Helper()
	st, err := jsonstore.New(t.TempDir(), false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	clock := platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	ids := &seqIDGen{}
	lobbies := service.NewLobbyService(st, clock, ids)
	bets := service.NewBetService(st, clock, ids)
	lobbies.AttachBets(bets)
	return &betEnv{lobbies: lobbies, bets: bets, store: st}
}

func (e *betEnv) addUser(t *testing.T, id string, wallet int) {
	t.Helper()
	u := &domain.User{ID: id, Email: id + "@x.com", DisplayName: id, Roles: []string{domain.GlobalRoleUser}, WalletPence: wallet}
	if err := e.store.Users().Create(u); err != nil {
		t.Fatalf("add user %s: %v", id, err)
	}
}

func (e *betEnv) wallet(t *testing.T, id string) int {
	t.Helper()
	u, err := e.store.Users().Get(id)
	if err != nil {
		t.Fatalf("get wallet %s: %v", id, err)
	}
	return u.WalletPence
}

// newBetLobby builds an open two-competitor lobby (alice owner, bob member)
// plus three funded spectators.
func newBetLobby(t *testing.T, higherWins bool) (*betEnv, string) {
	t.Helper()
	e := newBetEnv(t)
	e.addUser(t, "alice", 10000)
	e.addUser(t, "bob", 10000)
	e.addUser(t, "carol", 10000)
	e.addUser(t, "dave", 10000)
	e.addUser(t, "erin", 10000)
	ch := &domain.Challenge{ID: "ch", Type: "custom", Title: "ch", Unit: "reps", HigherWins: higherWins}
	if err := e.store.Challenges().Create(ch); err != nil {
		t.Fatalf("add challenge: %v", err)
	}
	lobby, err := e.lobbies.Create("alice", service.CreateLobbyInput{
		ChallengeID: "ch", Name: "Bet Lobby", Visibility: domain.VisibilityPublic, StakePence: 500, MaxMembers: 4,
	})
	if err != nil {
		t.Fatalf("create lobby: %v", err)
	}
	if _, err := e.lobbies.Join("bob", lobby.ID, ""); err != nil {
		t.Fatalf("join: %v", err)
	}
	return e, lobby.ID
}

// runToSettle locks, submits results, and settles with alice winning.
func (e *betEnv) runToSettle(t *testing.T, lobbyID string) {
	t.Helper()
	if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	if _, err := e.lobbies.SubmitResult("alice", lobbyID, 50, nil); err != nil {
		t.Fatalf("alice result: %v", err)
	}
	if _, err := e.lobbies.SubmitResult("bob", lobbyID, 20, nil); err != nil {
		t.Fatalf("bob result: %v", err)
	}
	if _, err := e.lobbies.Settle("alice", lobbyID); err != nil {
		t.Fatalf("settle: %v", err)
	}
}

func TestPlaceBetDebitsWalletAndWritesLedger(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	bet, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000})
	if err != nil {
		t.Fatalf("place: %v", err)
	}
	if bet.Status != domain.BetOpen {
		t.Fatalf("status = %q, want open", bet.Status)
	}
	if got := e.wallet(t, "carol"); got != 9000 {
		t.Fatalf("bettor wallet = %d, want 9000", got)
	}
	txns, _ := e.store.Transactions().ListByUser("carol")
	var found bool
	for _, tx := range txns {
		if tx.Type == domain.TxBet && tx.AmountPence == -1000 && tx.LobbyID == lobbyID {
			found = true
		}
	}
	if !found {
		t.Fatalf("missing bet ledger entry: %+v", txns)
	}
}

func TestCompetitorCannotBetOnOwnLobby(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	_, err := e.bets.Place("bob", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 100})
	if !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for competitor bet, got %v", err)
	}
}

func TestBettingClosesWhenLobbyLocks(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	_, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 100})
	if !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("expected ErrConflict betting on a locked lobby, got %v", err)
	}
}

func TestBetOnNonCompetitorRejected(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	_, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "erin", AmountPence: 100})
	if !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest backing a non-competitor, got %v", err)
	}
}

func TestBetInsufficientFunds(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	_, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 999999})
	if !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for insufficient funds, got %v", err)
	}
}

func TestLiveOddsFromPoolDistribution(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	// 3000 on alice, 1000 on bob -> pool 4000.
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 3000}); err != nil {
		t.Fatalf("place carol: %v", err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 1000}); err != nil {
		t.Fatalf("place dave: %v", err)
	}
	pool, err := e.bets.Pool(lobbyID)
	if err != nil {
		t.Fatalf("pool: %v", err)
	}
	if pool.TotalPence != 4000 || pool.BetCount != 2 {
		t.Fatalf("pool = %d/%d bets, want 4000/2", pool.TotalPence, pool.BetCount)
	}
	if pool.Locked {
		t.Fatalf("pool should be open while the lobby is open")
	}
	byUser := map[string]domain.PoolRunner{}
	for _, r := range pool.Runners {
		byUser[r.UserID] = r
	}
	// alice: 4000/3000 = 1.3333x = 13333 bps; implied 3000/4000 = 75%.
	if got := byUser["alice"].OddsBps; got != 13333 {
		t.Fatalf("alice oddsBps = %d, want 13333", got)
	}
	if got := byUser["alice"].ImpliedPctBps; got != 7500 {
		t.Fatalf("alice impliedPctBps = %d, want 7500", got)
	}
	// bob: 4000/1000 = 4.00x = 40000 bps; implied 25%.
	if got := byUser["bob"].OddsBps; got != 40000 {
		t.Fatalf("bob oddsBps = %d, want 40000", got)
	}
	if got := byUser["bob"].ImpliedPctBps; got != 2500 {
		t.Fatalf("bob impliedPctBps = %d, want 2500", got)
	}
}

func TestZeroSizePoolHasNoOdds(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	pool, err := e.bets.Pool(lobbyID)
	if err != nil {
		t.Fatalf("pool: %v", err)
	}
	if pool.TotalPence != 0 || len(pool.Runners) != 2 {
		t.Fatalf("pool = %d total / %d runners, want 0/2", pool.TotalPence, len(pool.Runners))
	}
	for _, r := range pool.Runners {
		if r.OddsBps != 0 || r.ImpliedPctBps != 0 {
			t.Fatalf("unbacked runner %s has odds %d/%d, want 0/0", r.UserID, r.OddsBps, r.ImpliedPctBps)
		}
	}
}

func TestSettlePaysWinnersProRata(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	// carol 3000 on alice, erin 1000 on alice, dave 1000 on bob -> pool 5000.
	// alice wins; winners split 5000 pro-rata to their 3000/1000 stakes: 3750/1250.
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 3000}); err != nil {
		t.Fatalf("place carol: %v", err)
	}
	if _, err := e.bets.Place("erin", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000}); err != nil {
		t.Fatalf("place erin: %v", err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 1000}); err != nil {
		t.Fatalf("place dave: %v", err)
	}
	e.runToSettle(t, lobbyID)

	if got := e.wallet(t, "carol"); got != 10000-3000+3750 {
		t.Fatalf("carol wallet = %d, want %d", got, 10750)
	}
	if got := e.wallet(t, "erin"); got != 10000-1000+1250 {
		t.Fatalf("erin wallet = %d, want %d", got, 10250)
	}
	if got := e.wallet(t, "dave"); got != 9000 {
		t.Fatalf("losing bettor wallet = %d, want 9000", got)
	}

	bets, _ := e.store.Bets().ListByLobby(lobbyID)
	paid := 0
	for _, b := range bets {
		switch b.BettorUserID {
		case "dave":
			if b.Status != domain.BetLost {
				t.Fatalf("dave bet status = %q, want lost", b.Status)
			}
		default:
			if b.Status != domain.BetPaid {
				t.Fatalf("%s bet status = %q, want paid", b.BettorUserID, b.Status)
			}
			// 5000/4000 = 1.25x = 12500 bps for every winner.
			if b.OddsBps != 12500 {
				t.Fatalf("%s oddsBps = %d, want 12500", b.BettorUserID, b.OddsBps)
			}
		}
		paid += b.PayoutPence
	}
	// Pence conservation: the pool pays out exactly what it took in.
	if paid != 5000 {
		t.Fatalf("total payout = %d, want 5000 (pool must be conserved)", paid)
	}
}

func TestSettleRefundsWhenNobodyBackedTheWinner(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	// Everyone backs bob, but alice wins.
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 2000}); err != nil {
		t.Fatalf("place carol: %v", err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 700}); err != nil {
		t.Fatalf("place dave: %v", err)
	}
	e.runToSettle(t, lobbyID)

	if got := e.wallet(t, "carol"); got != 10000 {
		t.Fatalf("carol wallet = %d, want 10000 (full refund)", got)
	}
	if got := e.wallet(t, "dave"); got != 10000 {
		t.Fatalf("dave wallet = %d, want 10000 (full refund)", got)
	}
	bets, _ := e.store.Bets().ListByLobby(lobbyID)
	for _, b := range bets {
		if b.Status != domain.BetVoid {
			t.Fatalf("%s bet status = %q, want void", b.BettorUserID, b.Status)
		}
		if b.PayoutPence != b.AmountPence {
			t.Fatalf("void payout = %d, want stake %d", b.PayoutPence, b.AmountPence)
		}
	}
}

func TestSingleBettorTakesWholePool(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1234}); err != nil {
		t.Fatalf("place: %v", err)
	}
	e.runToSettle(t, lobbyID)
	// The lone bettor is the whole pool, so they simply get their stake back.
	if got := e.wallet(t, "carol"); got != 10000 {
		t.Fatalf("lone bettor wallet = %d, want 10000", got)
	}
	bets, _ := e.store.Bets().ListByLobby(lobbyID)
	if len(bets) != 1 {
		t.Fatalf("expected 1 bet, got %d", len(bets))
	}
	if bets[0].PayoutPence != 1234 || bets[0].OddsBps != domain.OddsScale {
		t.Fatalf("lone bet payout=%d odds=%d, want 1234 / %d", bets[0].PayoutPence, bets[0].OddsBps, domain.OddsScale)
	}
}

// TestPayoutRemainderIsConserved uses stakes that do not divide evenly to prove
// the largest-remainder allocation neither mints nor destroys pence.
func TestPayoutRemainderIsConserved(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	// Winners stake 1 and 1; loser stakes 1. Pool 3 splits 2/1 — not 1.5/1.5.
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1}); err != nil {
		t.Fatalf("place carol: %v", err)
	}
	if _, err := e.bets.Place("erin", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1}); err != nil {
		t.Fatalf("place erin: %v", err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 1}); err != nil {
		t.Fatalf("place dave: %v", err)
	}
	e.runToSettle(t, lobbyID)

	bets, _ := e.store.Bets().ListByLobby(lobbyID)
	total := 0
	for _, b := range bets {
		total += b.PayoutPence
	}
	if total != 3 {
		t.Fatalf("payout total = %d, want exactly the 3p pool", total)
	}
	// And the wallets must reflect the same 3p, no more no less.
	got := e.wallet(t, "carol") + e.wallet(t, "erin") + e.wallet(t, "dave")
	if got != 30000-3+3 {
		t.Fatalf("bettor wallets total = %d, want 30000", got)
	}
}

func TestCancelBetRefundsWhileOpen(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	bet, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 800})
	if err != nil {
		t.Fatalf("place: %v", err)
	}
	cancelled, err := e.bets.Cancel("carol", bet.ID)
	if err != nil {
		t.Fatalf("cancel: %v", err)
	}
	if cancelled.Status != domain.BetVoid {
		t.Fatalf("status = %q, want void", cancelled.Status)
	}
	if got := e.wallet(t, "carol"); got != 10000 {
		t.Fatalf("wallet = %d, want 10000 after refund", got)
	}
	// The cancelled bet leaves the pool.
	pool, _ := e.bets.Pool(lobbyID)
	if pool.TotalPence != 0 {
		t.Fatalf("pool = %d, want 0 after cancel", pool.TotalPence)
	}
}

func TestCancelOtherUsersBetForbidden(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	bet, _ := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 800})
	if _, err := e.bets.Cancel("dave", bet.ID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden cancelling another user's bet, got %v", err)
	}
}

func TestCancelAfterLockRejected(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	bet, _ := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 800})
	if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	if _, err := e.bets.Cancel("carol", bet.ID); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("expected ErrConflict cancelling after lock, got %v", err)
	}
}

func TestUserBettingHistoryPnL(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 2000}); err != nil {
		t.Fatalf("place carol: %v", err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 1000}); err != nil {
		t.Fatalf("place dave: %v", err)
	}
	e.runToSettle(t, lobbyID)

	// Carol backed the winner: staked 2000, took the whole 3000 pool -> +1000.
	bets, sum, err := e.bets.ListByUser("carol")
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	if len(bets) != 1 || sum.BetCount != 1 || sum.WonCount != 1 {
		t.Fatalf("carol summary = %+v, want 1 bet won", sum)
	}
	if sum.StakedPence != 2000 || sum.ReturnedPence != 3000 || sum.NetPence != 1000 {
		t.Fatalf("carol P&L = %+v, want staked 2000 returned 3000 net +1000", sum)
	}
	if sum.AtRiskPence != 0 || sum.OpenCount != 0 {
		t.Fatalf("carol should have nothing open: %+v", sum)
	}

	// Dave backed the loser: staked 1000, returned nothing -> -1000.
	_, dsum, err := e.bets.ListByUser("dave")
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	if dsum.LostCount != 1 || dsum.NetPence != -1000 {
		t.Fatalf("dave P&L = %+v, want 1 loss net -1000", dsum)
	}
}

func TestCancelledLobbyVoidsBets(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 900}); err != nil {
		t.Fatalf("place: %v", err)
	}
	// Both competitors leave, cancelling the lobby.
	if _, err := e.lobbies.Leave("bob", lobbyID); err != nil {
		t.Fatalf("bob leave: %v", err)
	}
	if _, err := e.lobbies.Leave("alice", lobbyID); err != nil {
		t.Fatalf("alice leave: %v", err)
	}
	if got := e.wallet(t, "carol"); got != 10000 {
		t.Fatalf("wallet = %d, want 10000 after lobby cancellation refund", got)
	}
}
