package domain

// Bet is a spectator wager: a user who is NOT competing in a lobby backs one of
// the competitors. Bets on a lobby form a single pari-mutuel pool — there is no
// house and no rake, so winners simply split the whole pool pro-rata to stake.
//
// Odds are therefore never fixed at placement time; they float with the pool
// until the lobby locks. OddsBps below is the *settled* decimal odds snapshot,
// written only when the bet resolves. Live odds are derived from the current
// pool (see PoolOdds) and never stored.
type Bet struct {
	ID           string `json:"id"`
	LobbyID      string `json:"lobbyId"`
	BettorUserID string `json:"bettorUserId"`
	OnUserID     string `json:"onUserId"` // the competitor being backed
	AmountPence  int    `json:"amountPence"`
	Status       string `json:"status"` // open|won|lost|void|paid
	// OddsBps is decimal odds in basis points (10000 = 1.00x = stake returned).
	// Zero while the bet is open, since pari-mutuel odds are not known until the
	// pool closes.
	OddsBps     int    `json:"oddsBps"`
	PayoutPence int    `json:"payoutPence"` // gross return credited on settle
	CreatedAt   string `json:"createdAt"`
	SettledAt   string `json:"settledAt"`
}

// OddsScale is the basis-point scale for decimal odds: 10000 bps == 1.00x.
const OddsScale = 10000

// IsOpen reports whether the bet is still live (not yet resolved).
func (b *Bet) IsOpen() bool { return b.Status == BetOpen }

// NetPence is the profit or loss on a resolved bet: what came back minus what
// went in. A void (refunded) bet nets zero.
func (b *Bet) NetPence() int { return b.PayoutPence - b.AmountPence }

// BetPool is the derived pari-mutuel view of every open bet on one lobby: the
// total staked and the live implied odds for each backed competitor. It is
// computed on read and never persisted.
type BetPool struct {
	LobbyID    string       `json:"lobbyId"`
	TotalPence int          `json:"totalPence"`
	BetCount   int          `json:"betCount"`
	Runners    []PoolRunner `json:"runners"`
	Locked     bool         `json:"locked"` // true once the lobby stops accepting bets
}

// PoolRunner is one competitor's slice of the pool.
type PoolRunner struct {
	UserID      string `json:"userId"`
	StakedPence int    `json:"stakedPence"` // total backed onto this competitor
	BetCount    int    `json:"betCount"`
	// OddsBps is the live decimal return per unit staked if this competitor
	// wins: pool / backed, in basis points. It is OddsScale (1.00x) when the
	// whole pool is on this runner, and 0 when nothing is backing them (a bet
	// placed now would take the entire pool, so odds are unbounded — the
	// frontend renders 0 as "—").
	OddsBps int `json:"oddsBps"`
	// ImpliedPctBps is the pool-implied win probability in basis points
	// (10000 = 100%): backed / pool.
	ImpliedPctBps int `json:"impliedPctBps"`
}

// BetSummary is a bettor's aggregate P&L across their whole betting history.
type BetSummary struct {
	BetCount      int `json:"betCount"`
	OpenCount     int `json:"openCount"`
	WonCount      int `json:"wonCount"`
	LostCount     int `json:"lostCount"`
	StakedPence   int `json:"stakedPence"`   // total ever staked, including open bets
	AtRiskPence   int `json:"atRiskPence"`   // staked on still-open bets
	ReturnedPence int `json:"returnedPence"` // gross credited back from resolved bets
	NetPence      int `json:"netPence"`      // returned minus staked on resolved bets
}
