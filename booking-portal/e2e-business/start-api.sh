#!/usr/bin/env bash
set -euo pipefail

# Playwright ejecuta este script desde booking-portal/.
cd "$(dirname "$0")/../.."

: "${DATABASE_URL:?DATABASE_URL es obligatoria para las pruebas del panel}"

DB_NAME="${DATABASE_URL##*/}"
DB_NAME="${DB_NAME%%\?*}"
if [[ "$DB_NAME" != *e2e* && "$DB_NAME" != *test* ]]; then
  echo "Rechazando base '$DB_NAME': el nombre debe contener 'e2e' o 'test'." >&2
  exit 1
fi

export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-postgres}"

PSQL=(psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -v ON_ERROR_STOP=1)

# Si quedó una API de una corrida anterior, se detiene antes de recrear la base.
if command -v fuser >/dev/null 2>&1; then
  fuser -k "${PORT:-3000}/tcp" 2>/dev/null || true
  sleep 1
fi

echo "[business-e2e] Recreando base $DB_NAME…"
"${PSQL[@]}" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB_NAME' AND pid <> pg_backend_pid();" >/dev/null
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS \"$DB_NAME\" WITH (FORCE);"
"${PSQL[@]}" -d postgres -c "CREATE DATABASE \"$DB_NAME\";"

echo "[business-e2e] Aplicando migraciones…"
DATABASE_URL="$DATABASE_URL" node --import tsx src/migrate.ts

echo "[business-e2e] Cargando datos de prueba…"
"${PSQL[@]}" -d "$DB_NAME" -f booking-portal/e2e-business/seed.sql

echo "[business-e2e] Iniciando API en ${HOST:-127.0.0.1}:${PORT:-3000}…"
exec node --import tsx src/server.ts
