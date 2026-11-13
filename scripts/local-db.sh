#!/usr/bin/env bash
# The local database: creates the roles and the database on a Postgres you already run, then applies every migration.
#   PGADMIN=postgres://postgres@127.0.0.1:55404/postgres scripts/local-db.sh [dbname]
# Prints the DATABASE_URL the app uses (role adr_web, a member of service_role, without BYPASSRLS, as on the server).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ADMIN="${PGADMIN:?Set PGADMIN to a superuser connection string}"
DB="${1:-adrunners}"
psql "$ADMIN" -v ON_ERROR_STOP=1 -q <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'adr_web') then create role adr_web login in role service_role; end if;
  alter role service_role nobypassrls;
end \$\$;
SQL
psql "$ADMIN" -qAt -c "select 1 from pg_database where datname = '$DB'" | grep -q 1 || psql "$ADMIN" -q -c "create database \"$DB\""
BASE="${ADMIN%/*}"
DATABASE_ADMIN_URL="$BASE/$DB" node "$ROOT/scripts/migrate.mjs"
HOSTPORT="${BASE#*@}"
echo "DATABASE_URL=postgres://adr_web@$HOSTPORT/$DB"
