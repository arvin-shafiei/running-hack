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

func TestVerificationApprovalMarksResultVerified(t *testing.T) {
	st, _ := jsonstore.New(t.TempDir(), false)
	clock := platform.FixedClock{T: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)}
	idgen := &seqIDGen{}
	lobbies := service.NewLobbyService(st, clock, idgen)
	verifs := service.NewVerificationService(st, clock, idgen)

	for _, id := range []string{"a", "b", "c"} {
		if err := st.Users().Create(&domain.User{ID: id, Email: id + "@x.com", DisplayName: id, Roles: []string{domain.GlobalRoleUser}, WalletPence: 10000}); err != nil {
			t.Fatalf("user: %v", err)
		}
	}
	if err := st.Challenges().Create(&domain.Challenge{ID: "ch", Type: "custom", Title: "c", Unit: "reps", HigherWins: true}); err != nil {
		t.Fatalf("challenge: %v", err)
	}

	lobby, err := lobbies.Create("a", service.CreateLobbyInput{ChallengeID: "ch", Name: "L", StakePence: 100, MaxMembers: 4})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := lobbies.Join("b", lobby.ID, ""); err != nil {
		t.Fatalf("join b: %v", err)
	}
	if _, err := lobbies.Join("c", lobby.ID, ""); err != nil {
		t.Fatalf("join c: %v", err)
	}
	if _, err := lobbies.Lock("a", lobby.ID); err != nil {
		t.Fatalf("lock: %v", err)
	}
	if _, err := lobbies.SubmitResult("a", lobby.ID, 42, nil); err != nil {
		t.Fatalf("result: %v", err)
	}

	// Claimant "a" opens a result verification. Reviewers b + c => required
	// approvals = 2/2 + 1 = 2.
	v, err := verifs.Open("a", lobby.ID, domain.VerifyResult, domain.Evidence{Type: "note", Payload: map[string]any{"reps": 42}})
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if v.RequiredApprovals != 2 {
		t.Fatalf("requiredApprovals = %d, want 2", v.RequiredApprovals)
	}

	// Claimant cannot vote on their own request.
	if _, err := verifs.Vote("a", v.ID, domain.DecisionApprove, ""); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for self-vote, got %v", err)
	}

	// First approval: still pending.
	got, err := verifs.Vote("b", v.ID, domain.DecisionApprove, "looks good")
	if err != nil {
		t.Fatalf("vote b: %v", err)
	}
	if got.Status != domain.VerifyPending {
		t.Fatalf("expected pending after 1 approval, got %q", got.Status)
	}

	// Double vote rejected.
	if _, err := verifs.Vote("b", v.ID, domain.DecisionApprove, ""); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("expected ErrConflict for double vote, got %v", err)
	}

	// Second approval reaches the threshold -> approved, result verified.
	got, err = verifs.Vote("c", v.ID, domain.DecisionApprove, "confirmed")
	if err != nil {
		t.Fatalf("vote c: %v", err)
	}
	if got.Status != domain.VerifyApproved {
		t.Fatalf("expected approved, got %q", got.Status)
	}

	updated, _ := st.Lobbies().Get(lobby.ID)
	m := updated.Member("a")
	if m == nil || m.Result == nil || !m.Result.Verified {
		t.Fatalf("claimant result was not marked verified: %+v", m)
	}
}
