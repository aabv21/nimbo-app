-- The care record: a trusted contact the owner makes a writer logs difficult moments in the owner's record. Writing goes
-- through log_moment as reading goes through shared_record; no policy admits a contact
-- (docs/database.md#the-care-log).

-- A third thing to follow.
alter table public.profiles
  drop constraint profiles_following_check,
  add constraint profiles_following_check check (following <@ array['migraine', 'brain_health', 'care_record']::text[] and pg_catalog.cardinality(following) <= 3);

-- The share texts that name the care log and writing. A grant keeps what its own text covered (private.part_since).
insert into public.consent_texts (kind, version, published_at)
values ('share', '2026-12-12', '2026-12-12'), ('share_member', '2026-12-12', '2026-12-12');

comment on table public.consent_events is
  'Append-only consent history, written only by the consent functions: accept_terms, set_ai_consent, invite_contact, '
  'accept_invite, end_contact, set_contact_role and accept_writing.';

-- What a contact may do. Set at the invitation or by set_contact_role, never by a client write.
alter table public.care_contacts
  add column role text not null default 'viewer' check (role in ('viewer', 'writer'));

comment on column public.care_contacts.role is 'viewer reads the summary; writer also logs moments, once both texts cover writing.';

grant select (role) on public.care_contacts to authenticated;

-- The share text each part of the summary came with: a grant gets a part when its owner agreed to that text or a later
-- one. Versions are ISO dates, so they compare as text.
create function private.part_since(p_part text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_part when 'moments' then '2026-12-12' else '2026-12-11' end;
$$;

revoke execute on function private.part_since(text) from public, anon, authenticated;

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
    else false
  end;
$$;

-- The care log's catalogs, the server's copy of the pack's (scripts/__tests__/schema-parity.test.ts ties the two).
create function public.care_keys(p_catalog text)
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
  end;
$$;

-- True when every value is in the catalog, none twice.
create function public.care_subset(p_values text[], p_catalog text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_values operator(pg_catalog.<@) public.care_keys(p_catalog)
    and pg_catalog.cardinality(p_values) = (select pg_catalog.count(distinct v) from pg_catalog.unnest(p_values) as v),
    false
  );
$$;

revoke execute on function public.care_keys(text), public.care_subset(text[], text) from public, anon, authenticated;
-- Both live in `public` because care_moments checks its catalog columns with them, and a check runs as the role that
-- writes: log_moment's owner, or the service role, which cannot reach the `private` schema. No client may call either.
grant execute on function public.care_keys(text), public.care_subset(text[], text) to service_role;

-- Whether the member of a grant can write now: `no`, `consent` (a writer who has not agreed to the text about writing)
-- or `yes`. One rule for log_moment and for what shared_record tells the phone.
create function private.care_writing(p_role text, p_owner_version text, p_member_version text, p_following text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    -- Anything missing reads as no: the rule does not lean on the table's checks to keep a null out.
    when coalesce(p_role = 'writer' and p_owner_version >= private.part_since('moments') and private.shares_part(p_following, 'moments'), false) is not true
      or p_member_version is null then 'no'
    when p_member_version < private.part_since('moments') then 'consent'
    else 'yes'
  end;
$$;

revoke execute on function private.care_writing(text, text, text, text[]) from public, anon, authenticated;

-- A difficult moment in the owner's record, written by a contact. `user_id` is the owner. The id is made by the writer's
-- phone, so a save sent twice is one row.
create table public.care_moments (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The grant that wrote it; gone with the grant, while the label stays.
  author_contact_id uuid references public.care_contacts (id) on delete set null,
  author_label text not null check (pg_catalog.char_length(author_label) between 1 and 40),
  -- The owner's calendar day and a part of it: never an instant.
  local_date date not null,
  day_part text not null check (day_part = any (public.care_keys('day_parts'))),
  kinds text[] not null check (pg_catalog.cardinality(kinds) between 1 and 3 and public.care_subset(kinds, 'kinds')),
  -- As seen in the person: a little, quite a lot, a lot.
  distress smallint not null check (distress between 1 and 3),
  before text[] not null default '{}' check (public.care_subset(before, 'before')),
  helped text[] not null default '{}' check (public.care_subset(helped, 'helped')),
  length text check (length = any (public.care_keys('lengths'))),
  note text check (pg_catalog.char_length(note) between 1 and 280 and note = pg_catalog.btrim(note)),
  created_at timestamptz not null default pg_catalog.now()
);

comment on table public.care_moments is
  'Difficult moments in a user''s care record, written only by log_moment and deleted only by remove_moment or a cascade. '
  'The owner reads their own rows; a contact reads them only inside shared_record.';

create index care_moments_user_id_idx on public.care_moments (user_id, local_date desc);
create index care_moments_author_contact_id_idx on public.care_moments (author_contact_id);

alter table public.care_moments enable row level security;

create policy "care_moments_select_own" on public.care_moments
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The owner's log and export: every column but the grant's id.
revoke all on public.care_moments from anon, authenticated;
grant select (id, user_id, author_label, local_date, day_part, kinds, distress, before, helped, length, note, created_at)
  on public.care_moments to authenticated;

-- The invitation gains the role. A writer needs the text that says so.
drop function public.invite_contact(text, text, text, public.app_language);

create function public.invite_contact(p_label text, p_shared_name text, p_version text, p_locale public.app_language, p_role text default 'viewer')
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
  if p_role is null or p_role not in ('viewer', 'writer') or (p_role = 'writer' and p_version < private.part_since('moments')) then
    raise exception 'a role this share version covers is required' using errcode = '22023';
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
      insert into public.care_contacts (user_id, owner_label, code_hash, code_expires_at, owner_consent_version, owner_locale, role)
      values (
        v_user, pg_catalog.btrim(p_label), pg_catalog.encode(extensions.digest(v_code, 'sha256'), 'hex'), v_expires,
        p_version, p_locale, p_role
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

-- The owner sets what a contact can do, agreeing to the share text for that contact: the way an earlier grant gains the
-- care log, and the way a writer is made or lowered. A grant never goes back to an earlier text.
create function public.set_contact_role(p_id uuid, p_role text, p_version text, p_locale public.app_language)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_current text;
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
  if p_role is null or p_role not in ('viewer', 'writer') or (p_role = 'writer' and p_version < private.part_since('moments')) then
    raise exception 'a role this share version covers is required' using errcode = '22023';
  end if;

  select owner_consent_version into v_current from public.care_contacts
  where id = p_id and user_id = v_user and status in ('invited', 'active')
  for update;
  if not found then
    raise exception 'contact not found' using errcode = 'P0002';
  end if;
  if p_version < v_current then
    raise exception 'a grant keeps the newest text it had' using errcode = '22023';
  end if;

  update public.care_contacts set role = p_role, owner_consent_version = p_version, owner_locale = p_locale where id = p_id;
  insert into public.consent_events (user_id, kind, version, locale, granted)
  values (v_user, 'share', p_version, p_locale, true);
end;
$$;

-- The contact agrees to the text that says what writing means; asked once, before the first moment.
create function public.accept_writing(p_id uuid, p_version text, p_locale public.app_language)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_current text;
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

  select member_consent_version into v_current from public.care_contacts
  where id = p_id and member_id = v_user and status = 'active'
  for update;
  if not found then
    raise exception 'contact not found' using errcode = 'P0002';
  end if;
  if p_version < v_current then
    raise exception 'a grant keeps the newest text it had' using errcode = '22023';
  end if;

  update public.care_contacts set member_consent_version = p_version, member_locale = p_locale where id = p_id;
  insert into public.consent_events (user_id, kind, version, locale, granted)
  values (v_user, 'share_member', p_version, p_locale, true);
end;
$$;

-- The one way a contact writes in another person's record. It answers instead of raising when access is the reason, so
-- the phone can say so: `saved`, `refused` (no such grant, not a writer, a text that does not cover writing, the owner
-- no longer follows the care record) or `limit`. A malformed moment raises.
create function public.log_moment(p_id uuid, p_moment jsonb)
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
  v_moment_id uuid;
  v_date date;
  v_part text;
  v_kinds text[];
  v_distress smallint;
  v_before text[];
  v_helped text[];
  v_length text;
  v_note text;
  v_existing uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_moment, array['id', 'local_date', 'day_part', 'kinds', 'distress', 'before', 'helped', 'length', 'note']);

  -- One save at a time per writer: a moment sent twice together is then one row and one unit, not an error.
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
  if private.care_writing(v_role, v_owner_version, v_member_version, v_following) <> 'yes' then
    return 'refused';
  end if;

  v_moment_id := (p_moment ->> 'id')::uuid;
  v_date := (p_moment ->> 'local_date')::date;
  v_part := p_moment ->> 'day_part';
  v_distress := (p_moment ->> 'distress')::smallint;
  v_kinds := array(select pg_catalog.jsonb_array_elements_text(coalesce(p_moment -> 'kinds', '[]'::jsonb)));
  v_before := array(select pg_catalog.jsonb_array_elements_text(coalesce(p_moment -> 'before', '[]'::jsonb)));
  v_helped := array(select pg_catalog.jsonb_array_elements_text(coalesce(p_moment -> 'helped', '[]'::jsonb)));
  v_length := p_moment ->> 'length';
  v_note := nullif(pg_catalog.btrim(coalesce(p_moment ->> 'note', '')), '');

  if v_moment_id is null or v_date is null or v_part is null or v_distress is null
    -- The owner's calendar: not after their today, not older than the window the log shows.
    or v_date > v_today or v_date <= v_today - 90
    or v_part <> all (public.care_keys('day_parts'))
    or pg_catalog.cardinality(v_kinds) not between 1 and 3 or not public.care_subset(v_kinds, 'kinds')
    or v_distress not between 1 and 3
    or not public.care_subset(v_before, 'before') or not public.care_subset(v_helped, 'helped')
    or (v_length is not null and v_length <> all (public.care_keys('lengths')))
    or pg_catalog.char_length(v_note) > 280 then
    raise exception 'not a moment the care log accepts' using errcode = '22023';
  end if;

  -- Sent again after a lost answer: the same grant's moment is already saved. Another grant's id is refused and never
  -- touched; only a caller who can write gets this far, and learns no more than that the id is taken.
  select m.author_contact_id into v_existing from public.care_moments m where m.id = v_moment_id;
  if found then
    return case when v_existing = p_id then 'saved' else 'refused' end;
  end if;

  -- The limit is DAILY_LIMITS.care_moment in supabase/functions/_shared/quota.ts (schema-parity.test.ts ties the two).
  if not public.consume_quota(v_user, 'care_moment', 30, v_day) then
    return 'limit';
  end if;

  insert into public.care_moments (id, user_id, author_contact_id, author_label, local_date, day_part, kinds, distress, before, helped, length, note)
  values (v_moment_id, v_owner, p_id, v_label, v_date, v_part, v_kinds, v_distress, v_before, v_helped, v_length, v_note);
  return 'saved';
end;
$$;

-- The owner removes any moment of their record; its author removes their own while their grant is active.
create function public.remove_moment(p_moment_id uuid)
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
  delete from public.care_moments m
  where m.id = p_moment_id
    and (
      m.user_id = v_user
      or exists (select 1 from public.care_contacts c where c.id = m.author_contact_id and c.member_id = v_user and c.status = 'active')
    )
  returning m.id into v_removed;
  return v_removed is not null;
end;
$$;

-- The summary gains the grant's role, whether its member can write now, and the moments: sent only while the owner
-- follows the care record and the grant's text covers them. A moment carries its own id, so its author can remove it,
-- and nothing else that names anyone.
create or replace function public.shared_record(p_id uuid)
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
    ), '[]'::jsonb) end
  );
end;
$$;

revoke execute on function
  public.invite_contact(text, text, text, public.app_language, text),
  public.set_contact_role(uuid, text, text, public.app_language),
  public.accept_writing(uuid, text, public.app_language),
  public.log_moment(uuid, jsonb),
  public.remove_moment(uuid)
from public, anon;
grant execute on function
  public.invite_contact(text, text, text, public.app_language, text),
  public.set_contact_role(uuid, text, text, public.app_language),
  public.accept_writing(uuid, text, public.app_language),
  public.log_moment(uuid, jsonb),
  public.remove_moment(uuid)
to authenticated;
