package domain

// Transaction is an append-only wallet ledger entry. AmountPence is positive
// for a credit and negative for a debit.
type Transaction struct {
	ID          string `json:"id"`
	UserID      string `json:"userId"`
	LobbyID     string `json:"lobbyId"` // optional
	Type        string `json:"type"`    // "stake" | "payout" | "refund"
	AmountPence int    `json:"amountPence"`
	Status      string `json:"status"` // "settled"
	CreatedAt   string `json:"createdAt"`
}
