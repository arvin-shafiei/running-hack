package service_test

import (
	"testing"

	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// The ledger is the audit trail: for every user, the sum of their transactions
// must equal the change in their wallet. If any balance movement skips
// recordTx, money moves with no ledger entry and the books stop reconciling.
func TestLedgerReconcilesAgainstWallets(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)

	const startingBalance = 10000
	if _, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "alice", AmountPence: 1234}); err != nil {
		t.Fatal(err)
	}
	if _, err := e.bets.Place("dave", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 777}); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.Lock("alice", lobbyID); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.SubmitResult("alice", lobbyID, 42, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.SubmitResult("bob", lobbyID, 1, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := e.lobbies.Settle("alice", lobbyID); err != nil {
		t.Fatal(err)
	}

	users, err := e.store.Users().List()
	if err != nil {
		t.Fatal(err)
	}
	systemDelta := 0
	for _, u := range users {
		txns, terr := e.store.Transactions().ListByUser(u.ID)
		if terr != nil {
			t.Fatal(terr)
		}
		ledger := 0
		for _, tx := range txns {
			ledger += tx.AmountPence
		}
		walletDelta := u.WalletPence - startingBalance
		if ledger != walletDelta {
			t.Errorf("LEDGER MISMATCH for %s: wallet moved %d but ledger sums to %d",
				u.ID, walletDelta, ledger)
		}
		systemDelta += walletDelta
	}
	// No house and no rake: staking and betting only move money between users,
	// so the total across all wallets must be unchanged.
	if systemDelta != 0 {
		t.Errorf("MONEY CREATED/DESTROYED: net system delta %d pence", systemDelta)
	}
}
