-- Cup hardening: server-issued run tickets, real-time plausibility, per-device
-- and per-IP limits, audit columns, public entry tags, and reserved names.
--
-- Rollout: run tickets are required from 2026-W50. Earlier weeks keep the
-- legacy path so an in-flight test week is not broken. W49 and older are
-- private test data and must still be verified by hand before payout.
--
-- Apply this migration before the first 2026-W50 entry. The client falls back
-- to the legacy four-field submit when start_cup_run() is missing, so a W49
-- deploy cannot break entries; from W50 the run ticket is mandatory.

-- ---------------------------------------------------------------- columns ---

alter table public.cup_entries
  add column if not exists best_at timestamptz not null default now(),
  add column if not exists consent_at timestamptz,
  add column if not exists rules_version text,
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by text,
  add column if not exists paid_at timestamptz,
  add column if not exists payout_ref text,
  add column if not exists payout_note text,
  add column if not exists device text,
  add column if not exists ip_hash text,
  add column if not exists app_ver integer not null default 0;

alter table public.cup_attempts
  add column if not exists device text,
  add column if not exists ip_hash text;

create index if not exists cup_entries_week_rank_idx
  on public.cup_entries (week, streak desc, best_at asc, id asc);
create index if not exists cup_attempts_at_idx
  on public.cup_attempts (at desc);
create index if not exists cup_attempts_device_idx
  on public.cup_attempts (device, at desc);
create index if not exists cup_attempts_ip_idx
  on public.cup_attempts (ip_hash, at desc);

-- ------------------------------------------------------------ run tickets ---

create table if not exists public.cup_runs (
  id uuid primary key default gen_random_uuid(),
  device text not null,
  ip_hash text,
  week text not null,
  started_at timestamptz not null default now(),
  used boolean not null default false
);

create index if not exists cup_runs_device_idx
  on public.cup_runs (device, started_at desc);
create index if not exists cup_runs_ip_idx
  on public.cup_runs (ip_hash, started_at desc);
create index if not exists cup_runs_started_idx
  on public.cup_runs (started_at);

alter table public.cup_runs enable row level security;
revoke all on public.cup_runs from public, anon, authenticated;

-- --------------------------------------------------------------- helpers ---

create or replace function public.cup_week(p_at timestamptz default now())
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(date_trunc('week', p_at at time zone 'Africa/Freetown'), 'IYYY-"W"IW')
$$;

-- Normalize a Sierra Leone mobile number to 232XXXXXXXX. National mobile
-- numbers start 2-9, so placeholder bodies such as 00000000 are rejected.
create or replace function public.cup_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  n text;
begin
  if length(d) = 11 and left(d, 3) = '232' then
    n := substr(d, 4);
  elsif length(d) = 9 and left(d, 1) = '0' then
    n := substr(d, 2);
  elsif length(d) = 8 then
    n := d;
  else
    return null;
  end if;
  if left(n, 1) not in ('2','3','4','5','6','7','8','9') then
    return null;
  end if;
  return '232' || n;
end;
$$;

-- Best-effort client IP from the PostgREST request headers. Cloudflare's
-- header is preferred; the first forwarded address is the fallback. The value
-- is hashed before storage, so only a pseudonym is kept.
create or replace function public.cup_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  h jsonb;
  v text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  v := nullif(btrim(h ->> 'cf-connecting-ip'), '');
  if v is null then
    v := nullif(btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), '');
  end if;
  return v;
end;
$$;

-- --------------------------------------------------------- start a run ---

create or replace function public.start_cup_run(p_device text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device text := nullif(btrim(coalesce(p_device, '')), '');
  v_ip text := public.cup_ip();
  v_ip_hash text;
  v_week text := public.cup_week();
  v_id uuid;
  v_recent integer;
begin
  if v_device is null
     or char_length(v_device) < 8
     or char_length(v_device) > 64
     or v_device !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'invalid device' using errcode = 'PT422';
  end if;

  if v_ip is not null then v_ip_hash := md5(v_ip); end if;

  select count(*) into v_recent
  from public.cup_runs
  where device = v_device and started_at > now() - interval '1 hour';
  if v_recent >= 20 then
    raise exception 'rate limited' using errcode = 'PT429';
  end if;

  if v_ip_hash is not null then
    select count(*) into v_recent
    from public.cup_runs
    where ip_hash = v_ip_hash and started_at > now() - interval '1 hour';
    if v_recent >= 60 then
      raise exception 'rate limited' using errcode = 'PT429';
    end if;
  end if;

  delete from public.cup_runs where started_at < now() - interval '2 days';

  insert into public.cup_runs (device, ip_hash, week)
  values (v_device, v_ip_hash, v_week)
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'week', v_week,
    'min_ms_pass', 500
  );
end;
$$;

-- ------------------------------------------------------------ submission ---

-- The old four-argument signature is dropped and recreated with defaults so a
-- stale cached client still resolves here and receives a clear 426 from W50.
drop function if exists public.submit_cup_score(text, text, integer, integer);

create or replace function public.submit_cup_score(
  p_nickname text,
  p_phone text,
  p_streak integer,
  p_ms integer,
  p_run uuid default null,
  p_device text default null,
  p_ver integer default 0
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
  v_require boolean := (v_week >= '2026-W50');
begin
  if v_device is null
     or char_length(v_device) < 8
     or char_length(v_device) > 64
     or v_device !~ '^[A-Za-z0-9_-]+$' then
    if v_require then
      raise exception 'invalid device' using errcode = 'PT422';
    end if;
    -- Legacy (pre-W50) clients do not send a device id. Keep that one test
    -- week working while still giving the attempt a stable bucket.
    v_device := 'legacy-' || substr(md5(coalesce(v_phone, p_phone, '')), 1, 16);
  end if;

  if v_ip is not null then v_ip_hash := md5(v_ip); end if;

  -- Log successful submissions for per-phone/device/IP limits. A validation
  -- failure rolls this back with the rest of the transaction, so these limits
  -- are a cost floor rather than a complete brute-force shield.
  v_phone_key := coalesce(v_phone, 'bad:' || v_device);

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
    if v_recent >= 40 then
      raise exception 'rate limited' using errcode = 'PT429';
    end if;
  end if;

  insert into public.cup_attempts (phone, device, ip_hash)
  values (v_phone_key, v_device, v_ip_hash);

  delete from public.cup_attempts where at < now() - interval '2 days';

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
  if p_ms < p_streak * 500 then
    raise exception 'implausible duration' using errcode = 'PT422';
  end if;

  if v_require then
    if p_ver is null or p_ver < 2 then
      raise exception 'update required' using errcode = 'PT426';
    end if;
    if p_run is null then
      raise exception 'missing run' using errcode = 'PT426';
    end if;

    select * into v_run
    from public.cup_runs
    where id = p_run
    for update;

    if not found or v_run.week <> v_week or v_run.device <> v_device then
      raise exception 'invalid run' using errcode = 'PT422';
    end if;

    -- A retry after a lost response should not look like cheating.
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
    if p_ms > v_elapsed + 5000 then
      raise exception 'implausible duration' using errcode = 'PT422';
    end if;
    if v_elapsed + 5000 < p_streak * 500 then
      raise exception 'run too short' using errcode = 'PT422';
    end if;
  end if;

  if not exists (
    select 1 from public.cup_entries where week = v_week and phone = v_phone
  ) then
    select count(*) into v_week_count
    from public.cup_entries where week = v_week;
    if v_week_count >= 5000 then
      raise exception 'cup full' using errcode = 'PT503';
    end if;
  end if;

  insert into public.cup_entries as c
    (week, nickname, phone, streak, ms, consent_at, rules_version, device, ip_hash, app_ver)
  values
    (v_week, v_nick, v_phone, p_streak, p_ms, now(), '2026-12-06', v_device, v_ip_hash, coalesce(p_ver, 0))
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
  returning streak into v_best;

  if v_best is null then
    select streak into v_best
    from public.cup_entries
    where week = v_week and phone = v_phone;
  else
    v_improved := true;
  end if;

  if v_require and p_run is not null then
    update public.cup_runs set used = true where id = p_run;
  end if;

  return jsonb_build_object(
    'week', v_week,
    'best', coalesce(v_best, p_streak),
    'improved', v_improved
  );
end;
$$;

-- --------------------------------------------------------- public board ---

drop function if exists public.cup_leaderboard(text, integer);

create or replace function public.cup_leaderboard(
  p_week text default null,
  p_limit integer default 20
)
returns table(rank integer, nickname text, streak integer, tag text)
language sql
security definer
stable
set search_path = ''
as $$
  with wk as (
    select coalesce(nullif(p_week, ''), public.cup_week()) as week
  ), ranked as (
    select c.id,
           c.nickname,
           c.streak,
           row_number() over (order by c.streak desc, c.best_at asc, c.id asc) as rn
    from public.cup_entries c
    join wk on c.week = wk.week
  )
  select rn::integer, nickname, streak, substr(md5(id::text), 1, 4)
  from ranked
  where rn <= least(greatest(coalesce(p_limit, 20), 1), 100)
  order by rn
$$;

drop function if exists public.cup_last_winner();

create or replace function public.cup_last_winner()
returns table(week text, nickname text, streak integer, tag text)
language sql
security definer
stable
set search_path = ''
as $$
  select c.week,
         c.nickname,
         c.streak,
         substr(md5(c.id::text), 1, 4)
  from public.cup_entries c
  where c.paid and c.week < public.cup_week()
  order by c.week desc, c.streak desc, c.best_at asc
  limit 1
$$;

-- Admin-only: top five with phone numbers, payout history, and tags.
drop function if exists public.cup_winner(text);

create or replace function public.cup_winner(p_week text default null)
returns table(
  id bigint,
  nickname text,
  phone text,
  streak integer,
  best_at timestamptz,
  paid boolean,
  tag text,
  paid_before boolean,
  last_paid_at timestamptz
)
language sql
security definer
stable
set search_path = ''
as $$
  select c.id,
         c.nickname,
         c.phone,
         c.streak,
         c.best_at,
         c.paid,
         substr(md5(c.id::text), 1, 4) as tag,
         exists(
           select 1 from public.cup_entries p
           where p.phone = c.phone and p.paid and p.week <> c.week
         ) as paid_before,
         (
           select max(p.paid_at) from public.cup_entries p
           where p.phone = c.phone and p.paid
         ) as last_paid_at
  from public.cup_entries c
  where c.week = coalesce(nullif(p_week, ''), public.cup_week())
  order by c.streak desc, c.best_at asc, c.id asc
  limit 5
$$;

-- ---------------------------------------------------------------- grants ---

revoke all on function public.cup_week(timestamptz) from public, anon, authenticated;
revoke all on function public.cup_phone(text) from public, anon, authenticated;
revoke all on function public.cup_ip() from public, anon, authenticated;

revoke all on function public.start_cup_run(text) from public, anon, authenticated;
revoke all on function public.submit_cup_score(text, text, integer, integer, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.cup_leaderboard(text, integer) from public, anon, authenticated;
revoke all on function public.cup_last_winner() from public, anon, authenticated;
revoke all on function public.cup_winner(text) from public, anon, authenticated;

grant execute on function public.start_cup_run(text) to anon, authenticated;
grant execute on function public.submit_cup_score(text, text, integer, integer, uuid, text, integer) to anon, authenticated;
grant execute on function public.cup_leaderboard(text, integer) to anon, authenticated;
grant execute on function public.cup_last_winner() to anon, authenticated;
grant execute on function public.cup_winner(text) to service_role;
