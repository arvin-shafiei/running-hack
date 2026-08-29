package jsonstore_test

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

func TestUserRoundTripAndAtomicWrite(t *testing.T) {
	dir := t.TempDir()
	st, err := jsonstore.New(dir, false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}

	u := &domain.User{
		ID:          "u1",
		Email:       "a@b.com",
		DisplayName: "Ada",
		Roles:       []string{domain.GlobalRoleUser},
		WalletPence: 5000,
		CreatedAt:   "2026-01-01T00:00:00Z",
	}
	if err := st.Users().Create(u); err != nil {
		t.Fatalf("create: %v", err)
	}

	// The collection file must exist and be valid JSON; no temp file may remain.
	path := filepath.Join(dir, "users.json")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("collection file not written: %v", err)
	}
	var arr []json.RawMessage
	if err := json.Unmarshal(data, &arr); err != nil {
		t.Fatalf("collection file is not a JSON array: %v", err)
	}
	if _, err := os.Stat(path + ".tmp"); !os.IsNotExist(err) {
		t.Fatalf("temp file was not cleaned up after atomic write")
	}

	// Get returns an isolated clone (mutating it must not affect the store).
	got, err := st.Users().Get("u1")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if got.DisplayName != "Ada" || got.WalletPence != 5000 {
		t.Fatalf("unexpected user: %+v", got)
	}
	got.DisplayName = "Mutated"
	again, _ := st.Users().Get("u1")
	if again.DisplayName != "Ada" {
		t.Fatalf("store aliased returned pointer: got %q", again.DisplayName)
	}

	// Update persists.
	u.WalletPence = 1234
	if err := st.Users().Update(u); err != nil {
		t.Fatalf("update: %v", err)
	}
	after, _ := st.Users().Get("u1")
	if after.WalletPence != 1234 {
		t.Fatalf("update not persisted: %d", after.WalletPence)
	}

	// Reload from disk: data survives a fresh store instance.
	st2, err := jsonstore.New(dir, false)
	if err != nil {
		t.Fatalf("reopen store: %v", err)
	}
	reloaded, err := st2.Users().Get("u1")
	if err != nil {
		t.Fatalf("get after reload: %v", err)
	}
	if reloaded.WalletPence != 1234 || reloaded.Email != "a@b.com" {
		t.Fatalf("reloaded user mismatch: %+v", reloaded)
	}

	// GetByEmail is case-insensitive.
	byEmail, err := st2.Users().GetByEmail("A@B.com")
	if err != nil {
		t.Fatalf("get by email: %v", err)
	}
	if byEmail.ID != "u1" {
		t.Fatalf("get by email wrong user: %+v", byEmail)
	}
}

func TestSentinelErrors(t *testing.T) {
	st, _ := jsonstore.New(t.TempDir(), false)
	if _, err := st.Users().Get("missing"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
	u := &domain.User{ID: "dup"}
	if err := st.Users().Create(u); err != nil {
		t.Fatalf("create: %v", err)
	}
	if err := st.Users().Create(u); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("expected ErrConflict, got %v", err)
	}
}

func TestSeeding(t *testing.T) {
	dir := t.TempDir()
	seedDir := filepath.Join(dir, "seed")
	if err := os.MkdirAll(seedDir, 0o755); err != nil {
		t.Fatalf("mkdir seed: %v", err)
	}
	seed := `[{"id":"seed-1","email":"seed@x.com","displayName":"Seeded","roles":["user"],"walletPence":700,"createdAt":"2026-01-01T00:00:00Z"}]`
	if err := os.WriteFile(filepath.Join(seedDir, "users.json"), []byte(seed), 0o644); err != nil {
		t.Fatalf("write seed: %v", err)
	}

	// With seeding enabled, the seed hydrates and is written through to target.
	st, err := jsonstore.New(dir, true)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	got, err := st.Users().Get("seed-1")
	if err != nil {
		t.Fatalf("seeded user not loaded: %v", err)
	}
	if got.WalletPence != 700 {
		t.Fatalf("seeded wallet mismatch: %d", got.WalletPence)
	}
	if _, err := os.Stat(filepath.Join(dir, "users.json")); err != nil {
		t.Fatalf("seed not written through to collection file: %v", err)
	}

	// With seeding disabled and an empty dir, collections start empty.
	empty, _ := jsonstore.New(t.TempDir(), false)
	list, err := empty.Users().List()
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(list) != 0 {
		t.Fatalf("expected empty collection, got %d", len(list))
	}
}

func TestLobbyAndTransactionQueries(t *testing.T) {
	st, _ := jsonstore.New(t.TempDir(), false)
	_ = st.Lobbies().Create(&domain.Lobby{ID: "l1", Status: domain.LobbyOpen, Visibility: domain.VisibilityPublic})
	_ = st.Lobbies().Create(&domain.Lobby{ID: "l2", Status: domain.LobbyLocked, Visibility: domain.VisibilityPublic})
	_ = st.Lobbies().Create(&domain.Lobby{ID: "l3", Status: domain.LobbyOpen, Visibility: domain.VisibilityPrivate})

	open, err := st.Lobbies().ListOpenPublic()
	if err != nil {
		t.Fatalf("list open public: %v", err)
	}
	if len(open) != 1 || open[0].ID != "l1" {
		t.Fatalf("ListOpenPublic wrong result: %+v", open)
	}

	_ = st.Transactions().Create(&domain.Transaction{ID: "t1", UserID: "u1", Type: domain.TxStake, AmountPence: -500})
	_ = st.Transactions().Create(&domain.Transaction{ID: "t2", UserID: "u2", Type: domain.TxStake, AmountPence: -500})
	_ = st.Transactions().Create(&domain.Transaction{ID: "t3", UserID: "u1", Type: domain.TxPayout, AmountPence: 1000})

	byUser, err := st.Transactions().ListByUser("u1")
	if err != nil {
		t.Fatalf("list by user: %v", err)
	}
	if len(byUser) != 2 {
		t.Fatalf("ListByUser expected 2, got %d", len(byUser))
	}
}
