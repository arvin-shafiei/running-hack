package service

import (
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/store"
)

// WellnessService closes the wellness feedback loop: it stores a user's goal,
// the interventions they log, and their daily metrics, then computes an honest
// "is this actually working?" verdict. The verdict is a directional signal with
// a visible confidence level — never a clinical result.
type WellnessService struct {
	store store.Store
	clock platform.Clock
	idgen platform.IDGen
}

func NewWellnessService(s store.Store, c platform.Clock, id platform.IDGen) *WellnessService {
	return &WellnessService{store: s, clock: c, idgen: id}
}

// Get returns the caller's wellness profile, or ErrNotFound if they have none.
func (s *WellnessService) Get(userID string) (*domain.WellnessProfile, error) {
	return s.store.Wellness().Get(userID)
}

// SetGoal creates or updates the caller's profile with a wellness goal.
func (s *WellnessService) SetGoal(userID, goal string) (*domain.WellnessProfile, error) {
	goal = normalizeGoal(goal)
	p, err := s.store.Wellness().Get(userID)
	if errors.Is(err, domain.ErrNotFound) {
		now := s.now()
		p = &domain.WellnessProfile{
			ID:            userID,
			UserID:        userID,
			Goal:          goal,
			Interventions: []domain.Intervention{},
			Metrics:       []domain.MetricPoint{},
			CreatedAt:     now,
			UpdatedAt:     now,
		}
		if err := s.store.Wellness().Create(p); err != nil {
			return nil, err
		}
		return p, nil
	}
	if err != nil {
		return nil, err
	}
	p.Goal = goal
	p.UpdatedAt = s.now()
	if err := s.store.Wellness().Update(p); err != nil {
		return nil, err
	}
	return p, nil
}

// LogIntervention records a change the user made ("started zone-2 runs"),
// dated now — this is the "action" the effect is measured against.
func (s *WellnessService) LogIntervention(userID, label string) (*domain.WellnessProfile, error) {
	label = strings.TrimSpace(label)
	if label == "" {
		return nil, fmt.Errorf("%w: intervention label is required", domain.ErrBadRequest)
	}
	p, err := s.store.Wellness().Get(userID)
	if err != nil {
		return nil, err
	}
	p.Interventions = append(p.Interventions, domain.Intervention{
		ID:        s.idgen.New(),
		Label:     label,
		StartedAt: s.now(),
	})
	p.UpdatedAt = s.now()
	if err := s.store.Wellness().Update(p); err != nil {
		return nil, err
	}
	return p, nil
}

// GenerateDemo (re)creates a realistic 28-day profile for the caller so the
// loop can be demonstrated instantly, regardless of which account is signed in.
// The data is synthetic and deterministic: a flat baseline, an intervention,
// then a measurable improvement — exactly the shape the insight engine reads.
func (s *WellnessService) GenerateDemo(userID string) (*domain.WellnessProfile, error) {
	now := s.now()
	today := s.clock.Now().UTC()
	const days = 28
	const interventionDay = 14 // days ago the change was made

	metrics := make([]domain.MetricPoint, 0, days)
	for i := days - 1; i >= 0; i-- {
		day := today.AddDate(0, 0, -i)
		afterOffset := (days - 1 - i) - (days - 1 - interventionDay) // >0 once past the intervention
		metrics = append(metrics, synthPoint(day, afterOffset))
	}

	interventionAt := today.AddDate(0, 0, -interventionDay).Format(time.RFC3339)
	p := &domain.WellnessProfile{
		ID:     userID,
		UserID: userID,
		Goal:   domain.GoalCardioFitness,
		Interventions: []domain.Intervention{{
			ID:        s.idgen.New(),
			Label:     "Started daily Zone-2 easy runs",
			StartedAt: interventionAt,
		}},
		Metrics:   metrics,
		CreatedAt: now,
		UpdatedAt: now,
	}

	// Upsert: overwrite any existing profile so the demo is repeatable.
	if _, err := s.store.Wellness().Get(userID); errors.Is(err, domain.ErrNotFound) {
		if err := s.store.Wellness().Create(p); err != nil {
			return nil, err
		}
		return p, nil
	} else if err != nil {
		return nil, err
	}
	p.CreatedAt = now
	if err := s.store.Wellness().Update(p); err != nil {
		return nil, err
	}
	return p, nil
}

// synthPoint builds one deterministic day of metrics. Before the intervention
// (afterOffset <= 0) the values sit on a flat, slightly noisy baseline; after
// it, resting HR drifts down and HRV/sleep drift up as fitness improves. The
// "noise" is a fixed sine of the day so the series is stable across runs.
func synthPoint(day time.Time, afterOffset int) domain.MetricPoint {
	wobble := math.Sin(float64(day.YearDay()) * 1.3) // deterministic ~[-1,1]
	ramp := 0.0
	if afterOffset > 0 {
		// Saturating improvement: most of the effect lands within ~10 days.
		ramp = 1 - math.Exp(-float64(afterOffset)/6.0)
	}
	restingHR := 62.0 - 6.0*ramp + wobble           // ~62 -> ~56 bpm
	hrv := 52.0 + 12.0*ramp + wobble*2              // ~52 -> ~64 ms
	sleep := 6.9 + 0.6*ramp + wobble*0.15           // ~6.9 -> ~7.5 h
	activity := 18.0 + 34.0*ramp + wobble*3         // ~18 -> ~52 min

	source := domain.MetricSourceWearable
	if afterOffset > 0 && afterOffset%3 == 0 {
		source = domain.MetricSourceStakes // some days are verified Stakes activity
	}
	return domain.MetricPoint{
		Date:            day.Format("2006-01-02"),
		RestingHR:       int(math.Round(restingHR)),
		HRV:             int(math.Round(hrv)),
		SleepHours:      math.Round(sleep*10) / 10,
		ActivityMinutes: int(math.Round(activity)),
		Source:          source,
	}
}

/* ------------------------------------------------------------------ insight -- */

// Insight is the computed answer to "is this actually working?" for the user's
// primary metric, split around their most recent intervention.
type Insight struct {
	Goal           string         `json:"goal"`
	Metric         string         `json:"metric"`    // human label, e.g. "Resting heart rate"
	MetricKey      string         `json:"metricKey"` // "restingHr" | "hrv" | "sleepHours"
	Unit           string         `json:"unit"`
	HigherIsBetter bool           `json:"higherIsBetter"`
	Intervention   string         `json:"intervention"`   // latest intervention label ("" if none)
	InterventionAt string         `json:"interventionAt"` // RFC3339 ("" if none)
	BeforeMean     float64        `json:"beforeMean"`
	AfterMean      float64        `json:"afterMean"`
	BeforeDays     int            `json:"beforeDays"`
	AfterDays      int            `json:"afterDays"`
	DeltaPct       float64        `json:"deltaPct"` // signed % change, after vs before
	Direction      string         `json:"direction"`
	Confidence     string         `json:"confidence"`
	Verdict        string         `json:"verdict"`  // one-line headline
	NextStep       string         `json:"nextStep"` // one recommended action
	Spoken         string         `json:"spoken"`   // full script for text-to-speech
	Series         []InsightPoint `json:"series"`   // primary metric over time (for a sparkline)
	Disclaimer     string         `json:"disclaimer"`
}

// InsightPoint is one point of the primary metric, tagged with which side of
// the intervention it falls on.
type InsightPoint struct {
	Date  string  `json:"date"`
	Value float64 `json:"value"`
	Phase string  `json:"phase"` // "before" | "after"
}

const wellnessDisclaimer = "Directional signal from your own data — not a medical diagnosis or advice."

// Insight computes the verdict for the caller's profile.
func (s *WellnessService) Insight(userID string) (*Insight, error) {
	p, err := s.store.Wellness().Get(userID)
	if err != nil {
		return nil, err
	}
	return computeInsight(p), nil
}

type metricSpec struct {
	key            string
	label          string
	unit           string
	higherIsBetter bool
	value          func(domain.MetricPoint) float64
}

func specForGoal(goal string) metricSpec {
	switch goal {
	case domain.GoalRecovery:
		return metricSpec{"hrv", "Heart-rate variability", "ms", true, func(m domain.MetricPoint) float64 { return float64(m.HRV) }}
	case domain.GoalSleep:
		return metricSpec{"sleepHours", "Sleep", "h", true, func(m domain.MetricPoint) float64 { return m.SleepHours }}
	case domain.GoalCardioFitness:
		fallthrough
	default:
		return metricSpec{"restingHr", "Resting heart rate", "bpm", false, func(m domain.MetricPoint) float64 { return float64(m.RestingHR) }}
	}
}

func computeInsight(p *domain.WellnessProfile) *Insight {
	spec := specForGoal(p.Goal)
	in := &Insight{
		Goal:           p.Goal,
		Metric:         spec.label,
		MetricKey:      spec.key,
		Unit:           spec.unit,
		HigherIsBetter: spec.higherIsBetter,
		Direction:      domain.TrendFlat,
		Confidence:     domain.ConfidenceNone,
		Disclaimer:     wellnessDisclaimer,
		Series:         []InsightPoint{},
	}

	// Chronological copy so callers can't rely on stored order.
	metrics := append([]domain.MetricPoint(nil), p.Metrics...)
	sort.Slice(metrics, func(i, j int) bool { return metrics[i].Date < metrics[j].Date })

	// The split point is the most recent intervention.
	var splitDate, interventionLabel string
	if n := len(p.Interventions); n > 0 {
		latest := p.Interventions[n-1]
		for _, iv := range p.Interventions {
			if iv.StartedAt > latest.StartedAt {
				latest = iv
			}
		}
		interventionLabel = latest.Label
		in.Intervention = latest.Label
		in.InterventionAt = latest.StartedAt
		if len(latest.StartedAt) >= 10 {
			splitDate = latest.StartedAt[:10] // YYYY-MM-DD
		}
	}

	var before, after []float64
	for _, m := range metrics {
		v := spec.value(m)
		phase := "before"
		if splitDate != "" && m.Date >= splitDate {
			phase = "after"
			after = append(after, v)
		} else if splitDate == "" {
			phase = "before"
			before = append(before, v)
		} else {
			before = append(before, v)
		}
		in.Series = append(in.Series, InsightPoint{Date: m.Date, Value: v, Phase: phase})
	}

	in.BeforeDays = len(before)
	in.AfterDays = len(after)

	// No intervention yet, or not enough data on either side → be honest.
	if splitDate == "" {
		in.Verdict = "Log what you changed to close the loop."
		in.NextStep = "Add an intervention (e.g. a new routine or supplement) so we can measure its effect against your baseline."
		in.Spoken = joinSpoken(in.Verdict, in.NextStep, in.Disclaimer)
		return in
	}
	if len(before) < 3 || len(after) < 3 {
		in.Verdict = fmt.Sprintf("Not enough data yet to judge \u201c%s\u201d.", interventionLabel)
		in.NextStep = "Keep logging daily readings — a few more days each side of the change and we can call it."
		in.Spoken = joinSpoken(in.Verdict, in.NextStep, in.Disclaimer)
		return in
	}

	beforeMean := mean(before)
	afterMean := mean(after)
	in.BeforeMean = round1(beforeMean)
	in.AfterMean = round1(afterMean)

	if beforeMean != 0 {
		in.DeltaPct = round1((afterMean - beforeMean) / math.Abs(beforeMean) * 100)
	}

	// Effect size (Cohen's d) against pooled spread, and the direction relative
	// to the goal (does the change move the metric the way the user wants?).
	d := cohensD(before, after)
	improved := (afterMean > beforeMean) == spec.higherIsBetter
	switch {
	case math.Abs(in.DeltaPct) < 1.5 || d < 0.2:
		in.Direction = domain.TrendFlat
	case improved:
		in.Direction = domain.TrendImproving
	default:
		in.Direction = domain.TrendWorsening
	}
	in.Confidence = confidenceLabel(d, len(before), len(after), in.Direction)

	in.Verdict, in.NextStep = verdictAndNextStep(in, interventionLabel)
	in.Spoken = joinSpoken(in.Verdict, in.NextStep, in.Disclaimer)
	return in
}

func verdictAndNextStep(in *Insight, intervention string) (string, string) {
	metric := strings.ToLower(in.Metric)
	move := "down"
	if in.AfterMean > in.BeforeMean {
		move = "up"
	}
	change := fmt.Sprintf("%s is %s %.1f%% (%.0f\u2192%.0f %s)",
		in.Metric, move, math.Abs(in.DeltaPct), in.BeforeMean, in.AfterMean, in.Unit)

	switch in.Direction {
	case domain.TrendImproving:
		verdict := fmt.Sprintf("\u201c%s\u201d looks like it's working — %s, %s confidence.", intervention, change, in.Confidence)
		next := "Keep going for another two weeks, then log your next change to keep the streak measurable."
		if in.Confidence == domain.ConfidenceLow {
			next = "Early but promising — hold this routine steady and keep logging so the signal firms up."
		}
		return verdict, next
	case domain.TrendWorsening:
		verdict := fmt.Sprintf("\u201c%s\u201d isn't helping your %s — %s, %s confidence.", intervention, metric, change, in.Confidence)
		next := "Consider reverting or adjusting this change, and re-measure for a week before your next move."
		return verdict, next
	default:
		verdict := fmt.Sprintf("No clear effect from \u201c%s\u201d yet — %s is essentially flat.", intervention, in.Metric)
		next := "Give it more time or try a bigger change — small tweaks rarely move the needle measurably."
		return verdict, next
	}
}

/* ------------------------------------------------------------------ math -- */

func mean(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	var sum float64
	for _, x := range xs {
		sum += x
	}
	return sum / float64(len(xs))
}

func variance(xs []float64, m float64) float64 {
	if len(xs) < 2 {
		return 0
	}
	var ss float64
	for _, x := range xs {
		d := x - m
		ss += d * d
	}
	return ss / float64(len(xs)-1)
}

// cohensD is the standardized mean difference between the two windows, using a
// pooled standard deviation. It is unitless so it compares effect sizes fairly
// across metrics. Returns 0 when spread can't be estimated.
func cohensD(before, after []float64) float64 {
	mb, ma := mean(before), mean(after)
	vb, va := variance(before, mb), variance(after, ma)
	nb, na := len(before), len(after)
	if nb+na-2 <= 0 {
		return 0
	}
	pooled := math.Sqrt((float64(nb-1)*vb + float64(na-1)*va) / float64(nb+na-2))
	if pooled == 0 {
		return 0
	}
	return math.Abs(ma-mb) / pooled
}

// confidenceLabel turns an effect size + sample sizes into an honest, coarse
// confidence bucket. Small samples cap the ceiling, and a flat direction is
// never sold as more than "low".
func confidenceLabel(d float64, nBefore, nAfter int, direction string) string {
	if direction == domain.TrendFlat {
		return domain.ConfidenceLow
	}
	n := nBefore
	if nAfter < n {
		n = nAfter
	}
	switch {
	case d >= 0.8 && n >= 7:
		return domain.ConfidenceHigh
	case d >= 0.5 && n >= 5:
		return domain.ConfidenceModerate
	default:
		return domain.ConfidenceLow
	}
}

func round1(x float64) float64 { return math.Round(x*10) / 10 }

func joinSpoken(parts ...string) string {
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if strings.TrimSpace(p) != "" {
			out = append(out, strings.TrimSpace(p))
		}
	}
	return strings.Join(out, " ")
}

func normalizeGoal(goal string) string {
	switch strings.TrimSpace(strings.ToLower(goal)) {
	case domain.GoalRecovery:
		return domain.GoalRecovery
	case domain.GoalSleep:
		return domain.GoalSleep
	case domain.GoalCardioFitness, "":
		return domain.GoalCardioFitness
	default:
		return domain.GoalCardioFitness
	}
}

func (s *WellnessService) now() string { return s.clock.Now().UTC().Format(time.RFC3339) }
