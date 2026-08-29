// Package service holds the application use-cases. Everything here depends only
// on ports (store.Store, platform.Clock, platform.IDGen) and the domain — never
// on HTTP or concrete adapters. Permission rules (ARCHITECTURE.md §7) live here
// so they are enforced regardless of transport.
package service

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// DefaultWalletPence is the play-money welcome balance granted to newly
// registered users (£50.00). It has to cover the dearest buy-in plus a side
// bet, or a new account can only afford the cheapest lobby on the board.
const DefaultWalletPence = 5000

// AuthProvider is the swappable authentication seam. The mock implementation
// treats the opaque token as the userId; a real JWT/OAuth provider can be
// dropped in without touching services or handlers.
type AuthProvider interface {
	// IssueToken mints an opaque token for a user.
	IssueToken(userID string) (string, error)
	// ResolveToken maps a token back to a userID.
	ResolveToken(token string) (string, error)
}

// MockAuthProvider issues tokens equal to the userId.
type MockAuthProvider struct{}

func (MockAuthProvider) IssueToken(userID string) (string, error) { return userID, nil }

func (MockAuthProvider) ResolveToken(token string) (string, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return "", domain.ErrUnauthorized
	}
	return token, nil
}

// AuthService implements register/login/me and token authentication.
type AuthService struct {
	store    store.Store
	clock    platform.Clock
	idgen    platform.IDGen
	provider AuthProvider
}

func NewAuthService(s store.Store, c platform.Clock, id platform.IDGen, p AuthProvider) *AuthService {
	return &AuthService{store: s, clock: c, idgen: id, provider: p}
}

// Register creates a new user with a salted SHA-256 password hash and returns
// an auth token. The email must be unique (409 conflict otherwise). New users
// start with the DefaultWalletPence welcome balance.
func (a *AuthService) Register(email, displayName, password string) (*domain.User, string, error) {
	email = normalizeEmail(email)
	displayName = strings.TrimSpace(displayName)
	if email == "" || displayName == "" {
		return nil, "", fmt.Errorf("%w: email and displayName are required", domain.ErrBadRequest)
	}
	if password == "" {
		return nil, "", fmt.Errorf("%w: password is required", domain.ErrBadRequest)
	}
	if existing, err := a.store.Users().GetByEmail(email); err == nil && existing != nil {
		return nil, "", fmt.Errorf("%w: email already registered", domain.ErrConflict)
	}
	salt, err := newSalt()
	if err != nil {
		return nil, "", err
	}
	u := &domain.User{
		ID:           a.idgen.New(),
		Email:        email,
		DisplayName:  displayName,
		Roles:        []string{domain.GlobalRoleUser},
		WalletPence:  DefaultWalletPence,
		CreatedAt:    a.now(),
		PasswordSalt: salt,
		PasswordHash: hashPassword(salt, password),
	}
	if err := a.store.Users().Create(u); err != nil {
		return nil, "", err
	}
	token, err := a.provider.IssueToken(u.ID)
	if err != nil {
		return nil, "", err
	}
	return u, token, nil
}

// Login resolves a user by email, verifies the salted password hash, and
// returns an auth token. Bad email or password both yield 401 (unauthorized)
// so the response never reveals which emails are registered.
func (a *AuthService) Login(email, password string) (*domain.User, string, error) {
	email = normalizeEmail(email)
	if email == "" || password == "" {
		return nil, "", fmt.Errorf("%w: email and password are required", domain.ErrBadRequest)
	}
	u, err := a.store.Users().GetByEmail(email)
	if err != nil || !verifyPassword(u, password) {
		return nil, "", fmt.Errorf("%w: invalid email or password", domain.ErrUnauthorized)
	}
	token, err := a.provider.IssueToken(u.ID)
	if err != nil {
		return nil, "", err
	}
	return u, token, nil
}

// hashPassword returns hex(sha256(salt + password)).
func hashPassword(salt, password string) string {
	sum := sha256.Sum256([]byte(salt + password))
	return hex.EncodeToString(sum[:])
}

// newSalt returns a fresh 16-byte hex salt from crypto/rand.
func newSalt() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("service: crypto/rand failed: %w", err)
	}
	return hex.EncodeToString(b), nil
}

// verifyPassword reports whether password matches the user's stored salted
// hash, using a constant-time comparison. A user without a stored hash (legacy
// or seeded account) can never authenticate by password.
func verifyPassword(u *domain.User, password string) bool {
	if u == nil || u.PasswordHash == "" || u.PasswordSalt == "" {
		return false
	}
	got := hashPassword(u.PasswordSalt, password)
	return subtle.ConstantTimeCompare([]byte(got), []byte(u.PasswordHash)) == 1
}

// Authenticate resolves an opaque token to the current user. Used by the HTTP
// auth middleware.
func (a *AuthService) Authenticate(token string) (*domain.User, error) {
	userID, err := a.provider.ResolveToken(token)
	if err != nil {
		return nil, domain.ErrUnauthorized
	}
	u, err := a.store.Users().Get(userID)
	if err != nil {
		return nil, domain.ErrUnauthorized
	}
	return u, nil
}

// Me returns the user for a given id.
func (a *AuthService) Me(userID string) (*domain.User, error) {
	return a.store.Users().Get(userID)
}

func (a *AuthService) now() string { return a.clock.Now().UTC().Format(time.RFC3339) }

func normalizeEmail(email string) string { return strings.ToLower(strings.TrimSpace(email)) }
