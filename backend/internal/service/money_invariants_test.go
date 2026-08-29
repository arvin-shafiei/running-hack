package service_test

import (
	"sync"
	"testing"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// PoC 1: concurrent Place calls read the same stale balance and both succeed.
func TestPoCConcurrentBetDoubleSpend(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	u, _ := e.store.Users().Get("carol")
	u.WalletPence = 1000
	if err := e.store.Users().Update(u); err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	ok := 0
	var mu sync.Mutex
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000})
			if err == nil {
				mu.Lock()
				ok++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	t.Logf("accepted bets=%d finalWallet=%d", ok, e.wallet(t, "carol"))
	if ok > 1 {
		t.Errorf("DOUBLE SPEND: %d bets of 1000p accepted on a 1000p balance", ok)
	}
	if w := e.wallet(t, "carol"); w < 0 {
		t.Errorf("NEGATIVE BALANCE: %d", w)
	}
}

// PoC 2: Settle called twice pays the pot and bet payouts twice.
func TestPoCSettleTwiceDoublePays(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000}); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.SubmitResult("alice", lobbyID, 10, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.Settle("alice", lobbyID); err != nil {
		t.Fatal(err)
	}
	aliceAfterFirst := e.wallet(t, "alice")
	carolAfterFirst := e.wallet(t, "carol")

	_, err := e.lobbies.Settle("alice", lobbyID)
	t.Logf("second settle err=%v alice %d -> %d, carol %d -> %d",
		err, aliceAfterFirst, e.wallet(t, "alice"), carolAfterFirst, e.wallet(t, "carol"))
	if err == nil {
		t.Error("DOUBLE SETTLE: second settle succeeded; expected conflict")
	}
	if e.wallet(t, "carol") != carolAfterFirst {
		t.Errorf("BET PAID TWICE: %d -> %d", carolAfterFirst, e.wallet(t, "carol"))
	}
	if e.wallet(t, "alice") != aliceAfterFirst {
		t.Errorf("POT PAID TWICE: %d -> %d", aliceAfterFirst, e.wallet(t, "alice"))
	}
}

// PoC 3: a bet can be placed on a lobby whose status is settled if the lobby is
// re-opened, and more importantly: refund() on an already-void bet.
func TestPoCDoubleRefundViaVoidLobby(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	b, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000})
	if err != nil {
		t.Fatal(err)
	}
	before := e.wallet(t, "carol")
	if _, err := e.bets.Cancel("carol", b.ID); err != nil {
		t.Fatal(err)
	}
	afterCancel := e.wallet(t, "carol")
	// VoidLobby skips non-open bets, so this should be a no-op.
	if err := e.bets.VoidLobby(lobbyID); err != nil {
		t.Fatal(err)
	}
	t.Logf("before=%d afterCancel=%d afterVoid=%d", before, afterCancel, e.wallet(t, "carol"))
}

// PoC 4: does allocateLargestRemainder conserve pence for awkward splits?
func TestPoCRemainderConservation(t *testing.T) {
	cases := [][]int{
		{1, 1, 1},
		{1, 1, 1, 1, 1, 1, 1},
		{3, 3, 3, 1},
		{100000, 1, 1},
	}
	for _, stakes := range cases {
		e, lobbyID := newBetLobby(t, true)
		// fund extra bettors
		names := []string{"carol", "dave", "erin", "frank", "gina", "hank", "ivan", "jane"}
		for i := range names {
			u, err := e.store.Users().Get(names[i])
			if err != nil {
				e.addUser(t, names[i], 10000000)
				continue
			}
			u.WalletPence = 10000000
			if err := e.store.Users().Update(u); err != nil {
				t.Fatal(err)
			}
		}
		pool := 0
		for i, s := range stakes {
			if _, err := e.bets.Place(names[i], lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: s}); err != nil {
				t.Fatal(err)
			}
			pool += s
		}
		// a losing bet to grow the pool
		if _, err := e.bets.Place(names[len(stakes)], lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 7}); err != nil {
			t.Fatal(err)
		}
		pool += 7
		if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
			t.Fatal(err)
		}
		if _, err := e.lobbies.SubmitResult("alice", lobbyID, 10, nil); err != nil {
			t.Fatal(err)
		}
		if _, err := e.lobbies.Settle("alice", lobbyID); err != nil {
			t.Fatal(err)
		}
		bets, _ := e.store.Bets().ListByLobby(lobbyID)
		paid := 0
		for _, b := range bets {
			if b.Status == domain.BetPaid || b.Status == domain.BetVoid {
				paid += b.PayoutPence
			}
		}
		if paid != pool {
			t.Errorf("stakes=%v pool=%d paidOut=%d LEAK=%d", stakes, pool, paid, paid-pool)
		} else {
			t.Logf("stakes=%v pool=%d conserved", stakes, pool)
		}
	}
}
