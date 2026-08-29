package service

import (
	"crypto/rand"
	"fmt"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// BetSettler resolves the spectator betting pool attached to a lobby. It is a
// narrow port so LobbyService drives bet settlement without depending on the
// whole BetService, and so a lobby with no betting layer wired still settles.
type BetSettler interface {
	SettleLobby(lobbyID, winnerUserID string) error
	VoidLobby(lobbyID string) error
}

// LobbyService owns the lobby lifecycle: create, join, leave, lock, submit
// results, and settle. It also debits/credits wallets and writes the ledger.
type LobbyService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
	bets  BetSettler // optional; nil until AttachBets is called
}

func NewLobbyService(s store.Store, c platform.Clock, id platform.IDGen) *LobbyService {
	return &LobbyService{store: s, clock: c, idgen: id}
}

// AttachBets wires the spectator betting pool into the lobby lifecycle. It is a
// setter rather than a constructor argument because the two services reference
// each other; the composition root builds both, then links them.
func (s *LobbyService) AttachBets(b BetSettler) { s.bets = b }

// CreateLobbyInput carries the fields accepted by Create.
type CreateLobbyInput struct {
	ChallengeID string
	Name        string
	Visibility  string
	StakePence  int
	MaxMembers  int
	StartsAt    string
	EndsAt      string
}

// LobbyFilter narrows a browse query. Empty fields are ignored.
type LobbyFilter struct {
	Status      string
	Visibility  string
	ChallengeID string
}

// Get returns a lobby by id.
func (s *LobbyService) Get(id string) (*domain.Lobby, error) {
	return s.store.Lobbies().Get(id)
}

// List returns lobbies matching the filter (browse).
func (s *LobbyService) List(f LobbyFilter) ([]*domain.Lobby, error) {
	all, err := s.store.Lobbies().List()
	if err != nil {
		return nil, err
	}
	out := make([]*domain.Lobby, 0, len(all))
	for _, l := range all {
		if f.Status != "" && l.Status != f.Status {
			continue
		}
		if f.Visibility != "" && l.Visibility != f.Visibility {
			continue
		}
		if f.ChallengeID != "" && l.ChallengeID != f.ChallengeID {
			continue
		}
		out = append(out, l)
	}
	return out, nil
}

// Create makes a new lobby with the caller as its staking owner.
func (s *LobbyService) Create(userID string, in CreateLobbyInput) (*domain.Lobby, error) {
	name := strings.TrimSpace(in.Name)
	if in.ChallengeID == "" || name == "" {
		return nil, fmt.Errorf("%w: challengeId and name are required", domain.ErrBadRequest)
	}
	if in.StakePence < 0 {
		return nil, fmt.Errorf("%w: stakePence must be >= 0", domain.ErrBadRequest)
	}
	if in.MaxMembers < 2 {
		return nil, fmt.Errorf("%w: maxMembers must be at least 2", domain.ErrBadRequest)
	}
	if _, err := s.store.Challenges().Get(in.ChallengeID); err != nil {
		return nil, fmt.Errorf("%w: unknown challengeId", domain.ErrBadRequest)
	}
	owner, err := s.store.Users().Get(userID)
	if err != nil {
		return nil, err
	}
	if owner.WalletPence < in.StakePence {
		return nil, fmt.Errorf("%w: insufficient wallet balance to stake", domain.ErrBadRequest)
	}

	visibility := in.Visibility
	if visibility == "" {
		visibility = domain.VisibilityPublic
	}
	if visibility != domain.VisibilityPublic && visibility != domain.VisibilityPrivate {
		return nil, fmt.Errorf("%w: visibility must be public or private", domain.ErrBadRequest)
	}
	joinCode := ""
	if visibility == domain.VisibilityPrivate {
		joinCode = generateJoinCode()
	}

	now := s.now()
	lobby := &domain.Lobby{
		ID:          s.idgen.New(),
		ChallengeID: in.ChallengeID,
		Name:        name,
		Visibility:  visibility,
		JoinCode:    joinCode,
		StakePence:  in.StakePence,
		Currency:    "GBP",
		MaxMembers:  in.MaxMembers,
		Status:      domain.LobbyOpen,
		Members: []domain.Membership{{
			UserID:      userID,
			Role:        domain.RoleOwner,
			JoinedAt:    now,
			StakeStatus: domain.StakePaid,
		}},
		CreatedBy: userID,
		CreatedAt: now,
		StartsAt:  in.StartsAt,
		EndsAt:    in.EndsAt,
	}
	if err := s.store.Lobbies().Create(lobby); err != nil {
		return nil, err
	}
	if err := s.debitStake(owner, lobby); err != nil {
		return nil, err
	}
	return lobby, nil
}

// Join adds the caller to a lobby, debiting their stake. Enforces the §7 join
// preconditions (open, not full, sufficient balance, not already a member, and
// a matching join code for private lobbies).
func (s *LobbyService) Join(userID, lobbyID, joinCode string) (*domain.Lobby, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	if lobby.Status != domain.LobbyOpen {
		return nil, fmt.Errorf("%w: lobby is not open to join", domain.ErrConflict)
	}
	if lobby.Member(userID) != nil {
		return nil, fmt.Errorf("%w: already a member of this lobby", domain.ErrConflict)
	}
	if lobby.IsFull() {
		return nil, fmt.Errorf("%w: lobby is full", domain.ErrConflict)
	}
	if lobby.Visibility == domain.VisibilityPrivate && lobby.JoinCode != "" &&
		!strings.EqualFold(strings.TrimSpace(joinCode), lobby.JoinCode) {
		return nil, fmt.Errorf("%w: invalid join code", domain.ErrForbidden)
	}
	user, err := s.store.Users().Get(userID)
	if err != nil {
		return nil, err
	}
	if user.WalletPence < lobby.StakePence {
		return nil, fmt.Errorf("%w: insufficient wallet balance to stake", domain.ErrBadRequest)
	}

	lobby.Members = append(lobby.Members, domain.Membership{
		UserID:      userID,
		Role:        domain.RoleMember,
		JoinedAt:    s.now(),
		StakeStatus: domain.StakePaid,
	})
	if err := s.store.Lobbies().Update(lobby); err != nil {
		return nil, err
	}
	if err := s.debitStake(user, lobby); err != nil {
		return nil, err
	}
	return lobby, nil
}

// JoinRandom finds the first open public lobby matching the optional filters
// that the caller can afford and is not already in, then joins it.
func (s *LobbyService) JoinRandom(userID, challengeID string, maxStakePence int) (*domain.Lobby, error) {
	candidates, err := s.store.Lobbies().ListOpenPublic()
	if err != nil {
		return nil, err
	}
	user, err := s.store.Users().Get(userID)
	if err != nil {
		return nil, err
	}
	for _, l := range candidates {
		if challengeID != "" && l.ChallengeID != challengeID {
			continue
		}
		if maxStakePence > 0 && l.StakePence > maxStakePence {
			continue
		}
		if l.IsFull() || l.Member(userID) != nil {
			continue
		}
		if user.WalletPence < l.StakePence {
			continue
		}
		return s.Join(userID, l.ID, "")
	}
	return nil, fmt.Errorf("%w: no open public lobby matches", domain.ErrNotFound)
}

// Leave removes the caller from an open lobby and refunds their paid stake. If
// the owner leaves, ownership passes to the earliest remaining member; if no
// members remain, the lobby is cancelled.
func (s *LobbyService) Leave(userID, lobbyID string) (*domain.Lobby, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	m := lobby.Member(userID)
	if m == nil {
		return nil, fmt.Errorf("%w: not a member of this lobby", domain.ErrForbidden)
	}
	if lobby.Status != domain.LobbyOpen {
		return nil, fmt.Errorf("%w: cannot leave after the lobby is locked", domain.ErrConflict)
	}
	wasOwner := m.Role == domain.RoleOwner
	paid := m.StakeStatus == domain.StakePaid

	// Refund a paid stake.
	if paid {
		if _, uerr := s.store.Users().AdjustBalance(userID, lobby.StakePence); uerr != nil {
			return nil, uerr
		}
		if terr := s.recordTx(userID, lobby.ID, domain.TxRefund, lobby.StakePence); terr != nil {
			return nil, terr
		}
	}

	// Remove the membership (preserving order).
	remaining := lobby.Members[:0:0]
	for _, mm := range lobby.Members {
		if mm.UserID != userID {
			remaining = append(remaining, mm)
		}
	}
	lobby.Members = remaining

	switch {
	case len(lobby.Members) == 0:
		lobby.Status = domain.LobbyCancelled
	case wasOwner:
		// Promote the earliest-joined remaining member.
		lobby.Members[0].Role = domain.RoleOwner
		lobby.CreatedBy = lobby.Members[0].UserID
	}

	if err := s.store.Lobbies().Update(lobby); err != nil {
		return nil, err
	}

	// A cancelled lobby will never produce a winner, so any spectator money
	// riding on it must go straight back.
	if lobby.Status == domain.LobbyCancelled && s.bets != nil {
		if err := s.bets.VoidLobby(lobby.ID); err != nil {
			return nil, err
		}
	}
	return lobby, nil
}

// Lock closes the lobby to new members. Owner or admin only.
func (s *LobbyService) Lock(userID, lobbyID string) (*domain.Lobby, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	if err := s.requireOwnerOrAdmin(userID, lobby); err != nil {
		return nil, err
	}
	if lobby.Status != domain.LobbyOpen {
		return nil, fmt.Errorf("%w: only an open lobby can be locked", domain.ErrConflict)
	}
	lobby.Status = domain.LobbyLocked
	if err := s.store.Lobbies().Update(lobby); err != nil {
		return nil, err
	}
	return lobby, nil
}

// SubmitResult records the caller's own result. Members only; lobby must be
// locked or active. Evidence is optional (nil when the client submits only a
// value) and is stored on the membership result when present.
func (s *LobbyService) SubmitResult(userID, lobbyID string, value float64, evidence *domain.Evidence) (*domain.Lobby, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	m := lobby.Member(userID)
	if m == nil {
		return nil, fmt.Errorf("%w: only members can submit a result", domain.ErrForbidden)
	}
	// An open lobby accepts results too: posting one is what starts the heat,
	// so requiring the owner to lock first meant a player could complete a full
	// set on camera and only then be told it did not count.
	if lobby.Status != domain.LobbyOpen &&
		lobby.Status != domain.LobbyLocked &&
		lobby.Status != domain.LobbyActive {
		return nil, fmt.Errorf("%w: lobby is not accepting results", domain.ErrConflict)
	}
	if m.StakeStatus != domain.StakePaid {
		return nil, fmt.Errorf("%w: stake in before posting a result", domain.ErrConflict)
	}
	unit := ""
	if ch, cerr := s.store.Challenges().Get(lobby.ChallengeID); cerr == nil {
		unit = ch.Unit
	}
	m.Result = &domain.Result{
		Value:       value,
		Unit:        unit,
		SubmittedAt: s.now(),
		Verified:    false,
		Evidence:    evidence,
	}
	lobby.Status = domain.LobbyActive
	if err := s.store.Lobbies().Update(lobby); err != nil {
		return nil, err
	}
	return lobby, nil
}

// Settle picks the winner via the challenge's higherWins rule, pays the pot to
// the winner as a payout transaction, and marks the lobby settled. Owner or
// admin only.
func (s *LobbyService) Settle(userID, lobbyID string) (*domain.Lobby, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	if err := s.requireOwnerOrAdmin(userID, lobby); err != nil {
		return nil, err
	}
	switch lobby.Status {
	case domain.LobbyLocked, domain.LobbyActive, domain.LobbySettling:
		// settleable
	default:
		return nil, fmt.Errorf("%w: lobby cannot be settled from status %q", domain.ErrConflict, lobby.Status)
	}
	// A lobby that already has a winner has already paid its pot. Statuses are
	// mutable (a crash or an operator can leave a paid lobby in "settling"), so
	// the winner field — written in the same step as the payout — is the durable
	// record of "money already moved". Without this, re-settling pays the pot
	// and every winning bet a second time out of thin air.
	if lobby.WinnerUserID != "" {
		return nil, fmt.Errorf("%w: lobby is already settled", domain.ErrConflict)
	}

	higherWins := true
	if ch, cerr := s.store.Challenges().Get(lobby.ChallengeID); cerr == nil {
		higherWins = ch.HigherWins
	}

	winner := pickWinner(lobby, higherWins)
	if winner == nil {
		return nil, fmt.Errorf("%w: no results submitted; cannot settle", domain.ErrBadRequest)
	}

	// Claim the settlement BEFORE moving any money: the winner stamp is what
	// makes a concurrent or retried Settle bail out above, so it must be durable
	// first. A failure after this point leaves the pot uncredited but nothing
	// double-paid, which the ledger can reconcile; the reverse mints money.
	pot := lobby.PotPence()
	lobby.WinnerUserID = winner.UserID
	lobby.Status = domain.LobbySettled
	if err := s.store.Lobbies().Update(lobby); err != nil {
		return nil, err
	}

	if pot > 0 {
		if _, uerr := s.store.Users().AdjustBalance(winner.UserID, pot); uerr != nil {
			return nil, uerr
		}
		if terr := s.recordTx(winner.UserID, lobby.ID, domain.TxPayout, pot); terr != nil {
			return nil, terr
		}
	}

	// Spectator bets resolve against the same winner, in the same call, so the
	// pool can never be left open on a settled lobby.
	if s.bets != nil {
		if err := s.bets.SettleLobby(lobby.ID, winner.UserID); err != nil {
			return nil, err
		}
	}
	return lobby, nil
}

// pickWinner returns the best-scoring membership with a submitted result, or
// nil if none exist. Ties are resolved in favor of the earliest submission
// (slice order), since a strict comparison never replaces an equal leader.
func pickWinner(lobby *domain.Lobby, higherWins bool) *domain.Membership {
	var winner *domain.Membership
	for i := range lobby.Members {
		m := &lobby.Members[i]
		if m.Result == nil {
			continue
		}
		if winner == nil {
			winner = m
			continue
		}
		if higherWins {
			if m.Result.Value > winner.Result.Value {
				winner = m
			}
		} else {
			if m.Result.Value < winner.Result.Value {
				winner = m
			}
		}
	}
	return winner
}

// requireOwnerOrAdmin enforces the owner/admin permission for lock & settle.
func (s *LobbyService) requireOwnerOrAdmin(userID string, lobby *domain.Lobby) error {
	if u, err := s.store.Users().Get(userID); err == nil && u.IsAdmin() {
		return nil
	}
	if m := lobby.Member(userID); m != nil && m.Role == domain.RoleOwner {
		return nil
	}
	return fmt.Errorf("%w: only the lobby owner or an admin may perform this action", domain.ErrForbidden)
}

// debitStake deducts one stake from user and writes a stake ledger entry. The
// funds check is atomic with the debit inside AdjustBalance.
func (s *LobbyService) debitStake(user *domain.User, lobby *domain.Lobby) error {
	if _, err := s.store.Users().AdjustBalance(user.ID, -lobby.StakePence); err != nil {
		return err
	}
	return s.recordTx(user.ID, lobby.ID, domain.TxStake, -lobby.StakePence)
}

// recordTx appends a settled ledger entry.
func (s *LobbyService) recordTx(userID, lobbyID, typ string, amountPence int) error {
	tx := &domain.Transaction{
		ID:          s.idgen.New(),
		UserID:      userID,
		LobbyID:     lobbyID,
		Type:        typ,
		AmountPence: amountPence,
		Status:      domain.TxSettled,
		CreatedAt:   s.now(),
	}
	return s.store.Transactions().Create(tx)
}

func (s *LobbyService) now() string { return s.clock.Now().UTC().Format(time.RFC3339) }

// generateJoinCode returns a short, human-friendly code for private lobbies.
func generateJoinCode() string {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // no ambiguous chars
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		panic("service: crypto/rand failed: " + err.Error())
	}
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b)
}
