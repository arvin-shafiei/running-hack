#!/bin/sh
# Stakes — start the backend and frontend together for local development.
#
# The backend runs in the background; the frontend runs in the foreground.
# Hitting Ctrl-C (or the script exiting) tears both down via the trap below.
#
# First run only: copy the env templates so both apps have their config.
#   cp backend/.env.example  backend/.env
#   cp frontend/.env.example frontend/.env.local
set -eu

# Resolve repo root from this script's location so it works from anywhere.
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT_DIR"

echo "==> Stakes local dev"
echo "    backend  -> http://localhost:8080  (health: /health)"
echo "    frontend -> http://localhost:3000"
echo
echo "    Reminder: copy env files first if you haven't:"
echo "      cp backend/.env.example  backend/.env"
echo "      cp frontend/.env.example frontend/.env.local"
echo

BACKEND_PID=""

cleanup() {
	echo
	echo "==> Shutting down..."
	if [ -n "$BACKEND_PID" ]; then
		# Kill the backend and any child it spawned (best effort).
		kill "$BACKEND_PID" 2>/dev/null || true
	fi
}
trap cleanup INT TERM EXIT

echo "==> Starting backend (backend/ make run)..."
( cd backend && make run ) &
BACKEND_PID=$!

echo "==> Starting frontend (frontend/ npm run dev)..."
( cd frontend && npm run dev )
