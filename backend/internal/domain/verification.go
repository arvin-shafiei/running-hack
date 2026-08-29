package domain

// Verification is a request to prove a claim (typically a result) before a
// payout is released. It resolves once RequiredApprovals is reached.
type Verification struct {
	ID                string   `json:"id"`
	LobbyID           string   `json:"lobbyId"`
	UserID            string   `json:"userId"` // claimant
	Kind              string   `json:"kind"`   // "result" | "identity" | "dispute"
	Evidence          Evidence `json:"evidence"`
	Status            string   `json:"status"` // "pending" | "approved" | "rejected"
	RequiredApprovals int      `json:"requiredApprovals"`
	Votes             []Vote   `json:"votes"`
	CreatedAt         string   `json:"createdAt"`
	ResolvedAt        string   `json:"resolvedAt"`
}

// Evidence carries the proof attached to a verification request.
type Evidence struct {
	Type    string         `json:"type"`    // "browser_model" | "video" | "photo" | "note"
	Payload map[string]any `json:"payload"` // e.g. {"reps":42,"modelConfidence":0.91}
}

// Vote is a single reviewer's decision on a verification.
type Vote struct {
	ReviewerID string `json:"reviewerId"`
	Decision   string `json:"decision"` // "approve" | "reject"
	Note       string `json:"note"`
	At         string `json:"at"`
}

// Approvals counts approve votes.
func (v *Verification) Approvals() int { return v.countDecision(DecisionApprove) }

// Rejections counts reject votes.
func (v *Verification) Rejections() int { return v.countDecision(DecisionReject) }

func (v *Verification) countDecision(decision string) int {
	n := 0
	for _, vote := range v.Votes {
		if vote.Decision == decision {
			n++
		}
	}
	return n
}

// HasVoted reports whether reviewerID has already cast a vote.
func (v *Verification) HasVoted(reviewerID string) bool {
	for _, vote := range v.Votes {
		if vote.ReviewerID == reviewerID {
			return true
		}
	}
	return false
}
