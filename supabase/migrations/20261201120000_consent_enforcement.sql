-- The server enforces the terms version the phone already enforces: the monitor skips a user who has not accepted the
-- latest published terms text (docs/architecture.md#the-consent-model). The companion checks the AI version itself.

-- Same columns, order and grants as before (create or replace keeps the service-role-only execute); "latest" is the
-- newest listed version, so a user with none, or an older one, waits for the phone's re-consent gate.
create or replace function public.monitor_targets()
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
  known_triggers text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.timezone, p.notify_start, p.notify_end, p.notify_daily_cap, p.lock_screen_detail,
         p.language::text, p.coarse_lat, p.coarse_lon, p.known_triggers
  from public.profiles p
  where p.timezone is not null
    and p.onboarding_completed_at is not null
    and p.terms_version >= (select max(ct.version) from public.consent_texts ct where ct.kind = 'terms')
  order by p.user_id;
$$;
