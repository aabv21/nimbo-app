-- What a person follows: `profiles.following` replaces the unused `condition`, which could hold only one. The functions
-- serve from it and the phone builds its screens from it (docs/architecture.md#conditions-and-modules).

-- The list is the registry's ids (schema-parity.test.ts). A repeat is harmless, since readers treat it as a set; the
-- size bound only keeps the array small. Not client-writable until there is a choice to make.
alter table public.profiles
  drop column condition,
  add column following text[] not null default '{migraine}'
    constraint profiles_following_check check (following <@ array['migraine']::text[] and pg_catalog.cardinality(following) <= 1);

comment on column public.profiles.following is 'What the user follows: ids of registered conditions, read as a set.';

-- Onboarding ends once the terms are accepted and something is followed. The AI answer is no longer required here:
-- someone who follows nothing with the companion is never asked, and `ai_enabled` stays false until set_ai_consent.
create or replace function public.complete_onboarding()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  update public.profiles
  set onboarding_completed_at = coalesce(onboarding_completed_at, pg_catalog.now())
  where user_id = (select auth.uid())
    and boundary_accepted_at is not null
    and terms_version is not null
    and following <> '{}';

  if not found then
    raise exception 'onboarding is not complete' using errcode = '22023';
  end if;
end;
$$;

-- One more column changes the return type, which `create or replace` cannot do, so the grants are given again.
drop function public.monitor_targets();

create function public.monitor_targets()
returns table (
  user_id uuid,
  timezone text,
  notify_start time,
  notify_end time,
  notify_daily_cap smallint,
  lock_screen_detail boolean,
  language text,
  coarse_lat numeric,
  coarse_lon numeric,
  known_triggers text[],
  following text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.timezone, p.notify_start, p.notify_end, p.notify_daily_cap, p.lock_screen_detail,
         p.language::text, p.coarse_lat, p.coarse_lon, p.known_triggers, p.following
  from public.profiles p
  where p.timezone is not null
    and p.onboarding_completed_at is not null
    and p.terms_version >= (select max(ct.version) from public.consent_texts ct where ct.kind = 'terms')
  order by p.user_id;
$$;

revoke execute on function public.monitor_targets() from public, anon, authenticated;
grant execute on function public.monitor_targets() to service_role;
