package httpapi

import (
	"net/http"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/domain"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
)

// publicUser is the API-safe projection of a domain.User. It deliberately omits
// the password hash/salt so credentials are never serialized to a response.
// Every handler that returns a user must project it through viewUser.
type publicUser struct {
	ID          string   `json:"id"`
	Email       string   `json:"email"`
	DisplayName string   `json:"displayName"`
	AvatarURL   string   `json:"avatarUrl,omitempty"`
	Roles       []string `json:"roles"`
	WalletPence int      `json:"walletPence"`
	CreatedAt   string   `json:"createdAt"`
}

func viewUser(u *domain.User) *publicUser {
	if u == nil {
		return nil
	}
	return &publicUser{
		ID:          u.ID,
		Email:       u.Email,
		DisplayName: u.DisplayName,
		AvatarURL:   u.AvatarURL,
		Roles:       u.Roles,
		WalletPence: u.WalletPence,
		CreatedAt:   u.CreatedAt,
	}
}

// nameCard is the anonymous-safe projection of a user: just enough to label a
// competitor on a public board (id, display name, avatar). It deliberately
// omits email, wallet balance, roles and createdAt — those are private and are
// only served to an authenticated caller via viewUser.
type nameCard struct {
	ID          string `json:"id"`
	DisplayName string `json:"displayName"`
	AvatarURL   string `json:"avatarUrl,omitempty"`
}

func viewUserNameCard(u *domain.User) *nameCard {
	if u == nil {
		return nil
	}
	return &nameCard{ID: u.ID, DisplayName: u.DisplayName, AvatarURL: u.AvatarURL}
}

// lobbyView embeds a Lobby and adds the derived potPence field so lobby
// responses carry the pot inline (ARCHITECTURE.md §6).
type lobbyView struct {
	*domain.Lobby
	PotPence int `json:"potPence"`
}

func viewLobby(l *domain.Lobby) lobbyView { return lobbyView{Lobby: l, PotPence: l.PotPence()} }

func viewLobbies(ls []*domain.Lobby) []lobbyView {
	out := make([]lobbyView, 0, len(ls))
	for _, l := range ls {
		out = append(out, viewLobby(l))
	}
	return out
}

// ---- Health ----

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
		"time":   time.Now().UTC().Format(time.RFC3339),
	})
}

// ---- Auth ----

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email       string `json:"email"`
		DisplayName string `json:"displayName"`
		Password    string `json:"password"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	user, token, err := s.auth.Register(in.Email, in.DisplayName, in.Password)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"user": viewUser(user), "token": token})
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	user, token, err := s.auth.Login(in.Email, in.Password)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": viewUser(user), "token": token})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"user": viewUser(CurrentUser(r.Context()))})
}

// ---- Users ----

// getUser serves a user profile. The route is intentionally unauthenticated so
// public boards (the lobby room, the odds book) can label their competitors for
// signed-out spectators — but anonymous callers only ever receive the
// name/avatar card. Email, wallet balance and roles still require a session.
func (s *Server) getUser(w http.ResponseWriter, r *http.Request) {
	user, err := s.users.Get(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	if CurrentUser(r.Context()) == nil {
		writeJSON(w, http.StatusOK, map[string]any{"user": viewUserNameCard(user)})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": viewUser(user)})
}

// ---- Wallet ----

func (s *Server) walletDeposit(w http.ResponseWriter, r *http.Request) {
	var in struct {
		AmountPence int `json:"amountPence"`
		Card        struct {
			Brand    string `json:"brand"`
			Last4    string `json:"last4"`
			ExpMonth int    `json:"expMonth"`
			ExpYear  int    `json:"expYear"`
		} `json:"card"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	user, tx, err := s.wallet.Deposit(CurrentUser(r.Context()).ID, in.AmountPence, service.CardInput{
		Brand:    in.Card.Brand,
		Last4:    in.Card.Last4,
		ExpMonth: in.Card.ExpMonth,
		ExpYear:  in.Card.ExpYear,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": viewUser(user), "transaction": tx})
}

func (s *Server) walletWithdraw(w http.ResponseWriter, r *http.Request) {
	var in struct {
		AmountPence int `json:"amountPence"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	user, tx, err := s.wallet.Withdraw(CurrentUser(r.Context()).ID, in.AmountPence)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": viewUser(user), "transaction": tx})
}

func (s *Server) getWallet(w http.ResponseWriter, r *http.Request) {
	balance, txns, err := s.wallet.Summary(CurrentUser(r.Context()).ID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"balancePence": balance, "transactions": txns})
}

func (s *Server) getUserTransactions(w http.ResponseWriter, r *http.Request) {
	txns, err := s.users.Transactions(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"transactions": txns})
}

// ---- Challenges ----

func (s *Server) listChallenges(w http.ResponseWriter, r *http.Request) {
	challenges, err := s.challenges.List()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"challenges": challenges})
}

func (s *Server) createChallenge(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Type         string `json:"type"`
		Title        string `json:"title"`
		Description  string `json:"description"`
		Unit         string `json:"unit"`
		HigherWins   bool   `json:"higherWins"`
		TrackingMode string `json:"trackingMode"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	ch, err := s.challenges.Create(CurrentUser(r.Context()).ID, service.CreateChallengeInput{
		Type:         in.Type,
		Title:        in.Title,
		Description:  in.Description,
		Unit:         in.Unit,
		HigherWins:   in.HigherWins,
		TrackingMode: in.TrackingMode,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"challenge": ch})
}

func (s *Server) getChallenge(w http.ResponseWriter, r *http.Request) {
	ch, err := s.challenges.Get(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"challenge": ch})
}

// ---- Lobbies ----

func (s *Server) listLobbies(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	lobbies, err := s.lobbies.List(service.LobbyFilter{
		Status:      q.Get("status"),
		Visibility:  q.Get("visibility"),
		ChallengeID: q.Get("challengeId"),
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobbies": viewLobbies(lobbies)})
}

func (s *Server) createLobby(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ChallengeID string `json:"challengeId"`
		Name        string `json:"name"`
		Visibility  string `json:"visibility"`
		StakePence  int    `json:"stakePence"`
		MaxMembers  int    `json:"maxMembers"`
		StartsAt    string `json:"startsAt"`
		EndsAt      string `json:"endsAt"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	lobby, err := s.lobbies.Create(CurrentUser(r.Context()).ID, service.CreateLobbyInput{
		ChallengeID: in.ChallengeID,
		Name:        in.Name,
		Visibility:  in.Visibility,
		StakePence:  in.StakePence,
		MaxMembers:  in.MaxMembers,
		StartsAt:    in.StartsAt,
		EndsAt:      in.EndsAt,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) joinRandomLobby(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ChallengeID   string `json:"challengeId"`
		MaxStakePence int    `json:"maxStakePence"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	lobby, err := s.lobbies.JoinRandom(CurrentUser(r.Context()).ID, in.ChallengeID, in.MaxStakePence)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) getLobby(w http.ResponseWriter, r *http.Request) {
	lobby, err := s.lobbies.Get(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) joinLobby(w http.ResponseWriter, r *http.Request) {
	var in struct {
		JoinCode string `json:"joinCode"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	lobby, err := s.lobbies.Join(CurrentUser(r.Context()).ID, r.PathValue("id"), in.JoinCode)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) leaveLobby(w http.ResponseWriter, r *http.Request) {
	lobby, err := s.lobbies.Leave(CurrentUser(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) lockLobby(w http.ResponseWriter, r *http.Request) {
	lobby, err := s.lobbies.Lock(CurrentUser(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) submitResult(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Value    *float64         `json:"value"`
		Evidence *domain.Evidence `json:"evidence"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	if in.Value == nil {
		writeError(w, wrapBadRequest("value is required"))
		return
	}
	lobby, err := s.lobbies.SubmitResult(CurrentUser(r.Context()).ID, r.PathValue("id"), *in.Value, in.Evidence)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

func (s *Server) settleLobby(w http.ResponseWriter, r *http.Request) {
	lobby, err := s.lobbies.Settle(CurrentUser(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"lobby": viewLobby(lobby)})
}

// ---- Bets ----

func (s *Server) listLobbyBets(w http.ResponseWriter, r *http.Request) {
	lobbyID := r.PathValue("id")
	bets, err := s.bets.ListByLobby(lobbyID)
	if err != nil {
		writeError(w, err)
		return
	}
	pool, err := s.bets.Pool(lobbyID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"bets": bets, "pool": pool})
}

func (s *Server) placeBet(w http.ResponseWriter, r *http.Request) {
	var in struct {
		OnUserID    string `json:"onUserId"`
		AmountPence int    `json:"amountPence"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	lobbyID := r.PathValue("id")
	bet, err := s.bets.Place(CurrentUser(r.Context()).ID, lobbyID, service.PlaceBetInput{
		OnUserID:    in.OnUserID,
		AmountPence: in.AmountPence,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	pool, err := s.bets.Pool(lobbyID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"bet": bet, "pool": pool})
}

func (s *Server) getBet(w http.ResponseWriter, r *http.Request) {
	bet, err := s.bets.Get(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"bet": bet})
}

func (s *Server) cancelBet(w http.ResponseWriter, r *http.Request) {
	bet, err := s.bets.Cancel(CurrentUser(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	pool, err := s.bets.Pool(bet.LobbyID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"bet": bet, "pool": pool})
}

func (s *Server) getUserBets(w http.ResponseWriter, r *http.Request) {
	bets, summary, err := s.bets.ListByUser(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"bets": bets, "summary": summary})
}

// ---- Verifications ----

func (s *Server) listVerifications(w http.ResponseWriter, r *http.Request) {
	vs, err := s.verifications.ListByLobby(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"verifications": vs})
}

func (s *Server) createVerification(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kind     string          `json:"kind"`
		Evidence domain.Evidence `json:"evidence"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	v, err := s.verifications.Open(CurrentUser(r.Context()).ID, r.PathValue("id"), in.Kind, in.Evidence)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"verification": v})
}

func (s *Server) voteVerification(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if err := decodeJSON(r, &in); err != nil {
		writeError(w, err)
		return
	}
	v, err := s.verifications.Vote(CurrentUser(r.Context()).ID, r.PathValue("id"), in.Decision, in.Note)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"verification": v})
}
