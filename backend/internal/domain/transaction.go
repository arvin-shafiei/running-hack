package domain

// Transaction is an append-only wallet ledger entry. AmountPence is positive
// for a credit and negative for a debit.
type Transaction struct {
	ID          string        `json:"id"`
	UserID      string        `json:"userId"`
	LobbyID     string        `json:"lobbyId"`     // optional
	Type        string        `json:"type"`        // "stake" | "payout" | "refund" | "deposit" | "withdrawal"
	AmountPence int           `json:"amountPence"` // positive = credit, negative = debit
	Status      string        `json:"status"`      // "settled"
	CreatedAt   string        `json:"createdAt"`
	Card        *CardMetadata `json:"card,omitempty"` // optional; present on "deposit" transactions
}

// CardMetadata is the non-sensitive card information stored on a deposit
// transaction. The backend never receives or stores a full card number — only
// the brand, the last four digits, and the expiry (mock play-money payments).
type CardMetadata struct {
	Brand    string `json:"brand"`
	Last4    string `json:"last4"`
	ExpMonth int    `json:"expMonth"`
	ExpYear  int    `json:"expYear"`
}
