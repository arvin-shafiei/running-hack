package httpapi

import (
	"net/http"

	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// Server wires services to HTTP routes.
type Server struct {
	cfg           platform.Config
	auth          *service.AuthService
	users         *service.UserService
	challenges    *service.ChallengeService
	lobbies       *service.LobbyService
	verifications *service.VerificationService
	wallet        *service.WalletService
}

// NewServer builds the HTTP server adapter.
func NewServer(
	cfg platform.Config,
	auth *service.AuthService,
	users *service.UserService,
	challenges *service.ChallengeService,
	lobbies *service.LobbyService,
	verifications *service.VerificationService,
	wallet *service.WalletService,
) *Server {
	return &Server{
		cfg:           cfg,
		auth:          auth,
		users:         users,
		challenges:    challenges,
		lobbies:       lobbies,
		verifications: verifications,
		wallet:        wallet,
	}
}

// Handler builds the fully-wrapped http.Handler (middleware chain + routes).
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	// Health (unauthenticated).
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /api/v1/health", s.health)

	// Auth.
	mux.HandleFunc("POST /api/v1/auth/register", s.register)
	mux.HandleFunc("POST /api/v1/auth/login", s.login)
	mux.HandleFunc("GET /api/v1/auth/me", requireAuth(s.me))

	// Users.
	mux.HandleFunc("GET /api/v1/users/{id}", requireAuth(s.getUser))
	mux.HandleFunc("GET /api/v1/users/{id}/transactions", requireAuth(s.getUserTransactions))

	// Wallet.
	mux.HandleFunc("POST /api/v1/wallet/deposit", requireAuth(s.walletDeposit))
	mux.HandleFunc("POST /api/v1/wallet/withdraw", requireAuth(s.walletWithdraw))
	mux.HandleFunc("GET /api/v1/wallet", requireAuth(s.getWallet))

	// Challenges.
	mux.HandleFunc("GET /api/v1/challenges", s.listChallenges)
	mux.HandleFunc("POST /api/v1/challenges", requireAuth(s.createChallenge))
	mux.HandleFunc("GET /api/v1/challenges/{id}", s.getChallenge)

	// Lobbies.
	mux.HandleFunc("GET /api/v1/lobbies", s.listLobbies)
	mux.HandleFunc("POST /api/v1/lobbies", requireAuth(s.createLobby))
	mux.HandleFunc("POST /api/v1/lobbies/join/random", requireAuth(s.joinRandomLobby))
	mux.HandleFunc("GET /api/v1/lobbies/{id}", s.getLobby)
	mux.HandleFunc("POST /api/v1/lobbies/{id}/join", requireAuth(s.joinLobby))
	mux.HandleFunc("POST /api/v1/lobbies/{id}/leave", requireAuth(s.leaveLobby))
	mux.HandleFunc("POST /api/v1/lobbies/{id}/lock", requireAuth(s.lockLobby))
	mux.HandleFunc("POST /api/v1/lobbies/{id}/result", requireAuth(s.submitResult))
	mux.HandleFunc("POST /api/v1/lobbies/{id}/settle", requireAuth(s.settleLobby))

	// Verifications.
	mux.HandleFunc("GET /api/v1/lobbies/{id}/verifications", requireAuth(s.listVerifications))
	mux.HandleFunc("POST /api/v1/lobbies/{id}/verifications", requireAuth(s.createVerification))
	mux.HandleFunc("POST /api/v1/verifications/{id}/vote", requireAuth(s.voteVerification))

	// Middleware chain: RequestID -> Logger -> CORS -> Recover -> Auth.
	return chain(mux,
		requestIDMiddleware,
		loggerMiddleware,
		corsMiddleware(s.cfg.CORSOrigin),
		recoverMiddleware,
		authMiddleware(s.auth),
	)
}
