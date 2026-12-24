-- Trusted contacts: a person shares their own record, read-only, with someone they choose. The grant is the person's own
-- consent; a contact reads only through shared_record, and no other table's policy changes
-- (docs/database.md#trusted-contacts).

-- Two more consent texts: the owner's (`share`) and the contact's (`share_member`).
alter table public.consent_texts
  drop constraint consent_texts_kind_check,
  add constraint consent_texts_kind_check check (kind in ('terms', 'ai', 'share', 'share_member'));

insert into public.consent_texts (kind, version, published_at)
values ('share', '2026-12-11', '2026-12-11'), ('share_member', '2026-12-11', '2026-12-11');

comment on table public.consent_events is
  'Append-only consent history, written only by the consent functions: accept_terms, set_ai_consent, invite_contact, '
  'accept_invite and end_contact.';

-- How the person appears to their contacts. Written only by invite_contact: no column grant.
alter table public.profiles
  add column shared_name text
    constraint profiles_shared_name_check check (char_length(shared_name) between 1 and 40 and shared_name = btrim(shared_name));

comment on column public.profiles.shared_name is 'The name the user''s trusted contacts see; set when inviting one.';

-- One row per invitation. `user_id` is the owner of the record; `member_id` is the contact, null until they accept.
create table public.care_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid references auth.users (id) on delete cascade,
  owner_label text not null check (char_length(owner_label) between 1 and 40 and owner_label = btrim(owner_label)),
  status text not null default 'invited' check (status in ('invited', 'active', 'revoked', 'left', 'cancelled')),
  -- SHA-256 of the code, hex; null once the code is used or the invitation ends.
  code_hash text check (code_hash ~ '^[0-9a-f]{64}$'),
  code_expires_at timestamptz not null,
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  last_viewed_at timestamptz,
  -- The text each side agreed to, kept on the row: it says what this grant may show.
  owner_consent_version text not null check (owner_consent_version ~ '^\d{4}-\d{2}-\d{2}$'),
  owner_locale public.app_language not null,
  member_consent_version text check (member_consent_version ~ '^\d{4}-\d{2}-\d{2}$'),
  member_locale public.app_language,
  check (member_id is distinct from user_id),
  check ((status = 'invited') = (code_hash is not null)),
  -- A grant that was ever live has its contact and the proof of their consent; one never accepted has no contact.
  check (status not in ('active', 'revoked', 'left') or (member_id is not null and accepted_at is not null and member_consent_version is not null and member_locale is not null)),
  check (status not in ('invited', 'cancelled') or member_id is null),
  -- An ended grant says when, or the prune could never count its 90 days.
  check (status in ('invited', 'active') or ended_at is not null)
);

comment on table public.care_contacts is
  'Who a user shares their record with. Written only by invite_contact, accept_invite and end_contact; the owner reads '
  'their own rows, a contact reads nothing here.';

create index care_contacts_user_id_idx on public.care_contacts (user_id);
create index care_contacts_member_id_idx on public.care_contacts (member_id);
create unique index care_contacts_code_hash_idx on public.care_contacts (code_hash) where code_hash is not null;
-- One live grant per pair.
create unique index care_contacts_active_pair_idx on public.care_contacts (user_id, member_id) where status = 'active';

alter table public.care_contacts enable row level security;

create policy "care_contacts_select_own" on public.care_contacts
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The owner's list and export: every column but the code's hash and what is the contact's own (their id, their language).
revoke all on public.care_contacts from anon, authenticated;
grant select (
  id, user_id, owner_label, status, code_expires_at, invited_at, accepted_at, ended_at, last_viewed_at,
  owner_consent_version, owner_locale, member_consent_version
) on public.care_contacts to authenticated;

-- One row per contact per day they looked at the record, in the owner's calendar.
create table public.care_access_log (
  contact_id uuid not null references public.care_contacts (id) on delete cascade,
  viewed_on date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (contact_id, viewed_on)
);

comment on table public.care_access_log is
  'The days each trusted contact read the owner''s record. Written only by shared_record; kept 90 days.';

create index care_access_log_user_id_idx on public.care_access_log (user_id);

alter table public.care_access_log enable row level security;

create policy "care_access_log_select_own" on public.care_access_log
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.care_access_log from anon, authenticated;
grant select on public.care_access_log to authenticated;

-- Which part of the summary goes with which followed condition. The registry's modules decide it on the phone; this is
-- the server's copy, pinned to the registry by scripts/__tests__/schema-parity.test.ts.
create function private.shares_part(p_following text[], p_part text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_part
    when 'episodes' then 'migraine' = any (p_following)
    when 'medications' then 'migraine' = any (p_following)
    when 'checkins' then 'migraine' = any (p_following)
    when 'habitDays' then 'brain_health' = any (p_following)
    else false
  end;
$$;

revoke execute on function private.shares_part(text[], text) from public, anon, authenticated;

-- The owner invites: records their consent, saves how they appear, and returns the code once. Only its hash is kept.
create function public.invite_contact(p_label text, p_shared_name text, p_version text, p_locale public.app_language)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  -- No look-alikes: no I, L, O, U, 0 or 1.
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
  v_code text;
  v_byte integer;
  v_id uuid;
  v_expires timestamptz := pg_catalog.now() + interval '48 hours';
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_locale is null then
    raise exception 'a locale is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.consent_texts where kind = 'share' and version = p_version) then
    raise exception 'unknown share version' using errcode = '22023';
  end if;
  if p_label is null or pg_catalog.char_length(pg_catalog.btrim(p_label)) not between 1 and 40
    or p_shared_name is null or pg_catalog.char_length(pg_catalog.btrim(p_shared_name)) not between 1 and 40 then
    raise exception 'a label and a shared name of 1 to 40 characters are required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where user_id = v_user and onboarding_completed_at is not null) then
    raise exception 'onboarding is not complete' using errcode = '22023';
  end if;
  -- Locked, so two invitations at once cannot both pass the count.
  perform 1 from public.profiles where user_id = v_user for update;
  if (
    select pg_catalog.count(*) from public.care_contacts
    where user_id = v_user and (status = 'active' or (status = 'invited' and code_expires_at > pg_catalog.now()))
  ) >= 5 then
    raise exception 'contact limit reached' using errcode = 'P0003';
  end if;
  -- Inviting and cancelling in a loop would otherwise mint codes without end: ten invitations a day is plenty.
  if (select pg_catalog.count(*) from public.care_contacts where user_id = v_user and invited_at > pg_catalog.now() - interval '24 hours') >= 10 then
    raise exception 'too many invitations today' using errcode = 'P0004';
  end if;

  update public.profiles set shared_name = pg_catalog.btrim(p_shared_name) where user_id = v_user;

  loop
    -- Eight characters, each from an unbiased byte: 240 is the largest multiple of the alphabet's 30 under 256.
    v_code := '';
    while pg_catalog.char_length(v_code) < 8 loop
      v_byte := pg_catalog.get_byte(extensions.gen_random_bytes(1), 0);
      if v_byte < 240 then
        v_code := v_code || pg_catalog.substr(v_alphabet, (v_byte % 30) + 1, 1);
      end if;
    end loop;
    begin
      insert into public.care_contacts (user_id, owner_label, code_hash, code_expires_at, owner_consent_version, owner_locale)
      values (
        v_user, pg_catalog.btrim(p_label), pg_catalog.encode(extensions.digest(v_code, 'sha256'), 'hex'), v_expires,
        p_version, p_locale
      )
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- Someone else's live code: caught here, so the error never tells the caller a hash exists, and another is drawn.
      null;
    end;
  end loop;

  insert into public.consent_events (user_id, kind, version, locale, granted)
  values (v_user, 'share', p_version, p_locale, true);

  return pg_catalog.jsonb_build_object('id', v_id, 'code', v_code, 'expiresAt', v_expires);
end;
$$;

-- The contact accepts. It answers instead of raising, so a wrong code is counted: five a day, then `locked`.
create function public.accept_invite(p_code text, p_version text, p_locale public.app_language)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_day date := (pg_catalog.now() at time zone 'utc')::date;
  -- As typed: any case, with or without the hyphen or spaces.
  v_code text := pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_locale is null then
    raise exception 'a locale is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.consent_texts where kind = 'share_member' and version = p_version) then
    raise exception 'unknown share version' using errcode = '22023';
  end if;
  -- A contact is someone who accepted the terms and finished setup, as the app asks; a bare account is not one.
  if not exists (select 1 from public.profiles where user_id = v_user and onboarding_completed_at is not null) then
    raise exception 'onboarding is not complete' using errcode = '22023';
  end if;
  -- One try at a time per account: without the lock, tries sent together would each read the count before any adds to it.
  perform 1 from public.profiles where user_id = v_user for update;
  -- The limit is DAILY_LIMITS.invite_code in supabase/functions/_shared/quota.ts (schema-parity.test.ts ties the two).
  if coalesce((select count from public.usage_counters where user_id = v_user and day = v_day and kind = 'invite_code'), 0) >= 5 then
    return 'locked';
  end if;

  select c.id into v_id
  from public.care_contacts c
  where c.code_hash = pg_catalog.encode(extensions.digest(v_code, 'sha256'), 'hex')
    and c.status = 'invited'
    and c.code_expires_at > pg_catalog.now()
    -- Never one's own, and never a second grant from the same person.
    and c.user_id <> v_user
    and not exists (
      select 1 from public.care_contacts live
      where live.user_id = c.user_id and live.member_id = v_user and live.status = 'active'
    )
  for update;

  if v_id is null then
    perform public.consume_quota(v_user, 'invite_code', 5, v_day);
    return 'refused';
  end if;

  update public.care_contacts
  set member_id = v_user, status = 'active', accepted_at = pg_catalog.now(), code_hash = null,
      member_consent_version = p_version, member_locale = p_locale
  where id = v_id;

  insert into public.consent_events (user_id, kind, version, locale, granted)
  values (v_user, 'share_member', p_version, p_locale, true);

  return 'accepted';
end;
$$;

-- Either side ends it: the owner cancels an invitation or revokes, the contact leaves. A repeat changes nothing.
create function public.end_contact(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.care_contacts%rowtype;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select * into v_row from public.care_contacts
  where id = p_id and (user_id = v_user or member_id = v_user)
  for update;
  if not found then
    raise exception 'contact not found' using errcode = 'P0002';
  end if;
  if v_row.status not in ('invited', 'active') then
    return;
  end if;

  if v_row.user_id = v_user then
    update public.care_contacts
    set status = case when v_row.status = 'invited' then 'cancelled' else 'revoked' end,
        ended_at = pg_catalog.now(), code_hash = null
    where id = p_id;
    insert into public.consent_events (user_id, kind, version, locale, granted)
    values (v_user, 'share', v_row.owner_consent_version, v_row.owner_locale, false);
  else
    update public.care_contacts set status = 'left', ended_at = pg_catalog.now() where id = p_id;
    insert into public.consent_events (user_id, kind, version, locale, granted)
    values (v_user, 'share_member', v_row.member_consent_version, v_row.member_locale, false);
  end if;
end;
$$;

-- The records shared with the caller: the grant's id and the name the owner chose to show. Never the owner's id.
create function public.shared_with_me()
returns table (id uuid, shared_name text, since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, p.shared_name, c.accepted_at
  from public.care_contacts c
  join public.profiles p on p.user_id = c.user_id
  where c.member_id = (select auth.uid()) and c.status = 'active'
  order by c.accepted_at, c.id;
$$;

-- The one way a contact reads another person's record: a bounded summary, only while the grant is active, each part only
-- while the owner follows what it belongs to. Null when the caller has no such grant. Never a note, the dose text, a
-- trigger, the agent's notes, a signal, the area, the time zone, the email, an instant or a row id.
create function public.shared_record(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_following text[];
  v_zone text;
  v_name text;
  v_today date;
  v_month date;
  v_monday date;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- The check and the stamp are one statement: a read waiting on a revocation sees the revoked row and reads nothing.
  update public.care_contacts c
  set last_viewed_at = pg_catalog.now()
  where c.id = p_id and c.member_id = v_user and c.status = 'active'
  returning c.user_id into v_owner;
  if v_owner is null then
    return null;
  end if;

  select p.following, coalesce(p.timezone, 'UTC'), p.shared_name into v_following, v_zone, v_name
  from public.profiles p where p.user_id = v_owner;

  v_today := (pg_catalog.now() at time zone v_zone)::date;
  v_month := pg_catalog.date_trunc('month', v_today)::date;
  v_monday := v_today - (extract(isodow from v_today)::integer - 1);

  insert into public.care_access_log (contact_id, viewed_on, user_id)
  values (p_id, v_today, v_owner)
  on conflict do nothing;

  return pg_catalog.jsonb_build_object(
    'sharedName', v_name,
    'following', pg_catalog.to_jsonb(v_following),
    -- The owner's calendar day. Their time zone itself is not sent: every date below is already theirs.
    'today', v_today,
    'episodes', case when private.shares_part(v_following, 'episodes') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'localDate', (e.started_at at time zone v_zone)::date,
        -- Whole minutes; null while the attack is open.
        'minutes', pg_catalog.floor(extract(epoch from (e.ended_at - e.started_at)) / 60)::integer,
        'intensity', e.intensity
      ) order by e.started_at desc, e.id)
      from public.episodes e
      where e.user_id = v_owner and e.started_at >= pg_catalog.now() - interval '90 days'
    ), '[]'::jsonb) end,
    'medications', case when private.shares_part(v_following, 'medications') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name', m.name,
        'doseDaysThisMonth', (
          select pg_catalog.count(distinct (d.taken_at at time zone v_zone)::date)
          from public.doses d
          where d.medication_id = m.id and d.user_id = v_owner and (d.taken_at at time zone v_zone)::date >= v_month
        )
      ) order by m.name, m.id)
      from public.medications m
      where m.user_id = v_owner and m.archived_at is null
    ), '[]'::jsonb) end,
    'checkins', case when private.shares_part(v_following, 'checkins') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'localDate', c.local_date, 'sleepBand', c.sleep_band, 'stress', c.stress
      ) order by c.local_date)
      from public.checkins c
      where c.user_id = v_owner and c.local_date > v_today - 14 and c.local_date <= v_today
    ), '[]'::jsonb) end,
    'habitDays', case when private.shares_part(v_following, 'habitDays') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'localDate', h.local_date, 'activityMinutes', h.activity_minutes, 'vigorous', h.vigorous,
        'social', h.social, 'mental', h.mental
      ) order by h.local_date)
      from public.habit_days h
      where h.user_id = v_owner and h.local_date >= v_monday and h.local_date <= v_today
    ), '[]'::jsonb) end
  );
end;
$$;

revoke execute on function
  public.invite_contact(text, text, text, public.app_language),
  public.accept_invite(text, text, public.app_language),
  public.end_contact(uuid),
  public.shared_with_me(),
  public.shared_record(uuid)
from public, anon;
grant execute on function
  public.invite_contact(text, text, text, public.app_language),
  public.accept_invite(text, text, public.app_language),
  public.end_contact(uuid),
  public.shared_with_me(),
  public.shared_record(uuid)
to authenticated;

-- The hourly prune also drops grants that ended, and the access log, after 90 days.
create or replace function public.prune_expired_caches()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The functions read a forecast for 3 hours at most.
  delete from public.weather_cache
  where fetched_at < pg_catalog.now() - interval '2 days';

  -- pg_cron never deletes run history; Nimbo's jobs keep a week of it.
  delete from cron.job_run_details d
  using cron.job j
  where j.jobid = d.jobid
    and j.jobname in ('prune-expired-caches', 'monitor')
    and coalesce(d.end_time, d.start_time) < pg_catalog.now() - interval '7 days';

  delete from public.push_claims
  where expires_at < pg_catalog.now();

  -- push-claim's limits look back one hour.
  delete from public.push_claim_starts
  where started_at < pg_catalog.now() - interval '1 hour';

  -- A signal that still holds is recomputed every hour, so a row 30 days stale is a key that cannot come back (its date,
  -- month, attack or stage has passed). The exception is each user's newest pushed quiet stretch: it keeps quiet:never
  -- from pushing that stretch again once its last check-in leaves the records' window.
  delete from public.signals s
  where s.computed_at < pg_catalog.now() - interval '30 days'
    and not (
      s.kind = 'quiet_tracker'
      and s.pushed_at is not null
      and not exists (
        select 1 from public.signals newer
        where newer.user_id = s.user_id and newer.kind = 'quiet_tracker' and newer.pushed_at > s.pushed_at
      )
    );

  -- A receipt is read within 24 hours or not at all.
  delete from public.push_tickets
  where created_at < pg_catalog.now() - interval '2 days';

  -- A quota counts one day (the user's local day, within a day of UTC); a month of counts is all the export shows.
  delete from public.usage_counters
  where day < (pg_catalog.now() at time zone 'utc')::date - 30;

  -- A grant that ended (revoked, left, cancelled, or an invitation never used) is history the owner sees for 90 days.
  delete from public.care_contacts
  where coalesce(ended_at, case when status = 'invited' then code_expires_at end) < pg_catalog.now() - interval '90 days';

  delete from public.care_access_log
  where viewed_on < (pg_catalog.now() at time zone 'utc')::date - 90;
end;
$$;

comment on function public.prune_expired_caches() is
  'Deletes cache rows past their lifetime, expired push claims, claim starts over an hour old, signals 30 days stale '
  '(but each user''s newest pushed quiet stretch), push tickets over 2 days old, usage counters over 30 days old, a '
  'week-old run history of Nimbo''s jobs, and trusted-contact grants ended over 90 days ago with access-log rows of the '
  'same age. Run hourly by the pg_cron job prune-expired-caches; no client grants.';
