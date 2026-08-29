package service

import (
	"fmt"
	"sort"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// BetService owns the spectator betting layer: non-competitors wager on who
// wins a lobby. Every lobby has ONE pari-mutuel pool — all bets go in, and when
// the lobby settles the winners split the entire pool pro-rata to their stake.
//
// There is no house and no rake, so the pool is a closed system: the pence paid
// out on settle always equals the pence taken in. That invariant is what forces
// the largest-remainder allocation in Settle — naive per-bet division would leak
// pence into (or out of) existence.
type BetService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
}

func NewBetService(s store.Store, c platform.Clock, id platform.IDGen) *BetService {
	return &BetService{store: s, clock: c, idgen: id}
}

// PlaceBetInput carries the fields accepted by Place.
type PlaceBetInput struct {
	OnUserID    string
	AmountPence int
}

// Place stakes a spectator wager on a competitor, debiting the bettor's wallet
// and writing a "bet" ledger entry.
func (s *BetService) Place(userID, lobbyID string, in PlaceBetInput) (*domain.Bet, error) {
	if in.AmountPence <= 0 {
		return nil, fmt.Errorf("%w: amountPence must be greater than zero", domain.ErrBadRequest)
	}
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return nil, err
	}
	// Betting closes exactly when the lobby closes to new members, so the pool
	// can never move once the competitors are known and racing.
	if lobby.Status != domain.LobbyOpen {
		return nil, fmt.Errorf("%w: betting is closed on this lobby", domain.ErrConflict)
	}
	if lobby.Member(userID) != nil {
		return nil, fmt.Errorf("%w: competitors cannot bet on their own lobby", domain.ErrForbidden)
	}
	if in.OnUserID == "" {
		return nil, fmt.Errorf("%w: onUserId is required", domain.ErrBadRequest)
	}
	if lobby.Member(in.OnUserID) == nil {
		return nil, fmt.Errorf("%w: onUserId is not a competitor in this lobby", domain.ErrBadRequest)
	}
	if _, err := s.store.Users().Get(userID); err != nil {
		return nil, err
	}

	// Validation is complete, so the wallet debit is safe to commit first: a
	// failure after this point leaves money debited but no bet, which is
	// recoverable from the ledger, whereas the reverse would mint free stake.
	//
	// The funds check is INSIDE AdjustBalance and therefore atomic with the
	// debit. Checking the balance separately first would let two concurrent
	// requests both observe the same pre-debit balance and both succeed.
	if _, err := s.store.Users().AdjustBalance(userID, -in.AmountPence); err != nil {
		return nil, err
	}
	if err := s.recordTx(userID, lobbyID, domain.TxBet, -in.AmountPence); err != nil {
		return nil, err
	}

	bet := &domain.Bet{
		ID:           s.idgen.New(),
		LobbyID:      lobbyID,
		BettorUserID: userID,
		OnUserID:     in.OnUserID,
		AmountPence:  in.AmountPence,
		Status:       domain.BetOpen,
		CreatedAt:    s.now(),
	}
	if err := s.store.Bets().Create(bet); err != nil {
		return nil, err
	}
	return bet, nil
}

// Get returns a bet by id.
func (s *BetService) Get(id string) (*domain.Bet, error) {
	return s.store.Bets().Get(id)
}

// ListByLobby returns every bet placed on a lobby.
func (s *BetService) ListByLobby(lobbyID string) ([]*domain.Bet, error) {
	if _, err := s.store.Lobbies().Get(lobbyID); err != nil {
		return nil, err
	}
	return s.store.Bets().ListByLobby(lobbyID)
}

// ListByUser returns a user's betting history alongside their aggregate P&L.
func (s *BetService) ListByUser(userID string) ([]*domain.Bet, domain.BetSummary, error) {
	if _, err := s.store.Users().Get(userID); err != nil {
		return nil, domain.BetSummary{}, err
	}
	bets, err := s.store.Bets().ListByUser(userID)
	if err != nil {
		return nil, domain.BetSummary{}, err
	}
	return bets, summarize(bets), nil
}

// Cancel voids the caller's own open bet and refunds the stake. Only allowed
// while the lobby is still open, i.e. while the pool can still move anyway.
func (s *BetService) Cancel(userID, betID string) (*domain.Bet, error) {
	bet, err := s.store.Bets().Get(betID)
	if err != nil {
		return nil, err
	}
	if bet.BettorUserID != userID {
		return nil, fmt.Errorf("%w: only the bettor may cancel this bet", domain.ErrForbidden)
	}
	if !bet.IsOpen() {
		return nil, fmt.Errorf("%w: bet is already resolved", domain.ErrConflict)
	}
	lobby, err := s.store.Lobbies().Get(bet.LobbyID)
	if err != nil {
		return nil, err
	}
	if lobby.Status != domain.LobbyOpen {
		return nil, fmt.Errorf("%w: cannot cancel a bet after the lobby locks", domain.ErrConflict)
	}
	if err := s.refund(bet); err != nil {
		return nil, err
	}
	return bet, nil
}

// Pool returns the live pari-mutuel view for a lobby: total staked plus the
// implied odds for every competitor, including those nobody has backed yet.
func (s *BetService) Pool(lobbyID string) (domain.BetPool, error) {
	lobby, err := s.store.Lobbies().Get(lobbyID)
	if err != nil {
		return domain.BetPool{}, err
	}
	bets, err := s.store.Bets().ListByLobby(lobbyID)
	if err != nil {
		return domain.BetPool{}, err
	}
	return buildPool(lobby, bets), nil
}

// SettleLobby resolves every open bet on a lobby once its winner is known. It is
// called from LobbyService.Settle so bets resolve in the same operation as the
// competitors' pot.
//
// Three edge cases are handled explicitly:
//   - empty pool: nothing to do.
//   - nobody backed the winner: every bet is voided and refunded in full, since
//     a pari-mutuel pool with no winning tickets has no one to pay.
//   - a single winning bettor (or a lone bettor overall): they take the whole
//     pool, which correctly returns their own stake when they are the only bet.
func (s *BetService) SettleLobby(lobbyID, winnerUserID string) error {
	bets, err := s.store.Bets().ListByLobby(lobbyID)
	if err != nil {
		return err
	}
	open := make([]*domain.Bet, 0, len(bets))
	pool := 0
	for _, b := range bets {
		if !b.IsOpen() {
			continue
		}
		open = append(open, b)
		pool += b.AmountPence
	}
	if len(open) == 0 || pool == 0 {
		return nil
	}

	winners := make([]*domain.Bet, 0, len(open))
	backed := 0
	for _, b := range open {
		if b.OnUserID == winnerUserID {
			winners = append(winners, b)
			backed += b.AmountPence
		}
	}

	// Nobody backed the winner — void the whole pool rather than keeping it.
	if backed == 0 {
		for _, b := range open {
			if err := s.refund(b); err != nil {
				return err
			}
		}
		return nil
	}

	// Losers resolve first: they release no money, so a failure part-way leaves
	// the pool intact and re-runnable rather than double-paying a winner.
	for _, b := range open {
		if b.OnUserID == winnerUserID {
			continue
		}
		b.Status = domain.BetLost
		b.OddsBps = 0
		b.PayoutPence = 0
		b.SettledAt = s.now()
		if err := s.store.Bets().Update(b); err != nil {
			return err
		}
	}

	// Pro-rata split of the pool by stake, with remainder pence allocated by the
	// largest-remainder method so the payouts sum to exactly the pool.
	stakes := make([]int, len(winners))
	for i, b := range winners {
		stakes[i] = b.AmountPence
	}
	payouts := allocateLargestRemainder(pool, stakes)
	oddsBps := int((int64(pool) * domain.OddsScale) / int64(backed))

	now := s.now()
	for i, b := range winners {
		b.Status = domain.BetPaid
		b.OddsBps = oddsBps
		b.PayoutPence = payouts[i]
		b.SettledAt = now
		// Mark the bet resolved BEFORE crediting. Only bets still in "open" reach
		// this loop, so the status write is the claim on the payout: if crediting
		// then fails, a retry skips this bet rather than paying it twice.
		if err := s.store.Bets().Update(b); err != nil {
			return err
		}
		if err := s.credit(b.BettorUserID, lobbyID, domain.TxBetPayout, payouts[i]); err != nil {
			return err
		}
	}
	return nil
}

// VoidLobby refunds every open bet on a lobby, used when a lobby is cancelled
// and no winner will ever exist.
func (s *BetService) VoidLobby(lobbyID string) error {
	bets, err := s.store.Bets().ListByLobby(lobbyID)
	if err != nil {
		return err
	}
	for _, b := range bets {
		if !b.IsOpen() {
			continue
		}
		if err := s.refund(b); err != nil {
			return err
		}
	}
	return nil
}

// buildPool derives the live odds board from a lobby's competitors and bets.
func buildPool(lobby *domain.Lobby, bets []*domain.Bet) domain.BetPool {
	staked := make(map[string]int, len(lobby.Members))
	counts := make(map[string]int, len(lobby.Members))
	total, n := 0, 0
	for _, b := range bets {
		if !b.IsOpen() {
			continue
		}
		staked[b.OnUserID] += b.AmountPence
		counts[b.OnUserID]++
		total += b.AmountPence
		n++
	}

	runners := make([]domain.PoolRunner, 0, len(lobby.Members))
	for i := range lobby.Members {
		uid := lobby.Members[i].UserID
		on := staked[uid]
		r := domain.PoolRunner{UserID: uid, StakedPence: on, BetCount: counts[uid]}
		// Odds and implied probability are undefined (left at 0) for an unbacked
		// runner and for an empty pool; the client renders those as "—".
		if on > 0 {
			r.OddsBps = int((int64(total) * domain.OddsScale) / int64(on))
			r.ImpliedPctBps = int((int64(on) * domain.OddsScale) / int64(total))
		}
		runners = append(runners, r)
	}

	return domain.BetPool{
		LobbyID:    lobby.ID,
		TotalPence: total,
		BetCount:   n,
		Runners:    runners,
		Locked:     lobby.Status != domain.LobbyOpen,
	}
}

// summarize folds a betting history into aggregate P&L.
func summarize(bets []*domain.Bet) domain.BetSummary {
	var sum domain.BetSummary
	for _, b := range bets {
		sum.BetCount++
		sum.StakedPence += b.AmountPence
		if b.IsOpen() {
			sum.OpenCount++
			sum.AtRiskPence += b.AmountPence
			continue
		}
		sum.ReturnedPence += b.PayoutPence
		sum.NetPence += b.NetPence()
		switch b.Status {
		case domain.BetWon, domain.BetPaid:
			sum.WonCount++
		case domain.BetLost:
			sum.LostCount++
		}
	}
	return sum
}

// allocateLargestRemainder splits total pence across weights so that every share
// is an integer, each share is at least its floor value, and the shares sum to
// EXACTLY total. Each claimant first takes floor(total*weight/sum), then the
// leftover pence go one each to the claimants with the largest discarded
// fractional parts (ties broken by larger weight, then by index) — so rounding
// neither creates nor destroys money.
func allocateLargestRemainder(total int, weights []int) []int {
	out := make([]int, len(weights))
	sum := 0
	for _, w := range weights {
		sum += w
	}
	if sum <= 0 || total <= 0 {
		return out
	}

	// order tracks each claimant's discarded remainder for the leftover pass.
	type share struct {
		idx       int
		remainder int64
		weight    int
	}
	order := make([]share, 0, len(weights))
	assigned := 0
	for i, w := range weights {
		num := int64(total) * int64(w)
		q := num / int64(sum)
		out[i] = int(q)
		assigned += int(q)
		order = append(order, share{idx: i, remainder: num % int64(sum), weight: w})
	}

	sort.Slice(order, func(a, b int) bool {
		if order[a].remainder != order[b].remainder {
			return order[a].remainder > order[b].remainder
		}
		if order[a].weight != order[b].weight {
			return order[a].weight > order[b].weight
		}
		return order[a].idx < order[b].idx
	})

	for i := 0; assigned < total; i++ {
		out[order[i%len(order)].idx]++
		assigned++
	}
	return out
}

// refund voids a bet and returns its stake to the bettor's wallet. Only an open
// bet can be refunded; voiding first makes the status write the claim on the
// refund, so a failure mid-way cannot be replayed into a second payout.
func (s *BetService) refund(bet *domain.Bet) error {
	if !bet.IsOpen() {
		return fmt.Errorf("%w: bet is already resolved", domain.ErrConflict)
	}
	amount := bet.AmountPence
	bet.Status = domain.BetVoid
	bet.OddsBps = domain.OddsScale // a void returns the stake: 1.00x
	bet.PayoutPence = amount
	bet.SettledAt = s.now()
	if err := s.store.Bets().Update(bet); err != nil {
		return err
	}
	return s.credit(bet.BettorUserID, bet.LobbyID, domain.TxRefund, amount)
}

// credit adds amountPence to a wallet and writes the matching ledger entry.
func (s *BetService) credit(userID, lobbyID, typ string, amountPence int) error {
	if amountPence <= 0 {
		return nil
	}
	if _, err := s.store.Users().AdjustBalance(userID, amountPence); err != nil {
		return err
	}
	return s.recordTx(userID, lobbyID, typ, amountPence)
}

// recordTx appends a settled ledger entry.
func (s *BetService) recordTx(userID, lobbyID, typ string, amountPence int) error {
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

func (s *BetService) now() string { return s.clock.Now().UTC().Format(time.RFC3339) }
