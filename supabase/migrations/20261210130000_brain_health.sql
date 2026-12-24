-- A second condition, brain health: a person chooses what to follow, answers the family question once, and logs a
-- day's habits (docs/architecture.md#conditions-and-modules, docs/database.md#habit-days).

-- The list is the registry's ids (schema-parity.test.ts). An onboarded person always follows something.
alter table public.profiles
  drop constraint profiles_following_check,
  add constraint profiles_following_check check (following <@ array['migraine', 'brain_health']::text[] and pg_catalog.cardinality(following) <= 2),
  add constraint profiles_following_onboarded_check check (onboarding_completed_at is null or following <> '{}'),
  add column following_chosen_at timestamptz,
  add column family_history jsonb not null default '{}'
    -- One key per registered condition's family question (schema-parity.test.ts), each yes, no or unsure.
    constraint profiles_family_history_check check (
      pg_catalog.jsonb_typeof(family_history) = 'object'
      and family_history - array['migraine', 'dementia']::text[] = '{}'::jsonb
      and (not family_history ? 'migraine' or coalesce(family_history ->> 'migraine' in ('yes', 'no', 'unsure'), false))
      and (not family_history ? 'dementia' or coalesce(family_history ->> 'dementia' in ('yes', 'no', 'unsure'), false))
    );

comment on column public.profiles.following_chosen_at is 'When the user first chose what to follow; null until the choice screen is answered.';
comment on column public.profiles.family_history is 'Whether a parent, brother or sister had each condition: shown back and exported, never used in a calculation.';

grant update (following, family_history) on public.profiles to authenticated;

-- The choice screen is asked until this is set; a client cannot write the column, only make the choice.
create function private.stamp_following_chosen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.following_chosen_at := coalesce(old.following_chosen_at, pg_catalog.now());
  return new;
end;
$$;

revoke execute on function private.stamp_following_chosen() from public, anon, authenticated;

create trigger profiles_stamp_following_chosen before update of following on public.profiles
  for each row execute function private.stamp_following_chosen();

-- One row per answered day. 90 minutes stands for "90 or more"; the bound is a day's length.
create table public.habit_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  activity_minutes smallint not null default 0 check (activity_minutes between 0 and 1440),
  vigorous boolean not null default false,
  social boolean not null default false,
  mental boolean not null default false,
  alcohol boolean not null default false,
  smoked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

create trigger habit_days_set_updated_at before update on public.habit_days
  for each row execute function public.set_updated_at();

alter table public.habit_days enable row level security;

create policy "habit_days_select_own" on public.habit_days
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Written only by save_habit_day, as the other tracking tables are by their RPCs.
revoke all on public.habit_days from anon, authenticated;
grant select on public.habit_days to authenticated;

-- The date bounds and the merge rule are save_checkin's: only the keys sent change a day that exists.
create function public.save_habit_day(p_local_date date, p_fields jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform private.check_keys(p_fields, array['activity_minutes', 'vigorous', 'social', 'mental', 'alcohol', 'smoked']);
  if p_local_date is null
    or p_local_date > ((pg_catalog.now() + interval '24 hours') at time zone 'utc')::date + 1
    or p_local_date < date '2000-01-01' then
    raise exception 'date out of range' using errcode = '22023';
  end if;

  insert into public.habit_days (user_id, local_date, activity_minutes, vigorous, social, mental, alcohol, smoked)
  values (
    v_user, p_local_date,
    coalesce((p_fields ->> 'activity_minutes')::smallint, 0),
    coalesce((p_fields ->> 'vigorous')::boolean, false),
    coalesce((p_fields ->> 'social')::boolean, false),
    coalesce((p_fields ->> 'mental')::boolean, false),
    coalesce((p_fields ->> 'alcohol')::boolean, false),
    coalesce((p_fields ->> 'smoked')::boolean, false)
  )
  on conflict (user_id, local_date) do update
  set activity_minutes = case when p_fields ? 'activity_minutes' then excluded.activity_minutes else public.habit_days.activity_minutes end,
      vigorous = case when p_fields ? 'vigorous' then excluded.vigorous else public.habit_days.vigorous end,
      social = case when p_fields ? 'social' then excluded.social else public.habit_days.social end,
      mental = case when p_fields ? 'mental' then excluded.mental else public.habit_days.mental end,
      alcohol = case when p_fields ? 'alcohol' then excluded.alcohol else public.habit_days.alcohol end,
      smoked = case when p_fields ? 'smoked' then excluded.smoked else public.habit_days.smoked end;
end;
$$;

revoke execute on function public.save_habit_day(date, jsonb) from public, anon;
grant execute on function public.save_habit_day(date, jsonb) to authenticated;
