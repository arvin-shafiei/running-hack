// Package service holds the application use-cases. Everything here depends only
// on ports (store.Store, platform.Clock, platform.IDGen) and the domain — never
// on HTTP or concrete adapters. Permission rules (ARCHITECTURE.md §7) live here
// so they are enforced regardless of transport.
package service

import (
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// DefaultWalletPence is the play-money balance granted to newly registered
// users (£100.00).
const DefaultWalletPence = 10000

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

// Register creates a new user and returns an auth token.
func (a *AuthService) Register(email, displayName string) (*domain.User, string, error) {
	email = normalizeEmail(email)
	displayName = strings.TrimSpace(displayName)
	if email == "" || displayName == "" {
		return nil, "", fmt.Errorf("%w: email and displayName are required", domain.ErrBadRequest)
	}
	if existing, err := a.store.Users().GetByEmail(email); err == nil && existing != nil {
		return nil, "", fmt.Errorf("%w: email already registered", domain.ErrConflict)
	}
	u := &domain.User{
		ID:          a.idgen.New(),
		Email:       email,
		DisplayName: displayName,
		Roles:       []string{domain.GlobalRoleUser},
		WalletPence: DefaultWalletPence,
		CreatedAt:   a.now(),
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

// Login resolves a user by email and returns an auth token. (Mock: no password.)
func (a *AuthService) Login(email string) (*domain.User, string, error) {
	email = normalizeEmail(email)
	if email == "" {
		return nil, "", fmt.Errorf("%w: email is required", domain.ErrBadRequest)
	}
	u, err := a.store.Users().GetByEmail(email)
	if err != nil {
		return nil, "", fmt.Errorf("%w: no user with that email", domain.ErrNotFound)
	}
	token, err := a.provider.IssueToken(u.ID)
	if err != nil {
		return nil, "", err
	}
	return u, token, nil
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
