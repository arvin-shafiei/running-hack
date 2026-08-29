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

func newWalletEnv(t *testing.T) (*service.WalletService, *jsonstore.Store) {
	t.Helper()
	st, err := jsonstore.New(t.TempDir(), false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	clock := platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	return service.NewWalletService(st, clock, &seqIDGen{}), st
}

func seedWalletUser(t *testing.T, st *jsonstore.Store, id string, wallet int) {
	t.Helper()
	u := &domain.User{ID: id, Email: id + "@x.com", DisplayName: id, Roles: []string{domain.GlobalRoleUser}, WalletPence: wallet}
	if err := st.Users().Create(u); err != nil {
		t.Fatalf("seed user %s: %v", id, err)
	}
}

func TestDepositCreditsAndRecordsTransaction(t *testing.T) {
	wsvc, st := newWalletEnv(t)
	seedWalletUser(t, st, "u1", 500)

	user, tx, err := wsvc.Deposit("u1", 1000, service.CardInput{
		Brand: "visa", Last4: "4242", ExpMonth: 12, ExpYear: 2030,
	})
	if err != nil {
		t.Fatalf("deposit: %v", err)
	}
	if user.WalletPence != 1500 {
		t.Fatalf("balance after deposit = %d, want 1500", user.WalletPence)
	}
	if tx.Type != domain.TxDeposit || tx.AmountPence != 1000 || tx.Status != domain.TxSettled {
		t.Fatalf("unexpected deposit tx: %+v", tx)
	}
	if tx.Card == nil || tx.Card.Brand != "visa" || tx.Card.Last4 != "4242" ||
		tx.Card.ExpMonth != 12 || tx.Card.ExpYear != 2030 {
		t.Fatalf("expected card metadata on deposit tx, got %+v", tx.Card)
	}

	// The balance and ledger must be persisted.
	stored, _ := st.Users().Get("u1")
	if stored.WalletPence != 1500 {
		t.Fatalf("persisted balance = %d, want 1500", stored.WalletPence)
	}
	txns, _ := st.Transactions().ListByUser("u1")
	if len(txns) != 1 {
		t.Fatalf("expected 1 ledger entry, got %d", len(txns))
	}
}

func TestDepositRejectsNonPositiveAmount(t *testing.T) {
	wsvc, st := newWalletEnv(t)
	seedWalletUser(t, st, "u1", 500)
	if _, _, err := wsvc.Deposit("u1", 0, service.CardInput{}); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for zero deposit, got %v", err)
	}
	if _, _, err := wsvc.Deposit("u1", -100, service.CardInput{}); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for negative deposit, got %v", err)
	}
}

func TestWithdrawDebitsAndRecordsTransaction(t *testing.T) {
	wsvc, st := newWalletEnv(t)
	seedWalletUser(t, st, "u1", 1000)

	user, tx, err := wsvc.Withdraw("u1", 400)
	if err != nil {
		t.Fatalf("withdraw: %v", err)
	}
	if user.WalletPence != 600 {
		t.Fatalf("balance after withdraw = %d, want 600", user.WalletPence)
	}
	if tx.Type != domain.TxWithdrawal || tx.AmountPence != -400 {
		t.Fatalf("unexpected withdrawal tx: %+v", tx)
	}
}

func TestWithdrawRejectsOverdraw(t *testing.T) {
	wsvc, st := newWalletEnv(t)
	seedWalletUser(t, st, "u1", 300)

	if _, _, err := wsvc.Withdraw("u1", 500); !errors.Is(err, domain.ErrBadRequest) {
		t.Fatalf("expected ErrBadRequest for overdraw, got %v", err)
	}
	// A rejected withdrawal must not change the balance or write a ledger entry.
	stored, _ := st.Users().Get("u1")
	if stored.WalletPence != 300 {
		t.Fatalf("balance changed on failed withdraw: %d, want 300", stored.WalletPence)
	}
	txns, _ := st.Transactions().ListByUser("u1")
	if len(txns) != 0 {
		t.Fatalf("expected no ledger entry on failed withdraw, got %d", len(txns))
	}
}

func TestSummaryReturnsBalanceAndLedger(t *testing.T) {
	wsvc, st := newWalletEnv(t)
	seedWalletUser(t, st, "u1", 200)
	if _, _, err := wsvc.Deposit("u1", 800, service.CardInput{Brand: "mastercard", Last4: "5555"}); err != nil {
		t.Fatalf("deposit: %v", err)
	}
	balance, txns, err := wsvc.Summary("u1")
	if err != nil {
		t.Fatalf("summary: %v", err)
	}
	if balance != 1000 {
		t.Fatalf("summary balance = %d, want 1000", balance)
	}
	if len(txns) != 1 {
		t.Fatalf("summary ledger = %d entries, want 1", len(txns))
	}
}
