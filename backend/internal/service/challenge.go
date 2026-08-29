package service

import (
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// ChallengeService creates and reads challenge definitions.
type ChallengeService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
}

func NewChallengeService(s store.Store, c platform.Clock, id platform.IDGen) *ChallengeService {
	return &ChallengeService{store: s, clock: c, idgen: id}
}

// CreateChallengeInput carries the fields accepted by Create.
type CreateChallengeInput struct {
	Type         string
	Title        string
	Description  string
	Unit         string
	HigherWins   bool
	TrackingMode string
}

// Create validates and persists a new challenge owned by userID.
func (s *ChallengeService) Create(userID string, in CreateChallengeInput) (*domain.Challenge, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: title is required", domain.ErrBadRequest)
	}
	typ := strings.TrimSpace(in.Type)
	if typ == "" {
		typ = "custom"
	}
	tracking := strings.TrimSpace(in.TrackingMode)
	if tracking == "" {
		tracking = "honor"
	}
	ch := &domain.Challenge{
		ID:           s.idgen.New(),
		Type:         typ,
		Title:        title,
		Description:  strings.TrimSpace(in.Description),
		Unit:         strings.TrimSpace(in.Unit),
		HigherWins:   in.HigherWins,
		TrackingMode: tracking,
		CreatedBy:    userID,
		CreatedAt:    s.clock.Now().UTC().Format(time.RFC3339),
	}
	if err := s.store.Challenges().Create(ch); err != nil {
		return nil, err
	}
	return ch, nil
}

// List returns all challenges.
func (s *ChallengeService) List() ([]*domain.Challenge, error) {
	return s.store.Challenges().List()
}

// Get returns a challenge by id.
func (s *ChallengeService) Get(id string) (*domain.Challenge, error) {
	return s.store.Challenges().Get(id)
}
