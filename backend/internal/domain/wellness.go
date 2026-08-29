package domain

// Wellness closes the "feedback loop" on top of the verified activity Stakes
// already captures: a user picks a goal, logs the interventions they make
// (started zone-2 runs, cut caffeine, new supplement…), and streams daily
// wellness metrics. The service then answers the one question a dashboard never
// does — "is this actually working?" — with a signed effect and an honest
// confidence label. This is a directional signal, never medical advice.
//
// One WellnessProfile exists per user; the profile's ID is the user's ID.
type WellnessProfile struct {
	ID            string         `json:"id"` // == UserID (one profile per user)
	UserID        string         `json:"userId"`
	Goal          string         `json:"goal"` // WellnessGoal*
	Interventions []Intervention `json:"interventions"`
	Metrics       []MetricPoint  `json:"metrics"` // daily, chronological (oldest first)
	CreatedAt     string         `json:"createdAt"`
	UpdatedAt     string         `json:"updatedAt"`
}

// Intervention is a dated change the user made to their routine — the "action"
// half of the loop that the effect is measured against.
type Intervention struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	StartedAt string `json:"startedAt"` // RFC3339 date-time (UTC)
}

// MetricPoint is one day's wellness reading, pulled together from several
// sources (a wearable export, Stakes' own verified activity, or manual entry).
type MetricPoint struct {
	Date            string  `json:"date"`      // YYYY-MM-DD
	RestingHR       int     `json:"restingHr"` // bpm
	HRV             int     `json:"hrv"`       // ms (RMSSD)
	SleepHours      float64 `json:"sleepHours"`
	ActivityMinutes int     `json:"activityMinutes"`
	Source          string  `json:"source"` // MetricSource*
}
