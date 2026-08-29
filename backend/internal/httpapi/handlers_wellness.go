package httpapi

import (
	"errors"
	"net/http"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
)

// getWellness returns the caller's wellness profile, or {"profile":null} when
// they have none yet — so the frontend can render its "generate demo" empty
// state without treating a missing profile as an error.
func (s *Server) getWellness(w http.ResponseWriter, r *http.Request) {
	uid := CurrentUser(r.Context()).ID
	p, err := s.wellness.Get(uid)
	if errors.Is(err, domain.ErrNotFound) {
		writeJSON(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

// getWellnessInsight computes the "is this actually working?" verdict for the
// caller. Returns {"insight":null} when there is no profile yet.
func (s *Server) getWellnessInsight(w http.ResponseWriter, r *http.Request) {
	uid := CurrentUser(r.Context()).ID
	in, err := s.wellness.Insight(uid)
	if errors.Is(err, domain.ErrNotFound) {
		writeJSON(w, http.StatusOK, map[string]any{"insight": nil})
		return
	}
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"insight": in})
}

// setWellnessGoal creates or updates the caller's profile with a goal.
func (s *Server) setWellnessGoal(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Goal string `json:"goal"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	p, err := s.wellness.SetGoal(CurrentUser(r.Context()).ID, in.Goal)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

// addWellnessIntervention logs a dated change the user made to their routine.
func (s *Server) addWellnessIntervention(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Label string `json:"label"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	p, err := s.wellness.LogIntervention(CurrentUser(r.Context()).ID, in.Label)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"profile": p})
}

// generateWellnessDemo (re)seeds the caller with a realistic synthetic history
// so the loop can be demonstrated on any account instantly.
func (s *Server) generateWellnessDemo(w http.ResponseWriter, r *http.Request) {
	p, err := s.wellness.GenerateDemo(CurrentUser(r.Context()).ID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"profile": p})
}
