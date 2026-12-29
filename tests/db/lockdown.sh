#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres (with pgvector) and checks that
# the public key can reach nothing. Usage: PGHOST=... PGPORT=... PGUSER=postgres tests/db/lockdown.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
db="lockdown_$$"
psql -q -d postgres -c "create database $db"
trap 'psql -q -d postgres -c "drop database $db"' EXIT
run() { psql -q -v ON_ERROR_STOP=1 -d "$db" "$@" >/dev/null 2>&1; }
ask() { psql -At -d "$db" -c "$1" 2>&1; }

run -f tests/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do run -f "$f" || { echo "migration failed: $f"; exit 1; }; done
run -f supabase/seed.sql
# A second run must be harmless: it is re-run whenever tables are added.
run -f supabase/migrations/20261227000000_lock_down.sql

pass=0; fail=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL $1: $2"; fi; }
for t in $(ask "select tablename from pg_tables where schemaname='public' order by 1"); do
  check "$t has row level security" "$(ask "select relrowsecurity from pg_class where oid='public.$t'::regclass")" t
  for role in anon authenticated; do
    for p in select insert update delete; do
      check "$role cannot $p $t" "$(ask "select has_table_privilege('$role','public.$t','$p')")" f
    done
  done
  check "service role can read $t" "$(ask "select has_table_privilege('service_role','public.$t','select')")" t
done
check "no public functions" "$(ask "select count(*) from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname='public' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute'))")" 0
check "no policies" "$(ask "select count(*) from pg_policies where schemaname='public'")" 0
check "nothing is broadcast" "$(ask "select count(*) from pg_publication_tables where schemaname='public'")" 0
check "a new table is closed to the public key" "$(ask "create table later(x int); select has_table_privilege('anon','later','select')" | tail -1)" f
echo "database checks: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
