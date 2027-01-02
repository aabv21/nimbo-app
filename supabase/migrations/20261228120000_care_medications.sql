-- The care record's medication list and what was given: the owner and a writer keep one list in the owner's record
-- through save_care_medication, a writer notes one answer per medicine, day and part of the day through log_care_dose,
-- and every contact whose grant covers the daily part reads both inside shared_record. No policy admits a contact
-- (docs/database.md#the-care-records-medications). The list is a record of what people wrote: nothing here reads a
-- schedule, and migraine's medications and doses are other tables with other rules.

-- The care record's catalogs gain the answers for a dose (scripts/__tests__/schema-parity.test.ts ties them to the pack).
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
    when 'dose_status' then array['given', 'not_given', 'refused']::text[]
  end;
$$;

-- The list: one row per medicine, kept by the owner and by the contacts who can write. The last save's author is kept.
create table public.care_medications (
  -- Made by the phone, so a save that is sent twice is one entry.
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The grant that saved it last; gone with the grant, while the label stays. Both are null when the owner saved it.
  author_contact_id uuid references public.care_contacts (id) on delete set null,
  author_label text check (pg_catalog.char_length(author_label) between 1 and 40),
  -- One line of text: trimmed, with no tab, line break or other control character in it.
  name text not null check (pg_catalog.char_length(name) between 1 and 60 and name = pg_catalog.btrim(name) and name !~ '[[:cntrl:]]'),
  -- As it is written on the prescription. A record, never an instruction.
  dose_text text check (pg_catalog.char_length(dose_text) between 1 and 60 and dose_text = pg_catalog.btrim(dose_text) and dose_text !~ '[[:cntrl:]]'),
  -- YYYY-MM from 1900 on: a month, never a day.
  since_month text check (since_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' and since_month >= '1900-01'),
  -- The owner's calendar day it was retired; null while it is on the list.
  retired_on date,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

comment on table public.care_medications is
  'The medication list of a user''s care record, written only by save_care_medication and deleted only by '
  'remove_care_medication or a cascade. The owner reads their own rows; a contact reads them only inside shared_record.';

create index care_medications_user_id_idx on public.care_medications (user_id);
create index care_medications_author_contact_id_idx on public.care_medications (author_contact_id);

alter table public.care_medications enable row level security;

create policy "care_medications_select_own" on public.care_medications
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The owner's screen and export: every column but the grant's id.
revoke all on public.care_medications from anon, authenticated;
grant select (id, user_id, author_label, name, dose_text, since_month, retired_on, created_at, updated_at) on public.care_medications to authenticated;

-- What was given: one answer per medicine, day and part of the day. A later save replaces it.
-- ponytail: a medicine given twice in one part of a day has one answer; a count per slot is the upgrade if a family needs it.
create table public.care_doses (
  medication_id uuid not null references public.care_medications (id) on delete cascade,
  -- The owner's calendar day: never an instant.
  local_date date not null,
  day_part text not null check (day_part = any (public.care_keys('day_parts'))),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status = any (public.care_keys('dose_status'))),
  -- The grant that saved it last; gone with the grant, while the label stays.
  author_contact_id uuid references public.care_contacts (id) on delete set null,
  author_label text not null check (pg_catalog.char_length(author_label) between 1 and 40),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (medication_id, local_date, day_part)
);

comment on table public.care_doses is
  'What was noted for each medicine of a user''s care record, written only by log_care_dose and deleted only by '
  'remove_care_dose or a cascade. The owner reads their own rows; a contact reads them only inside shared_record.';

create index care_doses_user_id_local_date_idx on public.care_doses (user_id, local_date desc);
create index care_doses_author_contact_id_idx on public.care_doses (author_contact_id);

alter table public.care_doses enable row level security;

create policy "care_doses_select_own" on public.care_doses
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.care_doses from anon, authenticated;
grant select (medication_id, local_date, day_part, user_id, status, author_label, updated_at) on public.care_doses to authenticated;

-- The one way the list changes: the owner calls without a grant, a writer with theirs. It adds or replaces one entry by
-- the id the phone made; a save that does not say `retired` leaves the entry on the list or off it, as it was, so a form
-- opened before someone retired the entry does not put it back. It answers instead of raising when access is the reason:
-- `saved`, `refused` (an id that belongs to another record included, which is never touched), `limit`, or `full` when the
-- list already holds its thirty entries not retired, or the record its two hundred entries in all. A malformed entry raises.
create function public.save_care_medication(p_medication jsonb, p_id uuid default null)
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
  v_entry uuid;
  v_name text;
  v_dose text;
  v_since text;
  v_retired boolean;
  v_holder uuid;
  v_retired_on date;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_medication, array['id', 'name', 'dose_text', 'since_month', 'retired']);

  -- One save at a time per caller, so the count below cannot be passed by two calls at once.
  perform 1 from public.profiles where user_id = v_user for update;
  if not exists (select 1 from public.profiles where user_id = v_user and onboarding_completed_at is not null) then
    return 'refused';
  end if;

  if p_id is null then
    v_owner := v_user;
  else
    -- Shared with a waiting revocation or a lowered role: this reads the row as it is once that commits.
    select c.user_id, c.owner_label, c.role, c.owner_consent_version, c.member_consent_version
    into v_owner, v_label, v_role, v_owner_version, v_member_version
    from public.care_contacts c
    where c.id = p_id and c.member_id = v_user and c.status = 'active'
    for share;
    if v_owner is null then
      return 'refused';
    end if;
  end if;

  select p.following, (pg_catalog.now() at time zone coalesce(p.timezone, 'UTC'))::date into v_following, v_today
  from public.profiles p where p.user_id = v_owner;
  if p_id is null then
    -- The caller's own record, while they keep one.
    if private.shares_part(v_following, 'daily') is not true then
      return 'refused';
    end if;
  elsif private.daily_writing(v_role, v_owner_version, v_member_version, v_following) <> 'yes' then
    return 'refused';
  end if;

  v_entry := (p_medication ->> 'id')::uuid;
  v_name := p_medication ->> 'name';
  v_dose := p_medication ->> 'dose_text';
  v_since := p_medication ->> 'since_month';
  -- The lengths are the pack's medications.nameMax and doseTextMax (schema-parity.test.ts ties them).
  if v_entry is null or v_name is null or pg_catalog.char_length(v_name) not between 1 and 60 or v_name <> pg_catalog.btrim(v_name)
    or pg_catalog.char_length(v_dose) not between 1 and 60 or v_dose <> pg_catalog.btrim(v_dose)
    or v_name ~ '[[:cntrl:]]' or v_dose ~ '[[:cntrl:]]'
    or v_since !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or v_since < '1900-01' or v_since > pg_catalog.to_char(v_today, 'YYYY-MM')
    or (p_medication ? 'retired' and pg_catalog.jsonb_typeof(p_medication -> 'retired') <> 'boolean') then
    raise exception 'not an entry the list accepts' using errcode = '22023';
  end if;

  -- One change to a list at a time: the look and the count below and the write are then one step for everyone who keeps it.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('care_meds:' || v_owner::text, 0));
  select m.user_id, m.retired_on into v_holder, v_retired_on from public.care_medications m where m.id = v_entry;
  if v_holder is not null and v_holder <> v_owner then
    return 'refused';
  end if;
  -- A save that does not say leaves the entry where it is; a new one starts on the list.
  v_retired := coalesce((p_medication ->> 'retired')::boolean, v_retired_on is not null);
  -- An entry coming onto the list, new or put back: the pack's medications.listMax.
  if not v_retired and (v_holder is null or v_retired_on is not null)
    and (select pg_catalog.count(*) from public.care_medications m where m.user_id = v_owner and m.retired_on is null) >= 30 then
    return 'full';
  end if;
  -- A new entry of any kind: the pack's medications.keptMax, so the retired ones a record keeps have an end too.
  if v_holder is null and (select pg_catalog.count(*) from public.care_medications m where m.user_id = v_owner) >= 200 then
    return 'full';
  end if;

  -- The limit is DAILY_LIMITS.care_entry in supabase/functions/_shared/quota.ts (schema-parity.test.ts ties the two).
  if not public.consume_quota(v_user, 'care_entry', 200, v_day) then
    return 'limit';
  end if;

  -- Retiring stamps the owner's day once; putting the entry back clears it.
  insert into public.care_medications as m (id, user_id, author_contact_id, author_label, name, dose_text, since_month, retired_on)
  values (v_entry, v_owner, p_id, v_label, v_name, v_dose, v_since, case when v_retired then coalesce(v_retired_on, v_today) end)
  on conflict (id) do update
  set author_contact_id = excluded.author_contact_id, author_label = excluded.author_label, name = excluded.name, dose_text = excluded.dose_text,
      since_month = excluded.since_month, retired_on = excluded.retired_on, updated_at = pg_catalog.now()
  where m.user_id = excluded.user_id;
  -- The same id made in another record between the look and the write: that row was not touched.
  if not found then
    return 'refused';
  end if;
  return 'saved';
end;
$$;

-- Only the owner deletes an entry, with everything noted for it. True when one was deleted.
create function public.remove_care_medication(p_medication_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_removed uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- The caller's own record, while they keep one.
  delete from public.care_medications m
  where m.id = p_medication_id and m.user_id = v_user
    and exists (select 1 from public.profiles p where p.user_id = v_user and private.shares_part(p.following, 'daily'))
  returning m.id into v_removed;
  return v_removed is not null;
end;
$$;

-- The one way a contact notes whether a medicine was given: one answer per medicine, day and part of the day, replaced by
-- a later save. It answers instead of raising when access is the reason: `saved`, `refused`, `limit`, or `closed` for a
-- day past the days a writer can still change and for an entry that is retired, gone or not of this record. A malformed
-- answer raises.
create function public.log_care_dose(p_id uuid, p_dose jsonb)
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
  v_entry uuid;
  v_date date;
  v_part text;
  v_status text;
  v_holder uuid;
  v_retired_on date;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_dose, array['medication_id', 'local_date', 'day_part', 'status']);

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

  v_entry := (p_dose ->> 'medication_id')::uuid;
  v_date := (p_dose ->> 'local_date')::date;
  v_part := p_dose ->> 'day_part';
  v_status := p_dose ->> 'status';
  if v_entry is null or v_date is null or v_date > v_today
    or v_part is null or v_part <> all (public.care_keys('day_parts'))
    or v_status is null or v_status <> all (public.care_keys('dose_status')) then
    raise exception 'not an answer the list accepts' using errcode = '22023';
  end if;
  -- The days a writer can still note or correct: the pack's sheet.editDays (schema-parity.test.ts ties the two).
  if v_date <= v_today - 7 then
    return 'closed';
  end if;

  -- Shared with a waiting retirement or deletion of the entry: this reads it as it is once that commits, so a tap on a
  -- list that changed under an open form writes nothing.
  select m.user_id, m.retired_on into v_holder, v_retired_on
  from public.care_medications m
  where m.id = v_entry and m.user_id = v_owner
  for share;
  if v_holder is null or v_retired_on is not null then
    return 'closed';
  end if;

  -- The limit is DAILY_LIMITS.care_entry in supabase/functions/_shared/quota.ts (schema-parity.test.ts ties the two).
  if not public.consume_quota(v_user, 'care_entry', 200, v_day) then
    return 'limit';
  end if;

  insert into public.care_doses (medication_id, local_date, day_part, user_id, status, author_contact_id, author_label)
  values (v_entry, v_date, v_part, v_owner, v_status, p_id, v_label)
  on conflict (medication_id, local_date, day_part) do update
  set status = excluded.status, author_contact_id = excluded.author_contact_id, author_label = excluded.author_label, updated_at = pg_catalog.now();
  return 'saved';
end;
$$;

-- The owner removes any answer of their record, calling without a grant; a writer removes one through their grant while
-- the day is one they can still change. True when an answer was removed.
create function public.remove_care_dose(p_medication_id uuid, p_local_date date, p_day_part text, p_id uuid default null)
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
    -- The caller's own record, while they keep one.
    delete from public.care_doses d
    where d.medication_id = p_medication_id and d.local_date = p_local_date and d.day_part = p_day_part and d.user_id = v_user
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
  delete from public.care_doses d
  where d.medication_id = p_medication_id and d.local_date = p_local_date and d.day_part = p_day_part and d.user_id = v_owner
  returning d.local_date into v_removed;
  return v_removed is not null;
end;
$$;

revoke execute on function public.save_care_medication(jsonb, uuid), public.remove_care_medication(uuid), public.log_care_dose(uuid, jsonb),
  public.remove_care_dose(uuid, date, text, uuid) from public, anon;
grant execute on function public.save_care_medication(jsonb, uuid), public.remove_care_medication(uuid), public.log_care_dose(uuid, jsonb),
  public.remove_care_dose(uuid, date, text, uuid) to authenticated;

-- The summary gains the care record's medication list and the answers noted for it: sent only while the owner follows
-- the care record and the grant's text covers the daily part.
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
    ), '[]'::jsonb) end,
    -- Every entry, the retired ones included: an answer in the window may be for one. The entry's own id is the one id
    -- a contact gets here, to note a dose or edit the entry; who saved it is the owner's to see.
    'careMedications', case when private.shares_part(v_following, 'daily') and v_owner_version >= private.part_since('daily') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'name', m.name, 'doseText', m.dose_text, 'sinceMonth', m.since_month, 'retiredOn', m.retired_on
      ) order by m.name, m.id)
      from public.care_medications m
      where m.user_id = v_owner
    ), '[]'::jsonb) end,
    -- ponytail: the whole window on each read, about 10,800 small rows for a full list answered four times a day;
    -- counts per entry for the older days are the upgrade if a read gets slow.
    'careDoses', case when private.shares_part(v_following, 'daily') and v_owner_version >= private.part_since('daily') then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'medicationId', s.medication_id, 'localDate', s.local_date, 'dayPart', s.day_part, 'status', s.status
      ) order by s.local_date desc, s.day_part, s.medication_id)
      from public.care_doses s
      where s.user_id = v_owner and s.local_date > v_today - 90
    ), '[]'::jsonb) end
  );
end;
$$;
