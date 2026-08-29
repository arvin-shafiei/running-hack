package service

import (
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// WalletService owns the coin wallet use-cases: deposit (credit), withdraw
// (debit), and the balance+ledger summary. All amounts are integer pence. It
// writes the append-only transaction ledger for every balance change.
//
// This is play money: deposits are mock payments. The backend never receives
// or stores a full card number — only the non-sensitive card metadata carried
// on CardInput.
type WalletService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
}

func NewWalletService(s store.Store, c platform.Clock, id platform.IDGen) *WalletService {
	return &WalletService{store: s, clock: c, idgen: id}
}

// CardInput is the non-sensitive card metadata attached to a mock deposit.
type CardInput struct {
	Brand    string
	Last4    string
	ExpMonth int
	ExpYear  int
}

// Deposit credits the user's wallet by amountPence and records a "deposit"
// ledger entry carrying the card metadata. amountPence must be positive.
func (s *WalletService) Deposit(userID string, amountPence int, card CardInput) (*domain.User, *domain.Transaction, error) {
	if amountPence <= 0 {
		return nil, nil, fmt.Errorf("%w: amountPence must be greater than zero", domain.ErrBadRequest)
	}
	user, err := s.store.Users().Get(userID)
	if err != nil {
		return nil, nil, err
	}
	user.WalletPence += amountPence
	if err := s.store.Users().Update(user); err != nil {
		return nil, nil, err
	}
	tx := &domain.Transaction{
		ID:          s.idgen.New(),
		UserID:      userID,
		Type:        domain.TxDeposit,
		AmountPence: amountPence,
		Status:      domain.TxSettled,
		CreatedAt:   s.now(),
		Card: &domain.CardMetadata{
			Brand:    strings.TrimSpace(card.Brand),
			Last4:    strings.TrimSpace(card.Last4),
			ExpMonth: card.ExpMonth,
			ExpYear:  card.ExpYear,
		},
	}
	if err := s.store.Transactions().Create(tx); err != nil {
		return nil, nil, err
	}
	return user, tx, nil
}

// Withdraw debits amountPence from the user's wallet and records a "withdrawal"
// ledger entry. amountPence must be positive and must not exceed the balance.
func (s *WalletService) Withdraw(userID string, amountPence int) (*domain.User, *domain.Transaction, error) {
	if amountPence <= 0 {
		return nil, nil, fmt.Errorf("%w: amountPence must be greater than zero", domain.ErrBadRequest)
	}
	user, err := s.store.Users().Get(userID)
	if err != nil {
		return nil, nil, err
	}
	if amountPence > user.WalletPence {
		return nil, nil, fmt.Errorf("%w: amount exceeds wallet balance", domain.ErrBadRequest)
	}
	user.WalletPence -= amountPence
	if err := s.store.Users().Update(user); err != nil {
		return nil, nil, err
	}
	tx := &domain.Transaction{
		ID:          s.idgen.New(),
		UserID:      userID,
		Type:        domain.TxWithdrawal,
		AmountPence: -amountPence,
		Status:      domain.TxSettled,
		CreatedAt:   s.now(),
	}
	if err := s.store.Transactions().Create(tx); err != nil {
		return nil, nil, err
	}
	return user, tx, nil
}

// Summary returns the user's current balance and full wallet ledger. It is a
// convenience composition of the user record and their transactions.
func (s *WalletService) Summary(userID string) (int, []*domain.Transaction, error) {
	user, err := s.store.Users().Get(userID)
	if err != nil {
		return 0, nil, err
	}
	txns, err := s.store.Transactions().ListByUser(userID)
	if err != nil {
		return 0, nil, err
	}
	return user.WalletPence, txns, nil
}

func (s *WalletService) now() string { return s.clock.Now().UTC().Format(time.RFC3339) }
