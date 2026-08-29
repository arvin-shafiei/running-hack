package domain

import "errors"

// Sentinel errors used across the domain and surfaced by the HTTP layer as the
// error envelope described in ARCHITECTURE.md §6. Services wrap these with
// %w so callers can match them via errors.Is while still adding detail.
var (
	// ErrNotFound is returned when a requested entity does not exist.
	ErrNotFound = errors.New("not found")
	// ErrConflict is returned when an operation collides with existing state
	// (duplicate id/email, joining a full lobby, voting twice, etc.).
	ErrConflict = errors.New("conflict")
	// ErrForbidden is returned when the caller is authenticated but not allowed
	// to perform the action (permission model, §7).
	ErrForbidden = errors.New("forbidden")
	// ErrBadRequest is returned for malformed input or rule violations that are
	// the caller's fault (missing fields, insufficient wallet balance, etc.).
	ErrBadRequest = errors.New("bad request")
	// ErrUnauthorized is returned when no valid credentials are present.
	ErrUnauthorized = errors.New("unauthorized")
)
