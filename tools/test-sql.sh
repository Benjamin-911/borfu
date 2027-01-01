#!/usr/bin/env bash
# Apply Borfu migrations to a local database and check the security rules.
# Does not talk to production. Uses sudo -u postgres unless PGHOST is set.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${BORFU_SQL_DB:-borfu_sql_test}"

psql_admin() {
  if [[ -n "${PGHOST:-}" ]]; then
    psql -v ON_ERROR_STOP=1 "$@"
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 "$@"
  fi
}

psql_db() {
  psql_admin -d "$DB" "$@"
}

psql_admin <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
\$\$;
DROP DATABASE IF EXISTS ${DB};
CREATE DATABASE ${DB};
SQL

psql_db <<'SQL'
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
SQL

for f in "$ROOT"/supabase/migrations/*.sql; do
  psql_db -f "$f" >/dev/null
done

psql_db <<'SQL'
DO $$
BEGIN
  IF has_table_privilege('anon', 'public.scores', 'TRUNCATE') THEN
    RAISE EXCEPTION 'anon still has TRUNCATE on scores';
  END IF;
  IF NOT has_table_privilege('anon', 'public.scores', 'SELECT') THEN
    RAISE EXCEPTION 'anon lost SELECT on scores';
  END IF;
END
$$;

CREATE TEMP TABLE ticket (name text primary key, payload jsonb);
GRANT SELECT, INSERT ON ticket TO anon;

CREATE OR REPLACE FUNCTION pg_temp.passes(n int, gap int DEFAULT 700)
RETURNS int[] LANGUAGE sql AS $$
  SELECT array_agg(gap * g ORDER BY g) FROM generate_series(1, n) g
$$;
GRANT EXECUTE ON FUNCTION pg_temp.passes(int, int) TO anon;

-- Start tickets as anon, then keep the payloads for later checks.
SET ROLE anon;
INSERT INTO ticket VALUES ('forge', start_cup_run('attacker-device-0001'));
INSERT INTO ticket VALUES ('victim', start_cup_run('victim-device-0002'));
INSERT INTO ticket VALUES ('hijack', start_cup_run('attacker-device-0003'));
RESET ROLE;

UPDATE cup_runs SET started_at = now() - interval '9 minutes'
WHERE id = ((SELECT payload FROM ticket WHERE name = 'forge')->>'id')::uuid;
UPDATE cup_runs SET started_at = now() - interval '4 seconds'
WHERE id = ((SELECT payload FROM ticket WHERE name = 'victim')->>'id')::uuid;
UPDATE cup_runs SET started_at = now() - interval '8 seconds'
WHERE id = ((SELECT payload FROM ticket WHERE name = 'hijack')->>'id')::uuid;

SET ROLE anon;
SELECT cup_note_attempt('attacker-device-0001', '076000001');
DO $$
DECLARE
  t jsonb := (SELECT payload FROM ticket WHERE name = 'forge');
BEGIN
  BEGIN
    PERFORM submit_cup_score(
      'cheater', '076000001', 40, 28000,
      (t->>'id')::uuid, 'attacker-device-0001', 3, t->>'token',
      pg_temp.passes(40), true
    );
    RAISE EXCEPTION 'forge unexpectedly succeeded';
  EXCEPTION WHEN others THEN
    IF SQLERRM = 'forge unexpectedly succeeded' THEN RAISE; END IF;
  END;
END
$$;

SELECT cup_note_attempt('victim-device-0002', '077111222');
SELECT submit_cup_score(
  'victim', '077111222', 3, 2500,
  ((SELECT payload FROM ticket WHERE name = 'victim')->>'id')::uuid,
  'victim-device-0002', 3,
  (SELECT payload FROM ticket WHERE name = 'victim')->>'token',
  pg_temp.passes(3), true
);

SELECT cup_note_attempt('attacker-device-0003', '077111222');
SELECT submit_cup_score(
  'attacker', '077111222', 6, 5000,
  ((SELECT payload FROM ticket WHERE name = 'hijack')->>'id')::uuid,
  'attacker-device-0003', 3,
  (SELECT payload FROM ticket WHERE name = 'hijack')->>'token',
  pg_temp.passes(6), true
);
RESET ROLE;

DO $$
DECLARE
  v_nick text;
  v_streak integer;
BEGIN
  SELECT nickname, streak INTO v_nick, v_streak
  FROM cup_entries WHERE phone = '23277111222';
  IF v_nick <> 'victim' OR v_streak <> 3 THEN
    RAISE EXCEPTION 'cup entry was hijacked: % %', v_nick, v_streak;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM cup_submissions
    WHERE phone = '23277111222' AND accepted = false AND reason = 'owner mismatch'
  ) THEN
    RAISE EXCEPTION 'owner mismatch was not recorded';
  END IF;
  IF EXISTS (SELECT 1 FROM cup_entries WHERE nickname = 'cheater') THEN
    RAISE EXCEPTION 'forged cup score was stored';
  END IF;
END
$$;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM submit_score('faker', 999, 999999);
    RAISE EXCEPTION 'legacy submit_score unexpectedly succeeded';
  EXCEPTION WHEN undefined_function THEN
    NULL;
  WHEN others THEN
    IF SQLERRM = 'legacy submit_score unexpectedly succeeded' THEN RAISE; END IF;
  END;
END
$$;

DO $$
BEGIN
  BEGIN
    EXECUTE 'TRUNCATE public.scores';
    RAISE EXCEPTION 'truncate unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$$;
RESET ROLE;

SELECT 'sql checks passed' AS result;
SQL
