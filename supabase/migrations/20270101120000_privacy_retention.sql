-- Privacy retention and 18+ cup rules (2027-01-01).
-- Apply AFTER 20270101000000_security_review.sql. Do not edit earlier migrations.
--
-- What this changes:
--   * New cup entries record rules_version 2027-01-01-18 (18+ only).
--   * cup_retain_personal_data() anonymizes contact fields after each cup week
--     and purges short-lived run / checkpoint / attempt tables.
--   * pg_cron is scheduled when the extension is already enabled. Local SQL
--     tests and projects without pg_cron still apply this file.
--
-- Retention:
--   * Unpaid cup entries: 30 days after the week ends (Monday 00:00 Freetown
--     after that ISO week). Phone, device ids, and IP hash are replaced.
--     Nickname, streak, tag source (id), and week stay so old boards still work.
--   * Paid winners: contact fields stay 90 days after payout (or week end if
--     paid_at is missing) so a dispute can still be checked, then the same
--     contact fields are cleared. Nickname, streak, paid flags, payout_ref,
--     payout_note, and paid_at stay as the payout record.
--   * cup_submissions: phones and device ids anonymized 30 days after week end;
--     rows deleted after 90 days.
--   * cup_runs, cup_checkpoints, cup_attempts, cup_notes, score_runs: deleted
--     after 2 days (same window the live RPCs already use).
--
-- Enable the daily job (if this migration could not schedule it):
--   1. Dashboard → Integrations → Cron → enable pg_cron
--      or: create extension pg_cron with schema pg_catalog;
--   2. select cron.schedule(
--        'borfu-retain-personal-data',
--        '15 3 * * *',
--        $$select public.cup_retain_personal_data()$$
--      );
--   The job runs every day at 03:15 UTC.

-- Monday 00:00 Africa/Freetown at the start of the ISO week after p_week.
create or replace function public.cup_week_end(p_week text)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_monday date;
begin
  if p_week is null or p_week !~ '^[0-9]{4}-W[0-9]{2}$' then
    return null;
  end if;
  v_monday := to_date(p_week, 'IYYY-"W"IW');
  if v_monday is null then
    return null;
  end if;
  return ((v_monday + 7)::timestamp at time zone 'Africa/Freetown');
end;
$$;

create or replace function public.cup_retain_personal_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_unpaid integer := 0;
  v_paid integer := 0;
  v_subs integer := 0;
  v_subs_deleted integer := 0;
  v_runs integer := 0;
  v_checkpoints integer := 0;
  v_attempts integer := 0;
  v_notes integer := 0;
  v_score_runs integer := 0;
begin
  -- Short-lived anti-cheat and rate-limit rows. Checkpoints cascade from runs,
  -- but delete them first so a missing cascade cannot leave orphans.
  delete from public.cup_checkpoints
  where run_id in (
    select id from public.cup_runs where started_at < v_now - interval '2 days'
  );
  get diagnostics v_checkpoints = row_count;

  delete from public.cup_runs
  where started_at < v_now - interval '2 days';
  get diagnostics v_runs = row_count;

  delete from public.cup_attempts
  where at < v_now - interval '2 days';
  get diagnostics v_attempts = row_count;

  delete from public.cup_notes
  where at < v_now - interval '2 days';
  get diagnostics v_notes = row_count;

  delete from public.score_runs
  where started_at < v_now - interval '2 days';
  get diagnostics v_score_runs = row_count;

  -- Unpaid entries: drop contact data 30 days after the week ends.
  update public.cup_entries c
  set phone = 'anon-' || c.id::text,
      device = null,
      owner_device = null,
      ip_hash = null
  where c.paid is not true
    and c.phone not like 'anon-%'
    and public.cup_week_end(c.week) is not null
    and v_now >= public.cup_week_end(c.week) + interval '30 days';
  get diagnostics v_unpaid = row_count;

  -- Paid winners: keep contact data 90 days for disputes, then anonymize.
  -- Payout columns stay so the prize record is still usable.
  update public.cup_entries c
  set phone = 'anon-' || c.id::text,
      device = null,
      owner_device = null,
      ip_hash = null
  where c.paid is true
    and c.phone not like 'anon-%'
    and v_now >= coalesce(c.paid_at, public.cup_week_end(c.week)) + interval '90 days';
  get diagnostics v_paid = row_count;

  update public.cup_submissions s
  set phone = case
        when s.phone is null then null
        when s.phone like 'anon-%' then s.phone
        else 'anon-' || s.id::text
      end,
      device = null
  where public.cup_week_end(s.week) is not null
    and v_now >= public.cup_week_end(s.week) + interval '30 days'
    and (s.device is not null or (s.phone is not null and s.phone not like 'anon-%'));
  get diagnostics v_subs = row_count;

  delete from public.cup_submissions s
  where public.cup_week_end(s.week) is not null
    and v_now >= public.cup_week_end(s.week) + interval '90 days';
  get diagnostics v_subs_deleted = row_count;

  return jsonb_build_object(
    'unpaid_anonymized', v_unpaid,
    'paid_anonymized', v_paid,
    'submissions_anonymized', v_subs,
    'submissions_deleted', v_subs_deleted,
    'cup_runs_deleted', v_runs,
    'cup_checkpoints_deleted', v_checkpoints,
    'cup_attempts_deleted', v_attempts,
    'cup_notes_deleted', v_notes,
    'score_runs_deleted', v_score_runs
  );
end;
$$;

revoke all on function public.cup_week_end(text) from public, anon, authenticated;
revoke all on function public.cup_retain_personal_data() from public, anon, authenticated;
grant execute on function public.cup_retain_personal_data() to postgres, service_role;

-- Recreate submit_cup_score so new entries store the 18+ rules version.
-- Signature is unchanged so the current client keeps working.
create or replace function public.submit_cup_score(
  p_nickname text,
  p_phone text,
  p_streak integer,
  p_ms integer,
  p_run uuid default null,
  p_device text default null,
  p_ver integer default 0,
  p_token text default null,
  p_passes integer[] default null,
  p_agree boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text := btrim(regexp_replace(coalesce(p_nickname, ''), '[[:space:]]+', ' ', 'g'));
  v_phone text := public.cup_phone(p_phone);
  v_week text := public.cup_week();
  v_device text := nullif(btrim(coalesce(p_device, '')), '');
  v_ip text := public.cup_ip();
  v_ip_hash text;
  v_phone_key text;
  v_recent integer;
  v_best integer;
  v_improved boolean := false;
  v_run public.cup_runs%rowtype;
  v_elapsed numeric;
  v_week_count integer;
  v_note_id bigint;
  v_owner text;
  v_cp_count integer;
  v_cp_max integer;
  v_cp_mid integer;
  v_final_at timestamptz;
  v_final_elapsed numeric;
begin
  if v_device is null
     or char_length(v_device) < 8
     or char_length(v_device) > 64
     or v_device !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'invalid device' using errcode = 'PT422';
  end if;

  if v_ip is not null then v_ip_hash := md5(v_ip); end if;
  v_phone_key := coalesce(v_phone, 'bad:' || v_device);

  select id into v_note_id
  from public.cup_notes
  where device = v_device
    and at > now() - interval '2 minutes'
  order by at desc
  limit 1;
  if v_note_id is null then
    raise exception 'missing attempt' using errcode = 'PT422';
  end if;

  select count(*) into v_recent
  from public.cup_attempts
  where phone = v_phone_key and at > now() - interval '10 minutes';
  if v_recent >= 5 then
    raise exception 'rate limited' using errcode = 'PT429';
  end if;

  select count(*) into v_recent
  from public.cup_attempts
  where device = v_device and at > now() - interval '10 minutes';
  if v_recent >= 8 then
    raise exception 'rate limited' using errcode = 'PT429';
  end if;

  if v_ip_hash is not null then
    select count(*) into v_recent
    from public.cup_attempts
    where ip_hash = v_ip_hash and at > now() - interval '1 hour';
    if v_recent >= 30 then
      raise exception 'rate limited' using errcode = 'PT429';
    end if;
  end if;

  insert into public.cup_attempts (phone, device, ip_hash)
  values (v_phone_key, v_device, v_ip_hash);
  delete from public.cup_attempts where at < now() - interval '2 days';

  if p_agree is not true then
    raise exception 'consent required' using errcode = 'PT422';
  end if;
  if v_phone is null then
    raise exception 'invalid phone' using errcode = 'PT422';
  end if;
  if v_nick = '' or char_length(v_nick) > 16 then
    raise exception 'invalid nickname' using errcode = 'PT422';
  end if;
  if v_nick !~ '^[[:alnum:] _.-]+$' then
    raise exception 'invalid nickname' using errcode = 'PT422';
  end if;
  if lower(v_nick) similar to '(borfu|admin|administrator|official|support|orange|africell|qcell|airtel|sierratel)%' then
    raise exception 'reserved nickname' using errcode = 'PT422';
  end if;
  if p_streak is null or p_streak < 1 or p_streak > 999 then
    raise exception 'invalid streak' using errcode = 'PT422';
  end if;
  if p_ms is null or p_ms < 0 or p_ms > 86400000 then
    raise exception 'invalid duration' using errcode = 'PT422';
  end if;
  if p_ms < p_streak * 550 then
    raise exception 'implausible duration' using errcode = 'PT422';
  end if;

  if p_ver is null or p_ver < 3 then
    raise exception 'update required' using errcode = 'PT426';
  end if;
  if p_run is null or p_token is null then
    raise exception 'missing run' using errcode = 'PT426';
  end if;

  select * into v_run
  from public.cup_runs
  where id = p_run
  for update;

  if not found
     or v_run.week <> v_week
     or v_run.device <> v_device
     or v_run.token_hash is distinct from public.cup_token_hash(p_token) then
    raise exception 'invalid run' using errcode = 'PT422';
  end if;

  if v_run.used then
    select streak into v_best
    from public.cup_entries
    where week = v_week and phone = v_phone;
    if v_best is not null and v_best >= p_streak then
      return jsonb_build_object('week', v_week, 'best', v_best, 'improved', false);
    end if;
    raise exception 'invalid run' using errcode = 'PT422';
  end if;

  v_elapsed := extract(epoch from (now() - v_run.started_at)) * 1000;
  if v_elapsed > 7200000 then
    raise exception 'run expired' using errcode = 'PT422';
  end if;
  if v_elapsed + 5000 < p_streak * 550 then
    raise exception 'run too short' using errcode = 'PT422';
  end if;
  if not public.cup_passes_ok(p_streak, p_ms, p_passes, v_elapsed) then
    raise exception 'implausible run' using errcode = 'PT422';
  end if;

  if p_streak >= 8 then
    select count(*), coalesce(max(streak), 0)
      into v_cp_count, v_cp_max
    from public.cup_checkpoints
    where run_id = p_run;

    if v_cp_count < greatest(1, p_streak / 10) or v_cp_max < p_streak - 5 then
      raise exception 'missing checkpoints' using errcode = 'PT422';
    end if;

    select count(*) into v_cp_mid
    from public.cup_checkpoints
    where run_id = p_run
      and at <= v_run.started_at + ((p_ms / 2) + 90000) * interval '1 millisecond';
    if v_cp_mid < 1 then
      raise exception 'missing checkpoints' using errcode = 'PT422';
    end if;

    select at into v_final_at
    from public.cup_checkpoints
    where run_id = p_run
    order by streak desc, at desc
    limit 1;
    v_final_elapsed := extract(epoch from (v_final_at - v_run.started_at)) * 1000;
    if v_final_elapsed > p_ms + 90000 or v_final_elapsed + 5000 < greatest(p_ms - 45000, 0) then
      raise exception 'late checkpoint' using errcode = 'PT422';
    end if;
  end if;

  select owner_device into v_owner
  from public.cup_entries
  where week = v_week and phone = v_phone;

  if v_owner is not null and v_owner <> v_device then
    insert into public.cup_submissions (week, phone, nickname, streak, device, accepted, reason)
    values (v_week, v_phone, v_nick, p_streak, v_device, false, 'owner mismatch');
    update public.cup_runs set used = true where id = p_run;
    select streak into v_best
    from public.cup_entries
    where week = v_week and phone = v_phone;
    return jsonb_build_object(
      'week', v_week,
      'best', coalesce(v_best, 0),
      'improved', false,
      'locked', true
    );
  end if;

  if v_owner is null then
    select count(*) into v_week_count
    from public.cup_entries where week = v_week;
    if v_week_count >= 5000 then
      raise exception 'cup full' using errcode = 'PT503';
    end if;
  end if;

  insert into public.cup_entries as c
    (week, nickname, phone, streak, ms, consent_at, rules_version, device, owner_device, ip_hash, app_ver)
  values
    (v_week, v_nick, v_phone, p_streak, p_ms, now(), '2027-01-01-18', v_device, v_device, v_ip_hash, coalesce(p_ver, 0))
  on conflict (week, phone) do update
    set nickname = excluded.nickname,
        streak = excluded.streak,
        ms = excluded.ms,
        best_at = now(),
        consent_at = excluded.consent_at,
        rules_version = excluded.rules_version,
        device = excluded.device,
        ip_hash = excluded.ip_hash,
        app_ver = excluded.app_ver
    where excluded.streak > c.streak
      and c.owner_device = excluded.owner_device
  returning streak into v_best;

  if v_best is null then
    select streak into v_best
    from public.cup_entries
    where week = v_week and phone = v_phone;
  else
    v_improved := true;
  end if;

  insert into public.cup_submissions (week, phone, nickname, streak, device, accepted, reason)
  values (v_week, v_phone, v_nick, p_streak, v_device, true, case when v_improved then 'accepted' else 'kept best' end);

  update public.cup_runs set used = true where id = p_run;

  return jsonb_build_object(
    'week', v_week,
    'best', coalesce(v_best, p_streak),
    'improved', v_improved
  );
end;
$$;

revoke all on function public.submit_cup_score(text, text, integer, integer, uuid, text, integer, text, integer[], boolean) from public, anon, authenticated;
grant execute on function public.submit_cup_score(text, text, integer, integer, uuid, text, integer, text, integer[], boolean) to anon, authenticated;

-- Schedule only when pg_cron is already enabled. Do not CREATE EXTENSION here:
-- local tests and some projects will not have it, and enabling it is a
-- dashboard/admin step documented in the README.
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule(
      'borfu-retain-personal-data',
      '15 3 * * *',
      'select public.cup_retain_personal_data()'
    );
  end if;
exception when others then
  raise notice 'borfu retention schedule skipped: %', sqlerrm;
end
$cron$;
