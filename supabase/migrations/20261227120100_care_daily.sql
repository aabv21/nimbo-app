-- The daily sheet: a writer fills one sheet a day in the owner's care record, through save_care_day, and every contact
-- whose grant covers the daily part reads the sheets inside shared_record. No policy admits a contact
-- (docs/database.md#the-daily-sheet).

-- The texts that name the daily sheet, the medication list and what was given: the terms, because what Nimbo collects
-- and what a contact receives grow, and the two share texts. A grant keeps what its own text covered (private.part_since).
insert into public.consent_texts (kind, version, published_at)
values ('terms', '2026-12-27', '2026-12-27'), ('share', '2026-12-27', '2026-12-27'), ('share_member', '2026-12-27', '2026-12-27');

-- The daily part came with the third share text. Versions are ISO dates, so they compare as text.
create or replace function private.part_since(p_part text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_part when 'daily' then '2026-12-27' when 'moments' then '2026-12-12' else '2026-12-11' end;
$$;

create or replace function private.shares_part(p_following text[], p_part text)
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
    when 'moments' then 'care_record' = any (p_following)
    when 'daily' then 'care_record' = any (p_following)
    else false
  end;
$$;

create or replace function private.shared_ids(p_following text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.array_agg(f order by o), '{}'::text[])
  from pg_catalog.unnest(p_following) with ordinality as u (f, o)
  where private.shares_part(array[f], 'episodes') or private.shares_part(array[f], 'medications') or private.shares_part(array[f], 'checkins')
     or private.shares_part(array[f], 'habitDays') or private.shares_part(array[f], 'moments') or private.shares_part(array[f], 'daily');
$$;

-- The care record's catalogs gain the sheet's: sleep, and the one eating and drinking share
-- (scripts/__tests__/schema-parity.test.ts ties them to the pack).
create or replace function public.care_keys(p_catalog text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_catalog
    when 'kinds' then array['restlessness', 'anger', 'repeated_questions', 'walking_off', 'refusing_help', 'seeing_hearing', 'awake_at_night', 'evening_confusion', 'other']::text[]
    when 'before' then array['tired', 'hungry_thirsty', 'pain', 'toilet', 'noise_people', 'routine_change', 'left_alone', 'being_helped', 'getting_dark', 'nothing_noticed']::text[]
    when 'helped' then array['calm_voice', 'music', 'walk', 'food_drink', 'toilet', 'rest', 'something_else', 'familiar', 'space', 'nothing']::text[]
    when 'day_parts' then array['morning', 'afternoon', 'evening', 'night']::text[]
    when 'lengths' then array['under_10', '10_30', '30_60', 'over_60']::text[]
    when 'sleep' then array['well', 'woke_often', 'hardly_slept']::text[]
    when 'intake' then array['well', 'little', 'almost_nothing']::text[]
  end;
$$;

-- Whether the member of a grant can fill the daily part now: care_writing's rule, against the text that brought it. One
-- rule for the functions that write it and for what shared_record tells the phone.
create function private.daily_writing(p_role text, p_owner_version text, p_member_version text, p_following text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    -- Anything missing reads as no: the rule does not lean on the table's checks to keep a null out.
    when coalesce(p_role = 'writer' and p_owner_version >= private.part_since('daily') and private.shares_part(p_following, 'daily'), false) is not true
      or p_member_version is null then 'no'
    when p_member_version < private.part_since('daily') then 'consent'
    else 'yes'
  end;
$$;

revoke execute on function private.daily_writing(text, text, text, text[]) from public, anon, authenticated;

-- One sheet a day in the owner's record, shared work of the contacts who can write: the last save's author is kept.
create table public.care_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The owner's calendar day: never an instant.
  local_date date not null,
  -- The grant that saved it last; gone with the grant, while the label stays.
  author_contact_id uuid references public.care_contacts (id) on delete set null,
  author_label text not null check (pg_catalog.char_length(author_label) between 1 and 40),
  sleep text check (sleep = any (public.care_keys('sleep'))),
  ate text check (ate = any (public.care_keys('intake'))),
  drank text check (drank = any (public.care_keys('intake'))),
  pain boolean,
  fell boolean,
  hit_head boolean,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, local_date),
  constraint care_days_head_needs_fall check (hit_head is null or fell is true),
  constraint care_days_has_answer check (pg_catalog.num_nonnulls(sleep, ate, drank, pain, fell) >= 1)
);

comment on table public.care_days is
  'The daily sheets of a user''s care record, written only by save_care_day and deleted only by it, remove_care_day or a '
  'cascade. The owner reads their own rows; a contact reads them only inside shared_record.';

create index care_days_author_contact_id_idx on public.care_days (author_contact_id);

alter table public.care_days enable row level security;

create policy "care_days_select_own" on public.care_days
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The owner's screen and export: every column but the grant's id.
revoke all on public.care_days from anon, authenticated;
grant select (user_id, local_date, author_label, sleep, ate, drank, pain, fell, hit_head, updated_at) on public.care_days to authenticated;

-- The one way a contact fills a sheet. A key that is present sets that answer, a JSON null clears it, an absent key
-- leaves it, so a form opened before someone else saved cannot erase their answers. It answers instead of raising when
-- access is the reason: `saved`, `refused`, `limit`, or `closed` for a day past the days a writer can still change. A
-- malformed sheet raises.
create function public.save_care_day(p_id uuid, p_day jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_day date := (pg_catalog.now() at time zone 'utc')::date;
  v_owner uuid;
  v_label text;
  v_role text;
  v_owner_version text;
  v_member_version text;
  v_following text[];
  v_today date;
  v_date date;
  v_key text;
  v_sleep text;
  v_ate text;
  v_drank text;
  v_pain boolean;
  v_fell boolean;
  v_head boolean;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_day, array['local_date', 'sleep', 'ate', 'drank', 'pain', 'fell', 'hit_head']);

  -- One save at a time per writer, so the count below cannot be passed by two calls at once.
  perform 1 from public.profiles where user_id = v_user for update;
  if not exists (select 1 from public.profiles where user_id = v_user and onboarding_completed_at is not null) then
    return 'refused';
  end if;

  -- Shared with a waiting revocation or a lowered role: this reads the row as it is once that commits.
  select c.user_id, c.owner_label, c.role, c.owner_consent_version, c.member_consent_version
  into v_owner, v_label, v_role, v_owner_version, v_member_version
  from public.care_contacts c
  where c.id = p_id and c.member_id = v_user and c.status = 'active'
  for share;
  if v_owner is null then
    return 'refused';
  end if;

  select p.following, (pg_catalog.now() at time zone coalesce(p.timezone, 'UTC'))::date into v_following, v_today
  from public.profiles p where p.user_id = v_owner;
  if private.daily_writing(v_role, v_owner_version, v_member_version, v_following) <> 'yes' then
    return 'refused';
  end if;

  v_date := (p_day ->> 'local_date')::date;
  if v_date is null or v_date > v_today then
    raise exception 'not a day the sheet accepts' using errcode = '22023';
  end if;
  foreach v_key in array array['sleep', 'ate', 'drank'] loop
    if p_day ->> v_key is not null and (p_day ->> v_key) <> all (public.care_keys(case v_key when 'sleep' then 'sleep' else 'intake' end)) then
      raise exception 'not an answer the sheet accepts' using errcode = '22023';
    end if;
  end loop;
  foreach v_key in array array['pain', 'fell', 'hit_head'] loop
    if p_day ? v_key and pg_catalog.jsonb_typeof(p_day -> v_key) not in ('boolean', 'null') then
      raise exception 'not an answer the sheet accepts' using errcode = '22023';
    end if;
  end loop;
  -- The days a writer can still fill or correct: the pack's sheet.editDays (schema-parity.test.ts ties the two).
  if v_date <= v_today - 7 then
    return 'closed';
  end if;

  -- One sheet at a time per owner and day: the read below and the write are then one step for every writer.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('care_day:' || v_owner::text || ':' || v_date::text, 0));
  select d.sleep, d.ate, d.drank, d.pain, d.fell, d.hit_head into v_sleep, v_ate, v_drank, v_pain, v_fell, v_head
  from public.care_days d where d.user_id = v_owner and d.local_date = v_date;

  if p_day ? 'sleep' then v_sleep := p_day ->> 'sleep'; end if;
  if p_day ? 'ate' then v_ate := p_day ->> 'ate'; end if;
  if p_day ? 'drank' then v_drank := p_day ->> 'drank'; end if;
  if p_day ? 'pain' then v_pain := (p_day ->> 'pain')::boolean; end if;
  if p_day ? 'fell' then v_fell := (p_day ->> 'fell')::boolean; end if;
  if p_day ? 'hit_head' then v_head := (p_day ->> 'hit_head')::boolean; end if;
  -- The blow to the head belongs to a fall: sent without one it is malformed, and an earlier one goes with the fall.
  if v_fell is not true then
    if p_day ? 'hit_head' and (p_day ->> 'hit_head')::boolean is true then
      raise exception 'a blow to the head needs a fall' using errcode = '22023';
    end if;
    v_head := null;
  end if;

  -- The limit is DAILY_LIMITS.care_entry in supabase/functions/_shared/quota.ts (schema-parity.test.ts ties the two).
  if not public.consume_quota(v_user, 'care_entry', 200, v_day) then
    return 'limit';
  end if;

  if pg_catalog.num_nonnulls(v_sleep, v_ate, v_drank, v_pain, v_fell) = 0 then
    delete from public.care_days d where d.user_id = v_owner and d.local_date = v_date;
    return 'saved';
  end if;
  insert into public.care_days (user_id, local_date, author_contact_id, author_label, sleep, ate, drank, pain, fell, hit_head)
  values (v_owner, v_date, p_id, v_label, v_sleep, v_ate, v_drank, v_pain, v_fell, v_head)
  on conflict (user_id, local_date) do update
  set author_contact_id = excluded.author_contact_id, author_label = excluded.author_label, sleep = excluded.sleep, ate = excluded.ate,
      drank = excluded.drank, pain = excluded.pain, fell = excluded.fell, hit_head = excluded.hit_head, updated_at = pg_catalog.now();
  return 'saved';
end;
$$;

-- The owner removes any day's sheet of their record, calling without a grant; a writer removes one through their grant
-- while the day is one they can still change. True when a sheet was removed.
create function public.remove_care_day(p_local_date date, p_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_role text;
  v_owner_version text;
  v_member_version text;
  v_following text[];
  v_today date;
  v_removed date;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_id is null then
    -- The caller's own record, while they keep one. The lock is save_care_day's: a save in flight on this day finishes
    -- first, so a sheet removed is not written back from what that save had read.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('care_day:' || v_user::text || ':' || p_local_date::text, 0));
    delete from public.care_days d
    where d.user_id = v_user and d.local_date = p_local_date
      and exists (select 1 from public.profiles p where p.user_id = v_user and private.shares_part(p.following, 'daily'))
    returning d.local_date into v_removed;
    return v_removed is not null;
  end if;

  select c.user_id, c.role, c.owner_consent_version, c.member_consent_version into v_owner, v_role, v_owner_version, v_member_version
  from public.care_contacts c
  where c.id = p_id and c.member_id = v_user and c.status = 'active'
  for share;
  if v_owner is null then
    return false;
  end if;
  select p.following, (pg_catalog.now() at time zone coalesce(p.timezone, 'UTC'))::date into v_following, v_today
  from public.profiles p where p.user_id = v_owner;
  if private.daily_writing(v_role, v_owner_version, v_member_version, v_following) <> 'yes' or p_local_date is null
    or p_local_date > v_today or p_local_date <= v_today - 7 then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('care_day:' || v_owner::text || ':' || p_local_date::text, 0));
  delete from public.care_days d where d.user_id = v_owner and d.local_date = p_local_date returning d.local_date into v_removed;
  return v_removed is not null;
end;
$$;

revoke execute on function public.save_care_day(uuid, jsonb), public.remove_care_day(date, uuid) from public, anon;
grant execute on function public.save_care_day(uuid, jsonb), public.remove_care_day(date, uuid) to authenticated;

-- The summary gains whether its member can fill the daily part now, and the sheets: sent only while the owner follows
-- the care record and the grant's text covers them.
create or replace function private.shared_record_all(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_role text;
  v_owner_version text;
  v_member_version text;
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
  returning c.user_id, c.role, c.owner_consent_version, c.member_consent_version into v_owner, v_role, v_owner_version, v_member_version;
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
    'role', v_role,
    'writing', private.care_writing(v_role, v_owner_version, v_member_version, v_following),
    'dailyWriting', private.daily_writing(v_role, v_owner_version, v_member_version, v_following),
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
    ), '[]'::jsonb) end,
    'moments', case when private.shares_part(v_following, 'moments') and v_owner_version >= private.part_since('moments') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'localDate', m.local_date, 'dayPart', m.day_part, 'kinds', m.kinds, 'distress', m.distress,
        'before', m.before, 'helped', m.helped, 'length', m.length, 'note', m.note,
        'mine', m.author_contact_id is not distinct from p_id
      ) order by m.local_date desc, m.created_at desc, m.id)
      from public.care_moments m
      where m.user_id = v_owner and m.local_date > v_today - 90
    ), '[]'::jsonb) end,
    -- A day carries its date and its answers: who saved it is the owner's to see, never a contact's.
    'careDays', case when private.shares_part(v_following, 'daily') and v_owner_version >= private.part_since('daily') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'localDate', d.local_date, 'sleep', d.sleep, 'ate', d.ate, 'drank', d.drank, 'pain', d.pain, 'fell', d.fell, 'hitHead', d.hit_head
      ) order by d.local_date desc)
      from public.care_days d
      where d.user_id = v_owner and d.local_date > v_today - 90
    ), '[]'::jsonb) end
  );
end;
$$;
