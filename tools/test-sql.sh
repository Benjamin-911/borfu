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
  IF (SELECT rules_version FROM cup_entries WHERE phone = '23277111222') <> '2027-01-01-18' THEN
    RAISE EXCEPTION 'cup entry did not record the 18+ rules version';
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

-- Retention: anonymize old contact data, keep public board fields, purge stale runs.
INSERT INTO cup_entries (week, nickname, phone, streak, ms, device, owner_device, ip_hash, paid, paid_at, payout_ref, payout_note)
VALUES
  ('2026-W40', 'OldUnpaid', '23276100001', 12, 9000, 'old-unpaid-device', 'old-unpaid-device', 'ip-unpaid', false, null, null, null),
  ('2026-W40', 'OldWinner', '23276100002', 20, 14000, 'old-paid-device', 'old-paid-device', 'ip-paid', true, now() - interval '100 days', 'KOLAT-1', 'sent bundle'),
  ('2026-W47', 'RecentWin', '23276100003', 18, 12000, 'recent-paid-device', 'recent-paid-device', 'ip-recent', true, now() - interval '40 days', 'KOLAT-2', 'sent bundle'),
  (cup_week(), 'ThisWeek', '23276100004', 9, 7000, 'this-week-device', 'this-week-device', 'ip-now', false, null, null, null);

INSERT INTO cup_submissions (week, phone, nickname, streak, device, accepted, reason)
VALUES
  ('2026-W40', '23276100001', 'Other', 11, 'conflict-device', false, 'owner mismatch'),
  ('2026-W20', '23276100009', 'Ancient', 4, 'ancient-device', false, 'owner mismatch');

INSERT INTO cup_runs (id, device, ip_hash, week, started_at, used)
VALUES ('22222222-2222-2222-2222-222222222222', 'stale-run-device', 'ip-stale', '2026-W40', now() - interval '3 days', true);
INSERT INTO cup_checkpoints (run_id, streak, ms)
VALUES ('22222222-2222-2222-2222-222222222222', 3, 2000);
INSERT INTO cup_attempts (phone, device, ip_hash, at)
VALUES ('23276100001', 'stale-run-device', 'ip-stale', now() - interval '3 days');
INSERT INTO cup_notes (device, phone, ip_hash, at)
VALUES ('stale-run-device', '23276100001', 'ip-stale', now() - interval '3 days');
INSERT INTO score_runs (id, device, token_hash, ip_hash, started_at, used)
VALUES ('33333333-3333-3333-3333-333333333333', 'stale-score-dev', 'abc', 'ip-stale', now() - interval '3 days', true);

DO $$
BEGIN
  BEGIN
    SET ROLE anon;
    PERFORM cup_retain_personal_data();
    RESET ROLE;
    RAISE EXCEPTION 'anon unexpectedly ran retention';
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
  END;
END
$$;

SELECT cup_retain_personal_data();

DO $$
DECLARE
  v_phone text;
  v_device text;
  v_nick text;
  v_paid boolean;
  v_ref text;
  v_week text;
  v_streak integer;
  v_tag text;
BEGIN
  SELECT phone, device INTO v_phone, v_device FROM cup_entries WHERE nickname = 'OldUnpaid';
  IF v_phone NOT LIKE 'anon-%' OR v_device IS NOT NULL THEN
    RAISE EXCEPTION 'unpaid entry was not anonymized: % %', v_phone, v_device;
  END IF;

  SELECT phone, device, paid, payout_ref INTO v_phone, v_device, v_paid, v_ref
  FROM cup_entries WHERE nickname = 'OldWinner';
  IF v_phone NOT LIKE 'anon-%' OR v_device IS NOT NULL OR v_paid IS NOT TRUE OR v_ref <> 'KOLAT-1' THEN
    RAISE EXCEPTION 'paid winner payout record was not preserved';
  END IF;

  SELECT phone, device INTO v_phone, v_device FROM cup_entries WHERE nickname = 'RecentWin';
  IF v_phone <> '23276100003' OR v_device <> 'recent-paid-device' THEN
    RAISE EXCEPTION 'recent paid winner was anonymized too soon';
  END IF;

  SELECT phone, device INTO v_phone, v_device FROM cup_entries WHERE nickname = 'ThisWeek';
  IF v_phone <> '23276100004' OR v_device <> 'this-week-device' THEN
    RAISE EXCEPTION 'current week entry was anonymized';
  END IF;

  SELECT nickname, streak INTO v_nick, v_streak
  FROM cup_leaderboard('2026-W40', 20)
  WHERE nickname = 'OldWinner';
  IF v_nick <> 'OldWinner' OR v_streak <> 20 THEN
    RAISE EXCEPTION 'leaderboard failed after anonymization';
  END IF;

  SELECT week, nickname, streak, tag INTO v_week, v_nick, v_streak, v_tag
  FROM cup_last_winner();
  IF v_nick IS NULL OR v_streak IS NULL THEN
    RAISE EXCEPTION 'last winner missing after anonymization';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM cup_conflicts('2026-W40')
    WHERE nickname = 'Other' AND reason = 'owner mismatch' AND phone LIKE 'anon-%' AND device IS NULL
  ) THEN
    RAISE EXCEPTION 'cup_conflicts failed after anonymization';
  END IF;

  IF EXISTS (SELECT 1 FROM cup_submissions WHERE nickname = 'Ancient') THEN
    RAISE EXCEPTION 'old cup_submissions were not deleted';
  END IF;

  IF EXISTS (SELECT 1 FROM cup_runs WHERE id = '22222222-2222-2222-2222-222222222222')
     OR EXISTS (SELECT 1 FROM cup_checkpoints WHERE run_id = '22222222-2222-2222-2222-222222222222')
     OR EXISTS (SELECT 1 FROM cup_attempts WHERE phone = '23276100001' AND at < now() - interval '2 days')
     OR EXISTS (SELECT 1 FROM cup_notes WHERE device = 'stale-run-device')
     OR EXISTS (SELECT 1 FROM score_runs WHERE id = '33333333-3333-3333-3333-333333333333') THEN
    RAISE EXCEPTION 'stale run or attempt rows were not purged';
  END IF;
END
$$;

SELECT 'sql checks passed' AS result;
SQL

