package service_test

import (
	"testing"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

func newWellnessSvc(t *testing.T) (*service.WellnessService, *jsonstore.Store) {
	t.Helper()
	st, err := jsonstore.New(t.TempDir(), false)
	if err != nil {
		t.Fatalf("new store: %v", err)
	}
	clock := platform.FixedClock{T: time.Date(2026, 8, 29, 12, 0, 0, 0, time.UTC)}
	return service.NewWellnessService(st, clock, &seqIDGen{}), st
}

// The generated demo is deliberately an "it's working" story: resting HR should
// fall after the intervention, so the verdict is "improving" with real
// confidence — the flagship path a judge sees.
func TestGeneratedDemoReadsAsImproving(t *testing.T) {
	svc, _ := newWellnessSvc(t)
	if _, err := svc.GenerateDemo("u1"); err != nil {
		t.Fatalf("generate demo: %v", err)
	}
	in, err := svc.Insight("u1")
	if err != nil {
		t.Fatalf("insight: %v", err)
	}
	if in.MetricKey != "restingHr" {
		t.Fatalf("primary metric = %q, want restingHr", in.MetricKey)
	}
	if in.Direction != domain.TrendImproving {
		t.Fatalf("direction = %q, want improving (verdict=%q)", in.Direction, in.Verdict)
	}
	if in.AfterMean >= in.BeforeMean {
		t.Fatalf("resting HR should fall: before=%.1f after=%.1f", in.BeforeMean, in.AfterMean)
	}
	if in.Confidence == domain.ConfidenceNone {
		t.Fatalf("expected a real confidence, got none")
	}
	if in.BeforeDays < 3 || in.AfterDays < 3 {
		t.Fatalf("expected enough data on both sides: before=%d after=%d", in.BeforeDays, in.AfterDays)
	}
	if in.Spoken == "" || in.NextStep == "" {
		t.Fatalf("expected a spoken script and a next step")
	}
	if in.Disclaimer == "" {
		t.Fatalf("insight must always carry the not-medical-advice disclaimer")
	}
}

// With a goal but no logged intervention, the loop must NOT invent a verdict —
// it should visibly report that it can't answer yet.
func TestInsightWithoutInterventionIsHonest(t *testing.T) {
	svc, _ := newWellnessSvc(t)
	if _, err := svc.SetGoal("u2", domain.GoalCardioFitness); err != nil {
		t.Fatalf("set goal: %v", err)
	}
	in, err := svc.Insight("u2")
	if err != nil {
		t.Fatalf("insight: %v", err)
	}
	if in.Confidence != domain.ConfidenceNone {
		t.Fatalf("confidence = %q, want none with no intervention", in.Confidence)
	}
	if in.Intervention != "" {
		t.Fatalf("expected no intervention, got %q", in.Intervention)
	}
}

// A worsening metric after an intervention must be surfaced as such, not spun
// as positive — the loop has to be able to say "this isn't helping".
func TestInsightDetectsWorsening(t *testing.T) {
	svc, st := newWellnessSvc(t)
	if _, err := svc.SetGoal("u3", domain.GoalRecovery); err != nil { // HRV, higher is better
		t.Fatalf("set goal: %v", err)
	}
	if _, err := svc.LogIntervention("u3", "New late-night pre-workout"); err != nil {
		t.Fatalf("log intervention: %v", err)
	}

	p, err := svc.Get("u3")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	// Baseline HRV ~60 before the (today-dated) intervention, then a clear drop.
	p.Metrics = []domain.MetricPoint{
		{Date: "2026-08-20", HRV: 61}, {Date: "2026-08-21", HRV: 60}, {Date: "2026-08-22", HRV: 62},
		{Date: "2026-08-23", HRV: 59}, {Date: "2026-08-24", HRV: 61}, {Date: "2026-08-25", HRV: 60},
		{Date: "2026-08-29", HRV: 50}, {Date: "2026-08-30", HRV: 49}, {Date: "2026-08-31", HRV: 51},
		{Date: "2026-09-01", HRV: 48}, {Date: "2026-09-02", HRV: 50},
	}
	if err := st.Wellness().Update(p); err != nil {
		t.Fatalf("update profile: %v", err)
	}

	in, err := svc.Insight("u3")
	if err != nil {
		t.Fatalf("insight: %v", err)
	}
	if in.Direction != domain.TrendWorsening {
		t.Fatalf("direction = %q, want worsening (before=%.1f after=%.1f)", in.Direction, in.BeforeMean, in.AfterMean)
	}
}
