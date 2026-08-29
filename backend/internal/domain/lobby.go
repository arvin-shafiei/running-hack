package domain

// Lobby is an instance where members compete on a challenge and stake money.
// potPence is derived (see PotPence) and never stored on the struct.
type Lobby struct {
	ID           string       `json:"id"`
	ChallengeID  string       `json:"challengeId"`
	Name         string       `json:"name"`
	Visibility   string       `json:"visibility"` // "public" | "private"
	JoinCode     string       `json:"joinCode"`   // for private lobbies (empty for public)
	StakePence   int          `json:"stakePence"` // per-member stake
	Currency     string       `json:"currency"`   // "GBP"
	MaxMembers   int          `json:"maxMembers"`
	Status       string       `json:"status"` // open|locked|active|settling|settled|cancelled
	Members      []Membership `json:"members"`
	WinnerUserID string       `json:"winnerUserId"`
	CreatedBy    string       `json:"createdBy"`
	CreatedAt    string       `json:"createdAt"`
	StartsAt     string       `json:"startsAt"`
	EndsAt       string       `json:"endsAt"`
}

// Membership is a user's seat within a lobby (embedded in Lobby).
type Membership struct {
	UserID      string  `json:"userId"`
	Role        string  `json:"role"` // "owner" | "member"
	JoinedAt    string  `json:"joinedAt"`
	StakeStatus string  `json:"stakeStatus"` // "pending" | "paid" | "refunded" | "forfeit"
	Result      *Result `json:"result"`      // nil until submitted
}

// Result is a member's submitted performance for a lobby.
type Result struct {
	Value       float64   `json:"value"`
	Unit        string    `json:"unit"`
	SubmittedAt string    `json:"submittedAt"`
	Verified    bool      `json:"verified"`
	Evidence    *Evidence `json:"evidence,omitempty"` // optional proof captured client-side
}

// PotPence is the derived prize pool: the sum of all paid stakes.
func (l *Lobby) PotPence() int {
	total := 0
	for i := range l.Members {
		if l.Members[i].StakeStatus == StakePaid {
			total += l.StakePence
		}
	}
	return total
}

// IsFull reports whether the lobby has reached its member capacity.
func (l *Lobby) IsFull() bool { return len(l.Members) >= l.MaxMembers }

// Member returns a pointer to the membership for userID, or nil if the user is
// not a member. The pointer aliases the backing slice so callers may mutate it
// in place before persisting via the store.
func (l *Lobby) Member(userID string) *Membership {
	for i := range l.Members {
		if l.Members[i].UserID == userID {
			return &l.Members[i]
		}
	}
	return nil
}

// Owner returns the owning membership, or nil if none is set.
func (l *Lobby) Owner() *Membership {
	for i := range l.Members {
		if l.Members[i].Role == RoleOwner {
			return &l.Members[i]
		}
	}
	return nil
}
