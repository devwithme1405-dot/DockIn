#!/usr/bin/env bash
# Builds the whole database from its migrations on a local Postgres and attacks
# it (supabase/tests/security.sql). Never touches the real one: it only talks to
# the server named here.
#
#   PGHOST=/tmp PGPORT=5432 PGUSER=postgres bash scripts/db-check.sh
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
case "${PGHOST:-/tmp}" in /*|localhost|127.0.0.1) ;; *) echo "db-check only runs against a local Postgres" >&2; exit 1 ;; esac
db="dockin_check_$$"
run() { psql -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
psql -q -d postgres -c "create database $db"
trap 'psql -q -d postgres -c "drop database if exists $db"' EXIT
run -f "$here/supabase/tests/supabase-shim.sql" 2>/dev/null
for f in "$here"/supabase/migrations/*.sql; do
  # The newer ones promise to be safe to run again: each is run twice in a row.
  for _ in $([[ "$(basename "$f")" < 0035 ]] && echo 1 || echo 1 2); do
    run -f "$f" 2>/tmp/db-check.log || { echo "migration $(basename "$f") fails:" >&2; grep -v NOTICE /tmp/db-check.log >&2; exit 1; }
  done
done
run -f "$here/supabase/tests/security.sql" 2>&1 | grep -E "ok  |NOT SAFE|ERROR" | sed 's/.*NOTICE:  //' | tee /tmp/db-check.out
grep -qE "NOT SAFE|ERROR" /tmp/db-check.out && exit 1
echo "database: $(grep -c '^ok' /tmp/db-check.out) checks hold"
