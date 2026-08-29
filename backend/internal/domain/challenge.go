package domain

// Challenge is a reusable definition of a competitive activity. Lobbies
// reference a challenge; they do not embed it.
type Challenge struct {
	ID           string `json:"id"`
	Type         string `json:"type"` // "pushup" | "run" | "plank" | "custom"
	Title        string `json:"title"`
	Description  string `json:"description"`
	Unit         string `json:"unit"`         // "reps" | "miles" | "seconds"
	HigherWins   bool   `json:"higherWins"`   // true: more is better; false: less is better
	TrackingMode string `json:"trackingMode"` // "browser_model" | "manual" | "honor"
	CreatedBy    string `json:"createdBy"`
	CreatedAt    string `json:"createdAt"`
}
