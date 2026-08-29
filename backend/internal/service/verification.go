package service

import (
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// VerificationService handles proof-of-result requests and peer voting.
type VerificationService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
}

func NewVerificationService(s store.Store, c platform.Clock, id platform.IDGen) *VerificationService {
	return &VerificationService{store: s, clock: c, idgen: id}
}

// ListByLobby returns all verifications for a lobby.
func (s *VerificationService) ListByLobby(lobbyID string) ([]*domain.Verification, error) {
	if _, err := s.store.Lobbies().Get(lobbyID); err != nil {
		return nil, err
	}
	return s.store.Verifications().ListByLobby(lobbyID)
}

// Open creates a verification request. A "result" request may only be opened by
// a member for themselves; other kinds require lobby membership or admin.
func (s *VerificationService) Open(userID, lobbyID, kind string, ev domain.Evidence) (*domain.Verification, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	kind = strings.TrimSpace(kind)
	if kind == "" {
		kind = domain.VerifyResult
	}

	member := lobby.Member(userID)
	isAdmin := false
	if u, uerr := s.store.Users().Get(userID); uerr == nil {
		isAdmin = u.IsAdmin()
	}
	if member == nil && !isAdmin {
		return nil, fmt.Errorf("%w: only a lobby member may open a verification", domain.ErrForbidden)
	}
	if kind == domain.VerifyResult && member == nil {
		return nil, fmt.Errorf("%w: only a member may open a result verification for themselves", domain.ErrForbidden)
	}

	v := &domain.Verification{
		ID:                s.idgen.New(),
		LobbyID:           lobbyID,
		UserID:            userID,
		Kind:              kind,
		Evidence:          ev,
		Status:            domain.VerifyPending,
		RequiredApprovals: requiredApprovalsFor(lobby, userID),
		Votes:             []domain.Vote{},
		CreatedAt:         s.now(),
	}
	if err := s.store.Verifications().Create(v); err != nil {
		return nil, err
	}
	return v, nil
}

// Vote records a reviewer's decision and auto-resolves the verification once
// RequiredApprovals approvals (or rejections) are reached. On approval of a
// "result" verification, the claimant's membership result is marked verified.
func (s *VerificationService) Vote(reviewerID, verificationID, decision, note string) (*domain.Verification, error) {
	decision = strings.TrimSpace(decision)
	if decision != domain.DecisionApprove && decision != domain.DecisionReject {
		return nil, fmt.Errorf("%w: decision must be approve or reject", domain.ErrBadRequest)
	}
	v, err := s.store.Verifications().Get(verificationID)
	if err != nil {
		return nil, err
	}
	if v.Status != domain.VerifyPending {
		return nil, fmt.Errorf("%w: verification is already resolved", domain.ErrConflict)
	}
	lobby, err := s.store.Lobbies().Get(v.LobbyID)
	if err != nil {
		return nil, err
	}
	if reviewerID == v.UserID {
		return nil, fmt.Errorf("%w: cannot vote on your own verification", domain.ErrForbidden)
	}
	isMember := lobby.Member(reviewerID) != nil
	isAdmin := false
	if u, uerr := s.store.Users().Get(reviewerID); uerr == nil {
		isAdmin = u.IsAdmin()
	}
	if !isMember && !isAdmin {
		return nil, fmt.Errorf("%w: only lobby members or admins may vote", domain.ErrForbidden)
	}
	if v.HasVoted(reviewerID) {
		return nil, fmt.Errorf("%w: you have already voted", domain.ErrConflict)
	}

	v.Votes = append(v.Votes, domain.Vote{
		ReviewerID: reviewerID,
		Decision:   decision,
		Note:       strings.TrimSpace(note),
		At:         s.now(),
	})

	switch {
	case v.Approvals() >= v.RequiredApprovals:
		v.Status = domain.VerifyApproved
		v.ResolvedAt = s.now()
		if v.Kind == domain.VerifyResult {
			if err := s.markResultVerified(lobby, v.UserID); err != nil {
				return nil, err
			}
		}
	case v.Rejections() >= v.RequiredApprovals:
		v.Status = domain.VerifyRejected
		v.ResolvedAt = s.now()
	}

	if err := s.store.Verifications().Update(v); err != nil {
		return nil, err
	}
	return v, nil
}

// markResultVerified flips the claimant's membership result to verified.
func (s *VerificationService) markResultVerified(lobby *domain.Lobby, claimantID string) error {
	m := lobby.Member(claimantID)
	if m == nil || m.Result == nil {
		return nil // nothing to mark; not an error
	}
	m.Result.Verified = true
	return s.store.Lobbies().Update(lobby)
}

// requiredApprovalsFor returns a simple majority of the eligible reviewers
// (every member except the claimant), with a floor of 1.
func requiredApprovalsFor(lobby *domain.Lobby, claimantID string) int {
	others := 0
	for i := range lobby.Members {
		if lobby.Members[i].UserID != claimantID {
			others++
		}
	}
	if others <= 0 {
		return 1
	}
	return others/2 + 1
}

func (s *VerificationService) now() string { return s.clock.Now().UTC().Format(time.RFC3339) }
