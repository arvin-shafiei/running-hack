package service_test

import (
	"errors"
	"testing"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

func newAuthService(t *testing.T) (*service.AuthService, *jsonstore.Store) {
	t.Helper()
	st, err := jsonstore.New(t.TempDir(), false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	clock := platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	return service.NewAuthService(st, clock, &seqIDGen{}, service.MockAuthProvider{}), st
}

func TestRegisterHashesPasswordAndGrantsWelcomeBalance(t *testing.T) {
	auth, st := newAuthService(t)

	user, token, err := auth.Register("Alice@Example.com", "Alice", "s3cret-pw")
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	if token == "" {
		t.Fatalf("expected a token")
	}
	if user.Email != "alice@example.com" {
		t.Fatalf("email not normalized: %q", user.Email)
	}
	// The exact figure is a product call, but it has to clear the dearest seeded
	// buy-in (1000) or a new account cannot join most of the board.
	if service.DefaultWalletPence < 1000 {
		t.Fatalf("DefaultWalletPence = %d, want >= 1000 so a new user can afford a lobby", service.DefaultWalletPence)
	}
	if user.WalletPence != service.DefaultWalletPence {
		t.Fatalf("welcome balance = %d, want %d", user.WalletPence, service.DefaultWalletPence)
	}

	// The stored user must carry a salted hash, never the plaintext password.
	stored, err := st.Users().Get(user.ID)
	if err != nil {
		t.Fatalf("get stored user: %v", err)
	}
	if stored.PasswordSalt == "" || stored.PasswordHash == "" {
		t.Fatalf("expected password hash+salt to be persisted")
	}
	if stored.PasswordHash == "s3cret-pw" {
		t.Fatalf("password stored in plaintext!")
	}
	if len(stored.PasswordHash) != 64 { // hex(sha256) is 32 bytes = 64 hex chars
		t.Fatalf("password hash is not a hex sha256: %q", stored.PasswordHash)
	}
}

func TestRegisterRequiresPassword(t *testing.T) {
	auth, _ := newAuthService(t)
	if _, _, err := auth.Register("x@example.com", "X", ""); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for empty password, got %v", err)
	}
}

func TestRegisterDuplicateEmailConflict(t *testing.T) {
	auth, _ := newAuthService(t)
	if _, _, err := auth.Register("bob@example.com", "Bob", "pw-one"); err != nil {
		t.Fatalf("first register: %v", err)
	}
	if _, _, err := auth.Register("BOB@example.com", "Bob Two", "pw-two"); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("expected ErrConflict for duplicate email, got %v", err)
	}
}

func TestLoginCorrectPasswordSucceeds(t *testing.T) {
	auth, _ := newAuthService(t)
	registered, _, err := auth.Register("carol@example.com", "Carol", "hunter2")
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	user, token, err := auth.Login("Carol@example.com", "hunter2")
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	if token == "" || user == nil || user.ID != registered.ID {
		t.Fatalf("expected the registered user + token on good login")
	}
}

func TestLoginWrongPasswordUnauthorized(t *testing.T) {
	auth, _ := newAuthService(t)
	if _, _, err := auth.Register("dan@example.com", "Dan", "correct-horse"); err != nil {
		t.Fatalf("register: %v", err)
	}
	if _, _, err := auth.Login("dan@example.com", "wrong-password"); !errors.Is(err, domain.ErrUnauthorized) {
		t.Fatalf("expected ErrUnauthorized for wrong password, got %v", err)
	}
}

func TestLoginUnknownEmailUnauthorized(t *testing.T) {
	auth, _ := newAuthService(t)
	if _, _, err := auth.Login("nobody@example.com", "whatever"); !errors.Is(err, domain.ErrUnauthorized) {
		t.Fatalf("expected ErrUnauthorized for unknown email, got %v", err)
	}
}
