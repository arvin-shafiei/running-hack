// Command server is the composition root for the Stakes backend. It is the one
// place where concrete adapters are chosen and wired into the ports the domain
// and services depend on (ARCHITECTURE.md §1).
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/arvin-shafiei/running-hack/backend/internal/httpapi"
	"github.com/arvin-shafiei/running-hack/backend/internal/platform"
	"github.com/arvin-shafiei/running-hack/backend/internal/service"
	"github.com/arvin-shafiei/running-hack/backend/internal/store/jsonstore"
)

func main() {
	if err := run(); err != nil {
		log.Fatalf("server: %v", err)
	}
}

func run() error {
	cfg := platform.LoadConfig()

	// Adapters.
	st, err := jsonstore.NewWithSeedDir(cfg.DataDir, cfg.SeedDir, cfg.Seed)
	if err != nil {
		return err
	}
	clock := platform.RealClock{}
	idgen := platform.UUIDGen{}
	authProvider := service.MockAuthProvider{}

	// Services (depend only on ports).
	authSvc := service.NewAuthService(st, clock, idgen, authProvider)
	userSvc := service.NewUserService(st)
	challengeSvc := service.NewChallengeService(st, clock, idgen)
	lobbySvc := service.NewLobbyService(st, clock, idgen)
	verifySvc := service.NewVerificationService(st, clock, idgen)
	walletSvc := service.NewWalletService(st, clock, idgen)
	betSvc := service.NewBetService(st, clock, idgen)
	wellnessSvc := service.NewWellnessService(st, clock, idgen)

	// Lobby settlement must also resolve the spectator betting pool; the two
	// services reference each other, so they are linked after construction.
	lobbySvc.AttachBets(betSvc)

	// HTTP adapter.
	api := httpapi.NewServer(cfg, authSvc, userSvc, challengeSvc, lobbySvc, verifySvc, walletSvc, betSvc, wellnessSvc)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Graceful shutdown on SIGINT/SIGTERM.
	errCh := make(chan error, 1)
	go func() {
		log.Printf("server: listening on :%s (dataDir=%s seed=%t cors=%s)", cfg.Port, cfg.DataDir, cfg.Seed, cfg.CORSOrigin)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-errCh:
		return err
	case sig := <-stop:
		log.Printf("server: received %s, shutting down", sig)
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(ctx)
	}
}
