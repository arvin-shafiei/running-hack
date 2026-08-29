package service_test

import (
	"sync"
	"testing"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// Nothing in the SERVICE layer holds a lock across the read-modify-write of a
// wallet, so the balance check is not atomic with the debit. The jsonstore's
// per-call mutex makes the window narrow in-process, but it does not close it,
// and any store with real latency (network DB, read replica) widens it.
func auditClock() platform.Clock {
	return platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
}

// PoC 3b: prove non-atomicity by interleaving two Place calls by hand.
// We read the balance for both callers BEFORE either debit lands - exactly
// what two concurrent HTTP requests do against any store.
func TestPoCBalanceCheckNotAtomicWithDebit(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	u, _ := e.store.Users().Get("carol")
	u.WalletPence = 1000
	if err := e.store.Users().Update(u); err != nil {
		t.Fatal(err)
	}

	// Two goroutines both pass the `bettor.WalletPence < AmountPence` check
	// against the same snapshot. Barrier maximises overlap.
	var wg sync.WaitGroup
	var mu sync.Mutex
	accepted := 0
	start := make(chan struct{})
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000}); err == nil {
				mu.Lock()
				accepted++
				mu.Unlock()
			}
		}()
	}
	close(start)
	wg.Wait()

	final := e.wallet(t, "carol")
	t.Logf("accepted=%d finalWallet=%d", accepted, final)
	if final < 0 || accepted > 1 {
		t.Errorf("DOUBLE SPEND: accepted=%d wallet=%d", accepted, final)
	}
}

// PoC 3c: the same non-atomicity across DIFFERENT money paths. A user with
// 1000p concurrently bets 1000p and withdraws 1000p. Both read the same
// balance; if both commit, the wallet goes negative.
func TestPoCBetAndWithdrawRace(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	wallet := service.NewWalletService(e.store, auditClock(), &seqIDGen{})
	u, _ := e.store.Users().Get("carol")
	u.WalletPence = 1000
	if err := e.store.Users().Update(u); err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	start := make(chan struct{})
	var betErr, wdErr error
	wg.Add(2)
	go func() {
		defer wg.Done()
		<-start
		_, betErr = e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1000})
	}()
	go func() {
		defer wg.Done()
		<-start
		_, _, wdErr = wallet.Withdraw("carol", 1000)
	}()
	close(start)
	wg.Wait()

	final := e.wallet(t, "carol")
	t.Logf("betErr=%v withdrawErr=%v finalWallet=%d", betErr, wdErr, final)
	if final < 0 {
		t.Errorf("NEGATIVE BALANCE via bet+withdraw race: %d", final)
	}
	if betErr == nil && wdErr == nil {
		t.Errorf("DOUBLE SPEND: spent 2000p from a 1000p wallet")
	}
}
