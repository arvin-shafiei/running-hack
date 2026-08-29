package service

import (
	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// UserService provides read access to users and their ledger, backing the
// /users endpoints.
type UserService struct {
	store store.Store
}

func NewUserService(s store.Store) *UserService { return &UserService{store: s} }

// Get returns a user by id.
func (s *UserService) Get(id string) (*domain.User, error) {
	return s.store.Users().Get(id)
}

// Transactions returns the wallet ledger for a user (may be empty).
func (s *UserService) Transactions(userID string) ([]*domain.Transaction, error) {
	// Surface a clean not-found if the user does not exist.
	if _, err := s.store.Users().Get(userID); err != nil {
		return nil, err
	}
	return s.store.Transactions().ListByUser(userID)
}
