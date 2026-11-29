#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
API_PORT="${PORT:-4100}"
WEB_PORT="${WEB_PORT:-3101}"
API_PID=""
WEB_PID=""

cleanup() {
  if [[ -n "$WEB_PID" ]]; then
    kill "$WEB_PID" 2>/dev/null || true
    pkill -P "$WEB_PID" 2>/dev/null || true
  fi
  if [[ -n "$API_PID" ]]; then
    kill "$API_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

cd "$ROOT"
bash booking-portal/e2e-business/start-api.sh &
API_PID=$!

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/health" >/dev/null 2>&1; then
    break
  fi
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo "[business-e2e] La API terminó antes de estar lista." >&2
    exit 1
  fi
  sleep 1
done
if ! curl -fsS "http://127.0.0.1:${API_PORT}/health" >/dev/null 2>&1; then
  echo "[business-e2e] La API no respondió en 60s." >&2
  exit 1
fi

cd "$ROOT/booking-portal"
pnpm build
pnpm start --port "$WEB_PORT" &
WEB_PID=$!

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${WEB_PORT}" >/dev/null 2>&1; then
    break
  fi
  if ! kill -0 "$WEB_PID" 2>/dev/null; then
    echo "[business-e2e] Next.js terminó antes de estar listo." >&2
    exit 1
  fi
  sleep 1
done
if ! curl -fsS "http://127.0.0.1:${WEB_PORT}" >/dev/null 2>&1; then
  echo "[business-e2e] Next.js no respondió en 60s." >&2
  exit 1
fi

echo "[business-e2e] API en ${API_PORT} y panel en ${WEB_PORT} listos."
wait -n "$API_PID" "$WEB_PID"
