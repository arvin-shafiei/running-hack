// Package platform holds swappable infrastructure ports (Clock, IDGen) and the
// process Config. These are the only pieces that touch the outside world's
// notion of "now", randomness, and environment.
package platform

import (
	"os"
	"strconv"
	"strings"
)

// Config is the process configuration, loaded from environment variables.
type Config struct {
	Port       string // HTTP listen port
	DataDir    string // root directory for the JSON store (may be a mounted volume)
	SeedDir    string // directory holding seed/*.json, baked into the image; independent of DataDir
	CORSOrigin string // allowed browser origin ("*" = wide open)
	Seed       bool   // whether to seed empty collections on startup
}

// LoadConfig reads configuration from the environment, applying the defaults
// documented in ARCHITECTURE.md §4.
func LoadConfig() Config {
	return Config{
		Port:       getenv("PORT", "8080"),
		DataDir:    getenv("DATA_DIR", "./data"),
		SeedDir:    getenv("SEED_DIR", "./data/seed"),
		CORSOrigin: getenv("CORS_ORIGIN", "*"),
		Seed:       getenvBool("SEED", true),
	}
}

func getenv(key, def string) string {
	if v, ok := os.LookupEnv(key); ok && strings.TrimSpace(v) != "" {
		return v
	}
	return def
}

func getenvBool(key string, def bool) bool {
	v, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(v) == "" {
		return def
	}
	b, err := strconv.ParseBool(strings.TrimSpace(v))
	if err != nil {
		return def
	}
	return b
}
