#!/usr/bin/env bash
# LMS setup script — native MariaDB/MySQL, no containers.
# Creates the database, runs the migration, then seeds demo data.
# Usage: ./scripts/setup.sh
#   Set MYSQL_FLAGS to pass extra flags, e.g. MYSQL_FLAGS="-h 127.0.0.1"
#   or MYSQL_PWD=<password> to avoid the password prompt.
set -euo pipefail

# Resolve repo root (parent of this script's directory) and run from there.
cd "$(dirname "$0")/.."

echo "== LMS setup =="

# --- Prerequisites -----------------------------------------------------------
if ! command -v bun >/dev/null 2>&1; then
  echo "Error: bun is not installed." >&2
  echo "Install it from bun.sh (see the Bun install docs)." >&2
  exit 1
fi
echo "bun: $(bun --version)"

if ! command -v mysql >/dev/null 2>&1; then
  echo "Error: mysql client is not installed." >&2
  echo "Ubuntu/Debian: sudo apt install mariadb-server mariadb-client" >&2
  echo "macOS:         brew install mariadb" >&2
  exit 1
fi
echo "mysql client: found"

# --- Database ----------------------------------------------------------------
# MYSQL_FLAGS (if set) is split into words on purpose; MYSQL_PWD (if set)
# supplies the password non-interactively. Default assumes root with no
# password, or root prompting for one via -p.
# shellcheck disable=SC2086
mysql -u root -p ${MYSQL_FLAGS:-} \
  -e "CREATE DATABASE IF NOT EXISTS lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
echo "Database 'lms' ready."

# shellcheck disable=SC2086
mysql -u root -p ${MYSQL_FLAGS:-} lms < db/migrations/001_init.sql
echo "Migration 001_init.sql applied."

# shellcheck disable=SC2086
mysql -u root -p ${MYSQL_FLAGS:-} lms < db/seed.sql
echo "Seed data loaded."

echo
echo "== Done =="
echo "Next steps:"
echo "  1. cp .env.example .env   (edit DB_PASSWORD and JWT_SECRET)"
echo "  2. bun install            (in backend/ and frontend/)"
echo "  3. bun run dev            (backend on :3000, frontend on :5173)"
echo "Seed login: student1@lms.local / password123"
