package httpapi

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
)

type ctxKey int

const (
	ctxUser ctxKey = iota
	ctxRequestID
)

// authenticator resolves an opaque token to a user (implemented by AuthService).
type authenticator interface {
	Authenticate(token string) (*domain.User, error)
}

// middleware is a standard net/http decorator.
type middleware func(http.Handler) http.Handler

// chain wraps h with the given middlewares so that the first listed is the
// outermost. chain(h, A, B, C) == A(B(C(h))).
func chain(h http.Handler, mws ...middleware) http.Handler {
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}

// CurrentUser returns the authenticated user on the context, or nil.
func CurrentUser(ctx context.Context) *domain.User {
	u, _ := ctx.Value(ctxUser).(*domain.User)
	return u
}

// RequestID returns the request id on the context, or "".
func RequestID(ctx context.Context) string {
	id, _ := ctx.Value(ctxRequestID).(string)
	return id
}

// requestIDMiddleware assigns/propagates an X-Request-Id per request.
func requestIDMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimSpace(r.Header.Get("X-Request-Id"))
		if id == "" {
			id = platform.NewUUID()
		}
		w.Header().Set("X-Request-Id", id)
		ctx := context.WithValue(r.Context(), ctxRequestID, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// loggerMiddleware logs method, path, status, and duration.
func loggerMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		log.Printf("%s %s %d %s reqid=%s", r.Method, r.URL.Path, sw.status,
			time.Since(start).Round(time.Millisecond), RequestID(r.Context()))
	})
}

// corsMiddleware applies the CORS policy and answers preflight requests. When
// origin is "" or "*" it is wide open: it reflects the caller's Origin (so it
// also works for credentialed requests), falling back to "*". Safe for this app
// because auth is a Bearer token, not cookies. (Hackathon posture — see
// docs/DEPLOYMENT.md.)
func corsMiddleware(origin string) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			allow := origin
			if origin == "" || origin == "*" {
				if reqOrigin := r.Header.Get("Origin"); reqOrigin != "" {
					allow = reqOrigin
				} else {
					allow = "*"
				}
			}
			w.Header().Set("Access-Control-Allow-Origin", allow)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			// Reflect the requested headers, falling back to the common set.
			reqHeaders := r.Header.Get("Access-Control-Request-Headers")
			if reqHeaders == "" {
				reqHeaders = "Authorization, Content-Type, X-User-Id"
			}
			w.Header().Set("Access-Control-Allow-Headers", reqHeaders)
			w.Header().Set("Access-Control-Max-Age", "86400")
			w.Header().Add("Vary", "Origin")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// recoverMiddleware converts panics into a 500 response.
func recoverMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("httpapi: recovered panic: %v reqid=%s", rec, RequestID(r.Context()))
				writeError(w, errors.New("panic recovered")) // maps to 500 internal
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// authMiddleware softly resolves the caller from the Authorization bearer token
// (or X-User-Id) and attaches the user to the context. It never rejects;
// per-route protection is applied by requireAuth.
func authMiddleware(a authenticator) middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token := bearerToken(r)
			if token == "" {
				token = strings.TrimSpace(r.Header.Get("X-User-Id"))
			}
			if token != "" {
				if u, err := a.Authenticate(token); err == nil && u != nil {
					r = r.WithContext(context.WithValue(r.Context(), ctxUser, u))
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// requireAuth wraps a handler so it returns 401 unless a user is present.
func requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if CurrentUser(r.Context()) == nil {
			writeError(w, domain.ErrUnauthorized)
			return
		}
		next(w, r)
	}
}

func bearerToken(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if len(h) >= 7 && strings.EqualFold(h[:7], "bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// statusWriter captures the response status for logging.
type statusWriter struct {
	http.ResponseWriter
	status int
	wrote  bool
}

func (w *statusWriter) WriteHeader(code int) {
	if !w.wrote {
		w.status = code
		w.wrote = true
		w.ResponseWriter.WriteHeader(code)
	}
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if !w.wrote {
		w.status = http.StatusOK
		w.wrote = true
	}
	return w.ResponseWriter.Write(b)
}
