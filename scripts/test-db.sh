#!/usr/bin/env bash
# The database suite: a fresh database, every migration, every test file. One command:
#   PGADMIN=postgres://postgres@127.0.0.1:55404/postgres scripts/test-db.sh
# PGADMIN is a superuser connection to a Postgres you run (CI gives a throwaway one). The test database is dropped
# and made again on each run. Assertions never abort: the summary lists every failure.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ADMIN="${PGADMIN:?Set PGADMIN to a superuser connection string}"
DB=adrunners_test
URL="${ADMIN%/*}/$DB"
# psql's own error lines can carry table values (DETAIL, literal): the log shows them hidden (scripts/mask-sql-errors.sed).
run() { psql -X -q -v ON_ERROR_STOP=1 "$@" 2> >(sed -E -f "$ROOT/scripts/mask-sql-errors.sed" >&2); }
run "$ADMIN" -c "drop database if exists $DB" >/dev/null
PGADMIN="$ADMIN" "$ROOT/scripts/local-db.sh" "$DB" >/dev/null
run "$URL" -f "$ROOT/node_modules/@almash/kit/src/sql/test-helpers.sql" >/dev/null
# tests that switch to a browser or server role call the helpers too (as every other build)
run "$URL" -c "grant usage on schema test to anon, authenticated, service_role" -c "grant execute on all functions in schema test to anon, authenticated, service_role" >/dev/null
for f in "$ROOT"/db/tests/[0-9]*.sql; do
  echo "   $(basename "$f")"
  run "$URL" -f "$f" >/dev/null 2>"$ROOT/.dbtest.err" || { cat "$ROOT/.dbtest.err"; rm -f "$ROOT/.dbtest.err"; echo "FAILED: $(basename "$f") stopped with an error"; exit 1; }
done
rm -f "$ROOT/.dbtest.err"
psql -X -q -At "$URL" -c "select suite || ': ' || count(*) filter (where passed) || '/' || count(*) from test.results group by suite order by suite"
psql -X -q -At "$URL" -c "select 'FAIL ' || suite || ' / ' || name || coalesce(' (' || detail || ')', '') from test.results where not passed order by id"
FAILED="$(psql -X -q -At "$URL" -c "select count(*) from test.results where not passed")"
TOTAL="$(psql -X -q -At "$URL" -c "select count(*) from test.results")"
# Generated types: a fresh database of every migration must give the file that is committed (CI fails on a difference).
TYPES_DB="${DB}_types"
run "$ADMIN" -c "drop database if exists $TYPES_DB" >/dev/null
PGADMIN="$ADMIN" "$ROOT/scripts/local-db.sh" "$TYPES_DB" >/dev/null 2>&1
TYPES_OK=1; DATABASE_ADMIN_URL="${ADMIN%/*}/$TYPES_DB" node "$ROOT/scripts/db-types.mjs" --check || TYPES_OK=0
run "$ADMIN" -c "drop database if exists $TYPES_DB" >/dev/null
run "$ADMIN" -c "drop database if exists $DB" >/dev/null
[ "$FAILED" = "0" ] || { echo "FAILED: $FAILED of $TOTAL assertions"; exit 1; }
[ "$TYPES_OK" = "1" ] || { echo "FAILED: generated database types are out of date"; exit 1; }
echo "ALL $TOTAL DATABASE ASSERTIONS PASSED"
