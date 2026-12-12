-- Caring for someone: a fourth thing to follow, for the one who accompanies, and their weekly check. The check is the
-- caregiver's own health data, in their own account: nobody else reads it, a trusted contact of theirs included
-- (docs/database.md#caring-for-someone).

alter table public.profiles
  drop constraint profiles_following_check,
  add constraint profiles_following_check check (following <@ array['migraine', 'brain_health', 'care_record', 'caregiving']::text[] and pg_catalog.cardinality(following) <= 4);

-- One row per week, keyed by the week's Monday on the caregiver's calendar, as check-ins and habit days are keyed by
-- their day. Each answer is its place in the pack's list: 0 no, 1 sometimes, 2 often. No score is stored or computed.
create table public.carer_checks (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null check (extract(isodow from local_date) = 1),
  sleep smallint not null check (sleep between 0 and 2),
  own_time smallint not null check (own_time between 0 and 2),
  overwhelmed smallint not null check (overwhelmed between 0 and 2),
  health smallint not null check (health between 0 and 2),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, local_date)
);

comment on table public.carer_checks is
  'The weekly check of someone who accompanies another person: their own answers, written only by save_carer_check and '
  'read only by them.';

alter table public.carer_checks enable row level security;

create policy "carer_checks_select_own" on public.carer_checks
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.carer_checks from anon, authenticated;
grant select on public.carer_checks to authenticated;

-- A whole check each time: the four answers together. Its Monday has started somewhere: a time zone is at most a day
-- ahead of UTC, so it is no later than tomorrow's UTC date.
create function public.save_carer_check(p_local_date date, p_fields jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sleep smallint;
  v_own_time smallint;
  v_overwhelmed smallint;
  v_health smallint;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_fields, array['sleep', 'own_time', 'overwhelmed', 'health']);
  if p_local_date is null
    or extract(isodow from p_local_date) <> 1
    or p_local_date > (pg_catalog.now() at time zone 'utc')::date + 1
    or p_local_date < date '2000-01-01' then
    raise exception 'not the Monday of a week that has started' using errcode = '22023';
  end if;
  v_sleep := (p_fields ->> 'sleep')::smallint;
  v_own_time := (p_fields ->> 'own_time')::smallint;
  v_overwhelmed := (p_fields ->> 'overwhelmed')::smallint;
  v_health := (p_fields ->> 'health')::smallint;
  if v_sleep is null or v_own_time is null or v_overwhelmed is null or v_health is null
    or v_sleep not between 0 and 2 or v_own_time not between 0 and 2 or v_overwhelmed not between 0 and 2 or v_health not between 0 and 2 then
    raise exception 'a check is four answers from 0 to 2' using errcode = '22023';
  end if;

  insert into public.carer_checks (user_id, local_date, sleep, own_time, overwhelmed, health)
  values (v_user, p_local_date, v_sleep, v_own_time, v_overwhelmed, v_health)
  on conflict (user_id, local_date) do update
  set sleep = excluded.sleep, own_time = excluded.own_time, overwhelmed = excluded.overwhelmed, health = excluded.health,
      updated_at = pg_catalog.now();
end;
$$;

revoke execute on function public.save_carer_check(date, jsonb) from public, anon;
grant execute on function public.save_carer_check(date, jsonb) to authenticated;

-- A contact is told what the owner follows so the phone draws the owner's sections. Only what has a part to share is
-- named: that someone cares for another person is theirs alone, and no consent text shares it.
create function private.shared_ids(p_following text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.array_agg(f order by o), '{}'::text[])
  from pg_catalog.unnest(p_following) with ordinality as u (f, o)
  where private.shares_part(array[f], 'episodes') or private.shares_part(array[f], 'medications') or private.shares_part(array[f], 'checkins')
     or private.shares_part(array[f], 'habitDays') or private.shares_part(array[f], 'moments');
$$;

revoke execute on function private.shared_ids(text[]) from public, anon, authenticated;

-- The summary as it was built stays whole and moves out of reach; the function a contact calls filters its one list.
alter function public.shared_record(uuid) rename to shared_record_all;
alter function public.shared_record_all(uuid) set schema private;
revoke execute on function private.shared_record_all(uuid) from public, anon, authenticated;

create function public.shared_record(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record jsonb := private.shared_record_all(p_id);
begin
  if v_record is null then
    return null;
  end if;
  return pg_catalog.jsonb_set(
    v_record, '{following}',
    pg_catalog.to_jsonb(private.shared_ids(array(select pg_catalog.jsonb_array_elements_text(v_record -> 'following'))))
  );
end;
$$;

revoke execute on function public.shared_record(uuid) from public, anon;
grant execute on function public.shared_record(uuid) to authenticated;
