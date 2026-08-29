package service_test

import (
	"testing"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// PoC 5: Leave refunds the stake but never marks the membership refunded.
// Since the member is also removed from the slice, check whether PotPence
// can be inflated — and whether a rejoin/leave cycle mints money.
func TestPoCLeaveRejoinCycle(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	start := e.wallet(t, "bob")
	for i := 0; i < 5; i++ {
		if _, err := e.lobbies.Leave("bob", lobbyID); err != nil {
			t.Fatalf("leave %d: %v", i, err)
		}
		if _, err := e.lobbies.Join("bob", lobbyID, ""); err != nil {
			t.Fatalf("join %d: %v", i, err)
		}
	}
	end := e.wallet(t, "bob")
	t.Logf("bob wallet start=%d end=%d delta=%d", start, end, end-start)
	if end != start {
		t.Errorf("LEAVE/REJOIN MINTS MONEY: delta=%d", end-start)
	}
}

// PoC 6: settle a lobby that is in "settling" state twice by forcing status
// back to settling between calls (models a crash/retry or an admin nudge).
func TestPoCSettlingStatusReplay(t *testing.T) {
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
	aliceA, carolA := e.wallet(t, "alice"), e.wallet(t, "carol")

	// An operator/crash-recovery path flips a settled lobby back to "settling".
	l, _ := e.store.Lobbies().Get(lobbyID)
	l.Status = domain.LobbySettling
	if err := e.store.Lobbies().Update(l); err != nil {
		t.Fatal(err)
	}

	// The winner stamp must reject the replay even though the status says
	// "settling", because that stamp is the durable record that money moved.
	if _, err := e.lobbies.Settle("alice", lobbyID); err == nil {
		t.Error("replay settle succeeded; expected conflict")
	}
	aliceB, carolB := e.wallet(t, "alice"), e.wallet(t, "carol")
	t.Logf("alice %d -> %d (delta %d), carol %d -> %d (delta %d)",
		aliceA, aliceB, aliceB-aliceA, carolA, carolB, carolB-carolA)
	if aliceB != aliceA {
		t.Errorf("POT PAID TWICE via settling replay: +%d", aliceB-aliceA)
	}
	if carolB != carolA {
		t.Errorf("BET PAID TWICE via settling replay: +%d", carolB-carolA)
	}
}

// PoC 7: after settle, are bets on a settled lobby still placeable/cancellable?
func TestPoCCancelAfterSettle(t *testing.T) {
	e, lobbyID := newBetLobby(t, true)
	b, err := e.bets.Place("carol", lobbyID, service.PlaceBetInput{OnUserID: "bob", AmountPence: 1000})
	if err != nil {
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
	before := e.wallet(t, "carol")
	_, cerr := e.bets.Cancel("carol", b.ID)
	t.Logf("cancel-after-settle err=%v wallet %d -> %d", cerr, before, e.wallet(t, "carol"))
	if e.wallet(t, "carol") != before {
		t.Errorf("REFUND ON A LOST BET: +%d", e.wallet(t, "carol")-before)
	}
}
