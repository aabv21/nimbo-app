# Database

The backend is Supabase (Postgres 17), run locally through the `db:*` scripts ([`local-stack.md`](local-stack.md)).
This document covers what the migrations create: `public.profiles`, its policies and grants, the
signup trigger, the consent RPCs with the consent versions and history, the tracking tables with their RPCs, what a person follows, the family answers and the habit days, entitlements, the AI quotas, the companion's data (the debrief columns, `set_dose_helped` and `agent_notes`) `record_inputs`, the read the insights and signals run on, the pressure forecast cache, the stored signals, the push tokens, the hourly monitor's RPCs, receipts queue and job, the trusted contacts (the grants with their roles, the access log and their fifteen functions), the care log
(`care_moments`, written only by `log_moment`) with the daily sheet (`care_days`, written only by `save_care_day`) and the care record's medication list (`care_medications`, written only by `save_care_medication`, and `care_doses`, written only by `log_care_dose`), and the caregiver's weekly check (`carer_checks`, written only by
`save_carer_check`). Schema changes are new migration files in
`supabase/migrations/`; a merged migration is never edited. The diagram [`diagrams/data-model.svg`](diagrams/data-model.svg) shows how the pieces relate, and [`architecture.md`](architecture.md#the-consent-model) explains why consent is RPC-only.

## `public.profiles`

One row per `auth.users` row (`user_id` is the primary key, with `on delete cascade`), created by
the signup trigger. A client never inserts a row, so every client write is an update.

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | `uuid` | primary key, references `auth.users (id)` |
| `following` | `text[]` | what the person follows, `not null default '{migraine}'`; `profiles_following_check` allows only registered condition ids (`migraine`, `brain_health`, `care_record`, `caregiving`), and no more of them than there are conditions (four) (pinned to the registry by `scripts/__tests__/schema-parity.test.ts`); readers treat it as a set; empty is allowed only until onboarding ends (`profiles_following_onboarded_check`); client-writable ([what is followed](architecture.md#conditions-and-modules)) |
| `following_chosen_at` | `timestamptz` | nullable; when the user first chose what to follow, null until the choice screen is answered; set only by the `profiles_stamp_following_chosen` trigger, not client-writable ([brain health](#brain-health-what-is-followed-the-family-answers-and-habit-days)) |
| `family_history` | `jsonb` | `not null default '{}'`; whether a parent, brother or sister had each condition, one key per registered condition's family question (`migraine`, `dementia`), each `yes`, `no` or `unsure` (`profiles_family_history_check`); shown back and exported, never used in a calculation; client-writable |
| `language` | `app_language` | nullable (`en`, `es`, `pt`); null follows the device |
| `timezone` | `text` | nullable; 1 to 64 characters; an IANA zone name, else `22023` from the `profiles_check_timezone` trigger ([the hourly monitor](#the-hourly-monitor)) |
| `theme` | `app_theme` | `not null default 'system'` (`system`, `day`, `dark`, `dim`); `system` follows the phone between `day` and `dark` |
| `reduce_motion` | `boolean` | `not null default false` |
| `notify_start`, `notify_end` | `time` | `not null`, default `08:00` and `21:00` |
| `notify_daily_cap` | `smallint` | `not null default 2`; check 0 to 2 |
| `lock_screen_detail` | `boolean` | `not null default false` |
| `coarse_lat`, `coarse_lon` | `numeric(4,1)` | nullable; checks -90 to 90 and -180 to 180; one decimal, so a stored location is coarse by construction |
| `known_triggers` | `text[]` | `not null default '{}'`; every value must be a key of the triggers catalog, none repeated (`is_catalog_subset`) |
| `track_period` | `boolean` | `not null default false`; client-writable |
| `priority` | `text` | nullable; one of `fewer`, `triggers`, `overuse`, `logging` (narrowed by the onboarding_profile migration) |
| `adult_confirmed_at`, `boundary_accepted_at` | `timestamptz` | nullable; set only by `accept_terms`, again when the terms version changes |
| `terms_version` | `text` | nullable; the terms version last accepted; set only by `accept_terms` ([consent versions](#consent-versions)) |
| `ai_consent_answered_at` | `timestamptz` | nullable; set by `set_ai_consent`, kept when the answer is no |
| `ai_enabled` | `boolean` | `not null default false`; set only by `set_ai_consent` |
| `ai_consent_at` | `timestamptz` | nullable; set when consent is given, cleared when it is withdrawn |
| `ai_consent_version` | `text` | nullable; the AI consent version last answered, yes or no; set only by `set_ai_consent` |
| `onboarding_completed_at` | `timestamptz` | nullable; not client-writable |
| `shared_name` | `text` | nullable; 1 to 40 characters, trimmed (`profiles_shared_name_check`); the name the person's trusted contacts see; set only by `invite_contact`, not client-writable ([trusted contacts](#trusted-contacts)) |
| `created_at`, `updated_at` | `timestamptz` | `not null default now()`; `updated_at` is set by a trigger |

## Row level security and grants

RLS is enabled. The migration revokes every default privilege on the table from `anon` and
`authenticated`, then grants back only what is needed:

| Role | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `anon` | no | no | no | no |
| `authenticated` | own row (`profiles_select_own`) | no | own row (`profiles_update_own`), the columns below | no |

`profiles_update_own` has both `using` and `with check` on `user_id = (select auth.uid())`, so a row
cannot be moved to another user. Update is granted on these columns only: `language`, `timezone`,
`theme`, `reduce_motion`, `notify_start`, `notify_end`, `notify_daily_cap`, `lock_screen_detail`,
`coarse_lat`, `coarse_lon`, `known_triggers`, `priority`, `track_period`, `following`, `family_history`: fifteen in
all. Updating any other column (every consent
column and both consent versions, `following_chosen_at`, `onboarding_completed_at`, `shared_name`, `user_id`) fails with `42501`. Insert and delete are
revoked outright, so they also fail with `42501` rather than silently matching no rows.

## Signup and update triggers

- `on_auth_user_created` runs `handle_new_user()` after an insert on `auth.users` and inserts the profile row with every default.
- `profiles_set_updated_at` runs `set_updated_at()` before each update.
- `profiles_stamp_following_chosen` runs `private.stamp_following_chosen()` before an update of `following`
  ([brain health](#brain-health-what-is-followed-the-family-answers-and-habit-days)).

The functions are revoked from `public`, `anon` and `authenticated`: a trigger still fires, only a direct call is blocked.

## Functions

Every `security definer` function sets `search_path = ''`, qualifies every name, is revoked from
`public` and `anon`, and is granted to `authenticated` only.

| Function | Contract |
| --- | --- |
| `accept_terms(p_adult boolean, p_boundary boolean, p_health boolean, p_version text, p_locale app_language) returns void` | Raises `22023` unless the three confirmations are true, `p_locale` is set and `p_version` is a `terms` row of `consent_texts`. Raises `22023` too when the stored `terms_version` is newer than `p_version` (no downgrade) or the caller has no profile row, before any event is written. Sets `terms_version = p_version`; sets `adult_confirmed_at` and `boundary_accepted_at` to the server time when the version changes, and only where they are null within the same version, so a repeat keeps the first timestamps. Inserts one `consent_events` row (`terms`, granted) per call. |
| `set_ai_consent(p_enabled boolean, p_version text, p_locale app_language) returns void` | Raises `22023` on a null answer or locale, a `p_version` that is not an `ai` row of `consent_texts`, a grant (`p_enabled` true) when the stored `ai_consent_version` is newer than `p_version`, or no profile row, before any event is written. A withdrawal is never refused for its version: it turns the AI off and keeps the newer stored version (`greatest`). Sets `ai_consent_answered_at` to the server time, `ai_enabled` to the answer, `ai_consent_at` to the server time when true and null when false, and `ai_consent_version = p_version` on a yes and a no. Inserts one `consent_events` row with `granted = p_enabled`. |
| `complete_onboarding() returns void` | Raises `22023` until `boundary_accepted_at` and `terms_version` are set and something is followed, then sets `onboarding_completed_at = coalesce(onboarding_completed_at, now())`, so a repeat keeps the first time. |
| `keep_alive() returns timestamptz` | `security invoker`, reads no table, answers the server time. The only function `anon` may execute; it lets a scheduled call keep a free hosted project from pausing. |

Both consent functions raise `42501` when there is no signed-in user. The client never writes a
consent timestamp, version or event, so none can be forged or back-dated. The two-argument `accept_terms` and the
one-argument `set_ai_consent` were dropped by the consent_versions migration, so an older build fails instead of
recording an unversioned consent.

## Consent versions

`20261130120000_consent_versions.sql` makes consent provable: which text each user accepted, when and in which
language ([`architecture.md`](architecture.md#the-consent-model)).

| Table | Columns | Access |
| --- | --- | --- |
| `consent_texts` | `kind` (`terms`, `ai`, `share` or `share_member`), `version` (a `YYYY-MM-DD` date), `published_at date`; primary key `(kind, version)` | RLS on; `consent_texts_select_all` lets `authenticated` read every row; no client write; `anon` nothing. Seeded with `('terms', '2026-12-01')` and `('ai', '2026-12-01')`, by the trusted-contacts migration with `('share', '2026-12-11')` and `('share_member', '2026-12-11')`, by the care log's with `('share', '2026-12-12')` and `('share_member', '2026-12-12')`, the texts that name the care log and writing, and by the daily sheet's with `('terms', '2026-12-27')`, `('share', '2026-12-27')` and `('share_member', '2026-12-27')`, the texts that name the daily sheet, the care record's medication list and what was given ([the daily sheet](#the-daily-sheet)). |
| `consent_events` | `id uuid`, `user_id` (references `auth.users`, `on delete cascade`), `kind`, `version` (foreign key to `consent_texts`), `locale app_language`, `granted boolean`, `created_at`; indexes `(user_id, created_at)` and `(kind, version)` (the foreign key's, added by the database audit) | RLS on; `consent_events_select_own` with `(select auth.uid())`; select granted to `authenticated`, every write revoked; written only by the consent functions: `accept_terms`, `set_ai_consent`, `invite_contact`, `accept_invite`, `end_contact`, `set_contact_role` and `accept_writing`. |

A new text version is one migration that inserts its `consent_texts` row, plus the matching constant in
`src/account/consent.ts` (`TERMS_VERSION`, `2026-12-27` in this build, and `AI_CONSENT_VERSION`, `2026-12-01`); the
app's gate then asks every user with an older version again. `consent_events` is append-only and lives as long as the account: it is the proof of each answer,
including every switch of the AI in Profile.

The two sharing kinds are answered per grant, not once per account, so no gate asks them again: `share` is the owner's
consent to show their record to one contact and `share_member` the contact's to read it, with the constants
`SHARE_VERSION` and `SHARE_MEMBER_VERSION` (both `2026-12-27` in this build). `invite_contact`, `accept_invite`,
`set_contact_role` (the owner's `share` again for one contact) and `accept_writing` (the contact's `share_member` again,
to write) refuse a version `consent_texts` does not list for their kind and append the event; the grant's row keeps the
version and the language each side agreed to, and the last two refuse a version older than the one the row holds, so a
grant never goes back to an earlier text; and `end_contact` appends the withdrawal (`granted = false`) under that kept
version: a revocation or a cancelled invitation as `share`, a contact who leaves as `share_member`
([trusted contacts](#trusted-contacts)). Unlike the terms and the AI consent, where only the newest text counts, a
grant keeps the parts its own text covered (`private.part_since`, below, which `SHARE_PARTS` in
`src/account/consent.ts` repeats for the phone: `moments` from `2026-12-12`, `daily` from `2026-12-27`).

The server refuses an older version too ("latest" is the newest version `consent_texts` lists for the kind):
`20261201120000_consent_enforcement.sql` replaces `monitor_targets()` so it skips a profile whose `terms_version` is
null or behind the latest `terms` text, and the `companion` function reads the latest `ai` version beside the profile
and answers `403 consent_required` when `ai_consent_version` is null or behind it ([`api.md`](api.md#errors)).

## Tracking tables

Added by `20261127120000_tracking.sql`, and `habit_days` by `20261210130000_brain_health.sql`. Every table has `user_id uuid not null references auth.users on delete cascade`,
`created_at`, and `updated_at` kept by `set_updated_at`. RLS is on, each has one read-own `select`
policy `to authenticated`, and `anon` and `authenticated` hold nothing but `select`: every write is an
RPC (a direct insert, update or delete fails with `42501`).

| Table | Key and columns |
| --- | --- |
| `episodes` | `id uuid` pk; `condition` (`migraine`); `started_at`; `ended_at` (check `>= started_at`); `intensity` 0 to 10; `pain_areas`, `symptoms`, `triggers`, `reliefs` (`text[]`, each checked against its catalog); `notes` (at most 2000 characters); `source` |
| `medications` | `id uuid` pk; `name` (1 to 80 characters, trimmed); `kind`; `form` (default `oral`); `class`; `dose_text` (at most 120); `min_interval_minutes` 15 to 4320; `schedule`, `schedule_time`, `schedule_anchor`; `archived_at`. Checks: a schedule only on a preventive, a schedule needs a time, monthly and quarterly need an anchor |
| `doses` | `id uuid` pk; `medication_id` references `medications`; `episode_id` references `episodes` with `on delete set null`; `taken_at` |
| `checkins` | primary key `(user_id, local_date)`; `sleep_band`, `sleep_quality`, `stress`; booleans `low_water`, `extra_caffeine`, `alcohol`, `skipped_meal`, `screen_heavy`, `period_started` (default false) |
| `habit_days` | primary key `(user_id, local_date)`, one row per answered day; `activity_minutes smallint` (default 0, check 0 to 1440, a day's length; 90 stands for "90 or more"); booleans `vigorous`, `social`, `mental`, `alcohol`, `smoked` (default false) |

Indexes: `episodes (user_id, started_at desc)`, `doses (user_id, taken_at desc)`, `doses (episode_id)`,
`doses (medication_id)`, `medications (user_id)`; `habit_days` has none beyond its primary key, which `user_id` leads. The debrief columns are added by `20261128120100_companion_data.sql` (see [Companion data](#companion-data)).

Enums: `episode_source` (`manual`, `voice`, `chat`), `medication_kind` (`preventive`, `acute`),
`medication_form` (`oral`, `injection`, `nasal`, `other`), `medication_class` (the condition pack's seven
classes), `medication_schedule` (`daily`, `monthly`, `quarterly`), `sleep_band` (`lt5`, `5_6`, `6_7`, `7_8`, `gt8`),
`sleep_quality` (`bad`, `ok`, `good`), `stress_level` (`low`, `mid`, `high`).

### Catalog helpers

- `catalog_keys(p_catalog text) returns text[]`: the keys of `painAreas`, `symptoms`, `triggers` or `reliefs`; null for any other name. Its body is generated from the TypeScript condition pack.
- `is_catalog_subset(p_values text[], p_catalog text) returns boolean`: true when the array has no null, no duplicate and only catalog keys.

Both are `immutable`, `security invoker`, and granted to `authenticated` (revoked from `public` and `anon`),
because a check constraint runs as the role that writes: `profiles.known_triggers` is still updated
directly by the client. `scripts/__tests__/catalog-sql.test.ts` fails when the newest migration's `catalog_keys` differs from the pack.

To change a catalog: edit the pack in `supabase/functions/_shared/condition/migraine.ts`, run
`pnpm catalog:sql`, and put its output in a new migration. Never edit a merged one.

NOTE: removing a catalog key does not recheck existing rows, so a later `update_episode` on such a row fails with 23514; migrate the rows first.

### Tracking RPCs

All are `security definer`, set `search_path = ''`, filter by the caller themselves (the owner role skips RLS),
and are granted to `authenticated` only. Errors: no signed-in user `42501`; an unknown `p_fields` key or a
non-object `22023`; a record that is not the caller's `P0002`; a value outside a catalog, a duplicate or an
out-of-range number `23514`; a missing required column `23502`; text that is not a valid enum value, number, date, time or boolean `22P02` (raised by the cast); a number too large for its column `22003`. A client time up to 24 hours ahead of the server's clock is
stored as now (`least(time, now())`), because a phone clock running fast would otherwise fail the write for good and
every later write to that record with `P0002`; a time more than 24 hours ahead, or before 2000-01-01, raises `22023`.
Clamping keeps the order of a start and an end sent together; a start clamped by `update_episode` stops at an end
stored earlier. `p_fields` keys are column names.

| Function | Contract |
| --- | --- |
| `log_episode(p_id, p_started_at, p_fields)` | Inserts, `on conflict (id) do nothing`, so a retry keeps the first fields. Keys: `ended_at, intensity, pain_areas, symptoms, triggers, reliefs, notes, source`. |
| `update_episode(p_id, p_fields)` | Patches only the keys present; a json null clears the column (an array becomes empty). Keys: `started_at` (people log late; it gets the same time check as `log_episode`'s start and cannot be cleared), then the `log_episode` keys. A start after the end, or an end before the start, is `23514`. `P0002` when the episode is not the caller's. |
| `end_episode(p_id, p_ended_at)` | Sets `ended_at`; before the start is `23514`; a repeat with the same value succeeds. |
| `delete_episode(p_id)` | Deletes; a missing or foreign row is not an error. Its doses keep existing with a null `episode_id`. |
| `save_medication(p_id, p_fields)` | Patches the caller's row, else inserts it. Keys: `name, kind, form, class, dose_text, min_interval_minutes, schedule, schedule_time, schedule_anchor, archived`; `archived: true` stamps `archived_at` (keeping an earlier stamp) and `false` clears it. An id that belongs to someone else is `P0002`. |
| `log_dose(p_id, p_medication_id, p_taken_at, p_episode_id)` | Inserts, idempotent on the id. `P0002` when the medication, or the episode when given, is not the caller's. |
| `delete_dose(p_id)` | Deletes; a missing or foreign row is not an error. |
| `save_checkin(p_local_date, p_fields)` | Upserts on `(user_id, local_date)`, merging only the keys present. A date later than the UTC date in 24 hours plus one day (a local day ahead of UTC, on a clock up to a day fast), or before 2000, is `22023`. Keys: `sleep_band, sleep_quality, stress, low_water, extra_caffeine, alcohol, skipped_meal, screen_heavy, period_started`. |
| `save_habit_day(p_local_date, p_fields)` | Upserts on `(user_id, local_date)` with `save_checkin`'s date bounds and merge rule: only the keys sent change a day that exists, and a new day takes the default for a key left out, so `{}` is an answered day with nothing done. Minutes outside 0 to 1440 are `23514`. It writes no check-in. Keys: `activity_minutes, vigorous, social, mental, alcohol, smoked`. |

The key check, the time clamp (`client_time`) and the json-to-array conversion are functions in a `private` schema that
the API does not expose and no API role can use.

## Profile changes for onboarding

`20261127120100_onboarding_profile.sql` narrows the `priority` check to the four approved values, adds `track_period`, adds the
`known_triggers` catalog check and adds `complete_onboarding()` (see Functions). It is a separate migration
because the profiles migration was already merged.

`20261210120000_following.sql` replaces the unused `condition` column with `following`, what the person follows
([what is followed](architecture.md#what-is-followed-on-the-phone)). `complete_onboarding()` then asks for the terms and a
non-empty `following` instead of an AI answer: someone who follows nothing with the companion is never asked about the
AI, and `ai_enabled` stays false until `set_ai_consent`. `monitor_targets()` returns the column, so it is dropped and
created again with the same grants. Push this migration before the functions that read the column: the new `companion`
and `monitor` fail on a database without it, while the ones from before it ignore it.

## Brain health: what is followed, the family answers and habit days

`20261210130000_brain_health.sql` adds the second condition's data
([conditions and modules](architecture.md#conditions-and-modules)).

- **What is followed.** `profiles_following_check` now accepts `migraine` and `brain_health`, at most two ids: the
  registry's ids, which `scripts/__tests__/schema-parity.test.ts` holds equal to the check (the care log's migration
  adds `care_record`, three at most, [the care log](#the-care-log), and caring for someone's adds `caregiving`, four at most, [caring for someone](#caring-for-someone)). `following` becomes
  client-writable (`grant update (following, family_history)`), since a person now chooses.
  `profiles_following_onboarded_check` (`onboarding_completed_at is null or following <> '{}'`) keeps an onboarded
  profile from following nothing; before onboarding ends an empty list is still allowed.
- **The first choice.** `following_chosen_at` is stamped by `private.stamp_following_chosen()`, the trigger function
  of `profiles_stamp_following_chosen` (`before update of following`): it sets
  `coalesce(old.following_chosen_at, now())`, so the first write that names `following` stamps it and a later change
  keeps that stamp. The phone's gate asks what to follow until the stamp is set
  ([the gate](architecture.md#sign-in-and-the-gate)). The column has no client grant, so a client can make the choice
  but not write the stamp (`42501`), and the function is revoked from `public`, `anon` and `authenticated`.
- **The family answers.** `family_history` holds one answer per family question. `profiles_family_history_check`
  accepts only a JSON object whose keys are the registered conditions' family keys (`migraine`, `dementia`; the same
  parity test holds the list equal to the packs' `familyKey`s) and whose values are `yes`, `no` or `unsure`. A null
  answer, a list, another key or another value is `23514`; `{}` clears the answers.
- **Habit days.** `habit_days` joins the [tracking tables](#tracking-tables): RLS on, one read-own policy
  (`habit_days_select_own`), every privilege revoked from `anon` and `authenticated` and only `select` granted back,
  the `habit_days_set_updated_at` trigger, and the cascade from `auth.users`. Its one writer is `save_habit_day`
  ([tracking RPCs](#tracking-rpcs)), a `security definer` function with an empty `search_path` that calls
  `private.check_keys`, revoked from `public` and `anon` and granted to `authenticated`.
- **The pins.** `habit_days` is in `account.test.sql`'s `pinned_user_tables` and in `export-data`'s `EXPORTED_TABLES`
  ([account deletion and export](#account-deletion-and-export)); `api_audit.test.sql` pins `save_habit_day` among the
  client RPCs and the `jsonb` RPCs, `habit_days SELECT` among the table grants and the two new columns among the
  profile's update grants.

## Premium access

`20261127120200_entitlements.sql` adds `public.entitlements`, one row per user, created lazily: no row means not premium.
The grant (`granted`, `granted_until`, `granted_note`) and the purchase (`purchase_active`, `purchase_expires_at`,
`purchase_source`) are independent, so a lapsed purchase never removes a grant and a revoked grant never removes a purchase.
RLS lets a user read only their own row; `anon` and `authenticated` have no write grant and there is no write policy, so only the
service role (the `pnpm premium` script) or an edit in the dashboard changes a row. The `set_updated_at` trigger stamps
`updated_at` on every change, as on the other tables.

`has_premium(p_user uuid) returns boolean` is `stable`, `security definer` with `search_path = ''`, and true when
`granted and (granted_until is null or granted_until > now())` or `purchase_active and (purchase_expires_at is null or purchase_expires_at > now())`.
An authenticated caller asking about another user gets `42501`; the service role may ask about anyone. It is granted to
`authenticated` and `service_role`, not `anon`. Edge Functions call it through `supabase/functions/_shared/premium.ts`.

## AI quotas

`20261128120000_quota.sql` adds the daily limits on the AI calls. `public.usage_counters(user_id, day, kind, count)` holds one
counter per user, day and `public.quota_kind` (`companion`, `dictation`, `screen`, `export`, `invite_code`, `care_moment` and `care_entry`, each of the last five added
alone, by `20261128120200_screen_quota.sql`, `20261201120100_export_quota.sql`, `20261211120000_invite_code_quota.sql`, `20261212120000_care_moment_quota.sql` and `20261227120000_care_entry_quota.sql`, since a new enum value cannot be used in
the transaction that adds it; `export` is `export-data`'s daily limit, `invite_code` the wrong invitation codes `accept_invite` counts, `care_moment` the moments `log_moment` writes and `care_entry` the saves `save_care_day`, `save_care_medication` and `log_care_dose` make, none of them an AI unit), with primary key `(user_id, day, kind)`, `count >= 0`
and `on delete cascade` from `auth.users`. RLS is on with no policy, and every privilege is revoked from `anon` and
`authenticated`, so a client can neither read nor write a counter. Counters are kept 30 days
([account deletion and export](#account-deletion-and-export)); `export-data` reads them with the service role.

`consume_quota(p_user_id uuid, p_kind public.quota_kind, p_limit integer, p_day date) returns boolean` is `security definer`
with `search_path = ''`, revoked from `public`, `anon` and `authenticated` and granted to `service_role` only: the Edge
Functions call it through `supabase/functions/_shared/quota.ts` (40 `companion`, 20 `dictation`, 200 `screen` and 5 `export` a day). It adds one to the
counter and returns true while the count is below `p_limit`, else false without counting; a null or zero limit is false.
`p_day` is the app's local day: it is counted as given when within one day of the UTC date (every time zone is), and on the
UTC day otherwise or when null, so the quota resets at the user's midnight. The day is a counter key, not a stored time, so
it takes this rule rather than `private.client_time`.

Five callers are in the database: `accept_invite` counts each wrong invitation code as an `invite_code` unit, 5 a UTC
day ([trusted contacts](#trusted-contacts)), `log_moment` each moment a contact writes as a `care_moment` unit, 30
a UTC day per writer ([the care log](#the-care-log)), and `save_care_day` each save of a daily sheet as a `care_entry`
unit, 200 a UTC day per caller ([the daily sheet](#the-daily-sheet)). `save_care_medication` and `log_care_dose` spend
the same `care_entry` unit for each entry or answer saved, so the 200 are one count for a caller across sheets, entries
and answers ([the care record's medications](#the-care-records-medications)). Each limit is written in its SQL and is
`DAILY_LIMITS.invite_code`, `DAILY_LIMITS.care_moment` or `DAILY_LIMITS.care_entry` in `quota.ts`;
`scripts/__tests__/schema-parity.test.ts` holds each pair equal. None of the three kinds is one the companion's `429`
can name (`ClientQuotaKind` leaves them out).

## Companion data

`20261128120100_companion_data.sql` adds what the companion and the day-after debrief store.

| Change | Contract |
| --- | --- |
| `episodes.helped`, `episodes.did_not_help` | `text[] not null default '{}'`, each checked against the `reliefs` catalog (`23514` outside it or for a duplicate). |
| `episodes.debriefed_at` | `timestamptz`, null until the debrief; stamped by the server clock only through `update_episode`. |
| `doses.helped` | `boolean`, null when not asked or cleared. |
| `update_episode(p_id, p_fields)` | Redefined with the Wave 2 body unchanged (the clamped start included), plus three keys: `helped`, `did_not_help` (arrays, like the other lists) and `debriefed`. `debriefed: true` stamps `debriefed_at` with `now()` once and keeps it on a repeat, so a replay after a lost reply does not move it; `false` clears it; any other json value is `22023`. The grants are kept. |
| `set_dose_helped(p_id uuid, p_helped boolean default null)` | Sets the caller's dose's `helped`; leaving `p_helped` out clears it (the generated type is `p_helped?: boolean`, so a client never sends a null). A repeat succeeds. `P0002` when the dose is not the caller's. |
| `public.agent_notes` | `id uuid` pk (`gen_random_uuid()`), `user_id` (cascade from `auth.users`), `text` (1 to 200 characters), `created_at`. Index `(user_id, created_at)`. RLS read-own `select`; `anon` and `authenticated` hold only `select`, so a direct write is `42501`. |
| `save_agent_note(p_text text) returns uuid` | Trims the text and inserts it under the caller. A null or a control character (which could fake a line or a tag in the prompt the notes are quoted in) is `22023`; empty after the trim or over 200 characters is `23514`; a 21st note is `23514`. The count check locks the caller's `profiles` row first, so two saves at once cannot make a 21st. Not idempotent: it is called online, never queued. |
| `delete_agent_note(p_id uuid)` | Deletes the caller's note; a missing or foreign id is a no-op. |

All three new RPCs are `security definer` with `search_path = ''`, `42501` when signed out, revoked from `public` and `anon`
and granted to `authenticated`.

## Records for the insights

`20261129120000_record_inputs.sql` adds one read of everything the insights (`supabase/functions/_shared/insights.ts`) need, in the
shape `parseRecordInputs` (`_shared/records.ts`) takes, so the companion's `get_insights` reads it in one call.

`record_inputs(p_user_id uuid, p_since timestamptz) returns jsonb` is `language sql stable security invoker` with `search_path = ''`.
It returns `{ timeZone, knownTriggers, onboardedAt, hasLocation, episodes, checkins, doses, medications }`:

| Field | Rows |
| --- | --- |
| `timeZone`, `knownTriggers`, `onboardedAt` | The profile's `timezone`, `known_triggers` (`[]` without a row) and `onboarding_completed_at`. |
| `hasLocation` | `coarse_lat is not null`; the coordinates themselves never leave. |
| `episodes` | `{ id, startedAt, endedAt, intensity, triggers, helped, didNotHelp, debriefedAt }`, oldest first: started at or after `p_since`, or still open. |
| `checkins` | `{ localDate, sleepBand, stress }`, oldest first, from the day before `p_since`'s UTC date, so a zone behind UTC keeps its first day. |
| `doses` | `{ id, medicationId, episodeId, takenAt, helped }`, taken at or after `p_since`. |
| `medications` | `{ id, name, kind, class }`, every one, archived included (their past doses still name them). |

Every list is filtered by `user_id = p_user_id`, and as a security invoker it reads through RLS: a signed-in caller who passes another
user's id gets four empty lists, a null `timeZone` and `onboardedAt`, and `hasLocation` false. The service role reads anyone (the
hourly monitor will). Revoked from `public` and `anon`, granted to `authenticated` and `service_role`. The window
(`INSIGHT_SINCE_DAYS`, 366 days) covers six months of monthly counts and the year-long attack-free stretch.

## Pressure forecast cache

`20261129120100_weather_cache.sql` adds the shared cache of pressure forecasts, the prune of the server-only
caches, and the `pg_cron` extension (created in `pg_catalog`; its objects live in the `cron` schema, and its schedules
are in GMT).

| Object | Contract |
| --- | --- |
| `public.weather_cache` | `location_key text` (the one-decimal cell, `'4.6,-74.1'`; a check on `^-?[0-9]{1,2}\.[0-9],-?[0-9]{1,3}\.[0-9]$` refuses anything else with `23514`), `fetched_at timestamptz` default `now()` (the functions write the UTC hour of the fetch, the forecast's first hour), `payload jsonb` (`{ hours, hPa }`, the forecast `_shared/weather.ts` parsed). Primary key `(location_key, fetched_at)`, which the read's filter on the cell uses. No user id: one row serves everyone in the cell. RLS is on with no policy and every privilege is revoked from `anon` and `authenticated`, so only the service role reads or writes it. |
| `prune_expired_caches() returns void` | `security definer`, `search_path = ''`, owned by `postgres`, revoked from `public`, `anon` and `authenticated`. Deletes `weather_cache` rows over 2 days old (the functions read a forecast for 3 hours at most) and the `cron.job_run_details` of the jobs `prune-expired-caches` and `monitor` over 7 days old (pg_cron never deletes its run history). A later migration that adds a cache redefines it with its own delete. |
| Job `prune-expired-caches` | `cron.schedule('prune-expired-caches', '17 * * * *', 'select public.prune_expired_caches()')`: hourly at :17 since the database audit (daily at 03:17 GMT before it), so each period the privacy policy states holds to the hour. Scheduling under the same name again replaces the job. |

Edge Functions reach the cache only through `pressureFor` (`supabase/functions/_shared/weather.ts`): it reads the newest
row for the cell no older than the age it is given (`weather_cache?location_key=eq.<cell>&fetched_at=gte.<cutoff>&order=fetched_at.desc&limit=1`),
else fetches the forecast once and inserts it with `Prefer: resolution=ignore-duplicates`. Since `fetched_at` is the UTC
hour, a second write for the cell in the same hour hits the primary key and is ignored, leaving one row. It cannot stop two
runs that miss the cache at the same moment from both calling the provider: overlapping runs can cost one extra call per cell. A forecast that
is empty or ends before 24 hours past the hour in progress is neither returned nor stored, and a cached row that no longer
reaches that far (null tail hours shorten a series) is read as a miss and fetched again.

## Signals

`20261129120200_signals.sql` adds the signals the hourly monitor computes (`computeSignals` in
`supabase/functions/_shared/signals.ts`), one row per cause key.

| Column | Contract |
| --- | --- |
| `id` | `uuid` pk, `gen_random_uuid()`. |
| `user_id` | `uuid not null`, cascade from `auth.users`, so deleting the account deletes its signals. |
| `kind` | `text`, one of `long_attack`, `overuse_limit`, `debrief_due`, `overuse_warn`, `short_sleep`, `pressure`, `quiet_tracker` (`23514` otherwise). |
| `cause` | `text`, 1 to 120 characters: what the 24-hour rule compares (`pressure`, `overuse:triptan`, `debrief:<episode id>`, …). |
| `cause_key` | `text`, 1 to 160 characters: one occurrence of a cause (`pressure:<local date>`, `overuse:<scope>:<level>:<YYYY-MM>`, `long_attack:<episode id>:<stage>`, `quiet:<last check-in date>`, …). `unique (user_id, cause_key)` (`23505` on a second row), so a key is stored, and pushed, at most once. |
| `local_date` | `date not null`: the user's local day it was computed for. |
| `evidence` | `jsonb not null`, an object (`23514` otherwise): the signal's evidence as `signals.ts` types it, in camelCase, which `signalFromRow` reads back. |
| `computed_at` | `timestamptz not null default now()`. |
| `pushed_at` | `timestamptz`, null until the signal is pushed. |

Indexes: the unique `(user_id, cause_key)`, a partial `(user_id, pushed_at) where pushed_at is not null` (the push cap and
the 24-hour cause rule read a user's pushed rows) and `(user_id, local_date)` (Today and `get_signals` read one day). RLS
read-own `select` (`signals_select_own`, `user_id = (select auth.uid())`); every privilege is revoked from `anon` and
`authenticated`, then `select` granted back to `authenticated`, so a client insert, update or delete is `42501`. Only the
service role writes it, through the monitor's RPCs ([the hourly monitor](#the-hourly-monitor)).

## Push tokens

`20261129120300_push_tokens.sql` adds the phone's Expo push token, written only through `register_push_token` with the
phone's device secret, and the server-only reclaim tables `push-claim` uses (pattern: Dressing Room's push migration, without
its per-notice preferences: a row means "this phone gets the signal pushes", and the daily cap is the opt-out).

| Object | Contract |
| --- | --- |
| `public.push_tokens` | `user_id uuid` (default `auth.uid()`, cascade from `auth.users`), `token text` (`^(ExponentPushToken\|ExpoPushToken)\[.+\]$`, at most 255 characters), `platform text` (`ios` or `android`), `updated_at timestamptz` (stamped with `clock_timestamp()` by the `push_tokens_stamp` trigger on insert and on a change of token, platform or secret), `device_secret_hash text` (SHA-256 hex of the phone's own random secret, `^[0-9a-f]{64}$`). Primary key `(user_id, token)`, plus an index on `token` (the server deletes a dead token, takes a token over and claims it by the token alone). RLS: read-own `select` and delete-own `delete`, both on `(select auth.uid())`. `anon` has nothing; `authenticated` has `select` on every column but `device_secret_hash`, and `delete`; a direct insert or update is `42501`. |
| `register_push_token(p_token text, p_platform text, p_device_secret text) returns void` | `security definer`, `search_path = ''`, granted to `authenticated` only. `42501` without a session; `22023` for a bad token, platform, or a secret that is not 32 to 128 hex characters. Under a per-token advisory lock: another account's row for the token under a different secret is `42501` (someone who only knows the token); the same secret (that phone, a new account) deletes the other accounts' rows and takes the token over; the caller's own row may change secret. |
| `public.push_claims` | One reclaim per `(token, user_id)` (the token at most 255 characters, as in every server copy of a token since the database audit): `code_hash` and `nonce_hash` (SHA-256 hex), `expires_at` (10 minutes), `attempts` 0–5. RLS on, every privilege revoked from `anon` and `authenticated`. |
| `public.push_claim_starts` | Every claim start that sent a code (`token`, `user_id`, `started_at`), for the limits; indexes on `(user_id, started_at)` and `(token, started_at)`. RLS on, no client privilege. |
| `start_push_claim(p_user_id, p_token, p_code_hash, p_nonce_hash) returns boolean` | Service role only. False for a token nobody holds or the caller's own (not counted), and past the limits: one start per token and account per 10 minutes, 5 per account per hour, 6 distinct accounts per token per hour. Else stores the hashes and answers true. |
| `push_claim_attempt(p_user_id, p_token, p_nonce_hash) returns text` | Service role only. Spends one attempt on the caller's unexpired claim with that nonce and answers the code's hash for a constant-time compare in the function; null when there is nothing to attempt. |
| `finish_push_claim(p_user_id, p_token, p_platform, p_device_secret) returns boolean` | Service role only. `22023` for a bad platform or secret. Under the token's lock: false when the caller's claim is gone or expired; else deletes every claim on the token and every other account's row for it, and stores the claimant's row with the new secret's hash. |
| `prune_expired_caches()` | Redefined with the weather and run-history deletes unchanged, plus expired `push_claims` and `push_claim_starts` older than 1 hour. |

The device secret, the pending unregister list and a pending claim live on the phone in kv (`docs/app.md#push-srcpush`).
`push-unregister` deletes the named account's row by token and the secret's hash with the service role: knowing a
token alone deletes nothing, and the device-wide secret can't reach the next account's row on the same phone. Expo's tickets and receipts, and the hourly sends, are the monitor's ([the hourly monitor](#the-hourly-monitor)).

## The hourly monitor

`20261129120400_monitor.sql` adds what the `monitor` Edge Function needs (the function itself: [`api.md`](api.md#monitor)):
the zone check it relies on before any `AT TIME ZONE`, the receipts queue, its service-role RPCs, the `pg_net`
extension (in `extensions`; its objects live in the `net` schema) and the hourly job.

| Object | Contract |
| --- | --- |
| `private.is_time_zone(p text) returns boolean` | `stable`, `search_path = ''`, no client execute. True for `UTC`, `GMT` and an `Area/Location` name that `pg_timezone_names` lists, except its `posix/` and `right/` copies. Abbreviations and POSIX rules (`EST`, `EST5EDT`, `UTC+3`) are listed or parse in `AT TIME ZONE` but name no place, so they are false. Not a `CHECK`: the list changes with tzdata. Each call reads the server's zone list (about 5 ms), so a check over many rows joins `pg_timezone_names` once instead of calling it per row ([database audit](audits/database.md) DB-08). |
| Trigger `profiles_check_timezone` | `before insert or update of timezone` on `profiles`, through `profiles_check_timezone()` (`security definer`, since clients have no usage on `private`): a zone that is not null and fails `is_time_zone` raises `22023` `timezone: not an IANA zone name`. The migration first sets every stored zone that fails the check to null, so the phone sends its zone again. The app reads `22023` as `invalid` and does not resend a refused zone until the device zone changes ([`app.md`](app.md#profile-srcprofile)). |
| `public.push_tickets` | `ticket_id text` primary key (1 to 100 characters), `token text`, `user_id uuid` (cascade from `auth.users`), `created_at timestamptz default now()`; indexes on `created_at` (the receipts read) and `user_id` (the cascade). RLS on with no policy and every privilege revoked from `anon` and `authenticated`: only the service role touches it. |
| `monitor_targets()` | Every profile with a zone, `onboarding_completed_at` and a `terms_version` at or after the newest `terms` text in `consent_texts` (`20261201120000_consent_enforcement.sql`), ordered by `user_id` (the function pages it with `order=user_id`, `limit` and `offset`), whatever the time: the window only decides whether to push. Columns `user_id, timezone, notify_start, notify_end, notify_daily_cap, lock_screen_detail, language, coarse_lat, coarse_lon, known_triggers, following`; `known_triggers` lets a run start the forecasts its users need before it reaches them, and `following` (`20261210120000_following.sql`) decides which pack serves each user. |
| `save_signals(p_user_id, p_local_date, p_signals jsonb)` | `p_signals` is `computeSignals`' list (`[{ kind, cause, causeKey, evidence }]`; not an array is `22023`). Under the user's advisory lock: upserts on `(user_id, cause_key)` setting `kind`, `cause`, `local_date`, `evidence` and `computed_at = now()` and keeping `pushed_at`, deletes the user's unpushed rows whose key is not in the set, and answers the push log `(cause_key, cause, pushed_at)`: pushed rows from the last 48 hours (the cap and the 24-hour rule), pushed rows whose key is in the set (a key is pushed once ever), and pushed quiet stretches. |
| `claim_signal_push(p_user_id, p_cause_key, p_time_zone, p_cap, p_same_cause_hours)` | Under `pg_advisory_xact_lock(hashtextextended('signals:' \|\| user_id, 0))`, so overlapping or retried runs wait for each other, one update stamps `pushed_at = now()` only when: the zone passes `is_time_zone`, the user holds a token (as its newest holder), the key's row exists unpushed, fewer than `p_cap` rows were pushed since local midnight in `p_time_zone`, no row with the same `cause` was pushed within `p_same_cause_hours`, and, for `quiet:never`, no dated quiet stretch was pushed. Answers `(signal_id, token, language)` per token, the profile's language; no row means send nothing and nothing was stamped. |
| `save_push_tickets(p_user_id, p_tickets jsonb)` | `[{ id, token }]` from Expo's tickets; a ticket already stored is ignored; not an array is `22023`. |
| `push_receipts_due(p_limit default 1000)` | Tickets 15 minutes to 24 hours old (Expo may not have a receipt sooner and keeps none longer), oldest first, at most 1000. |
| `forget_push_tickets(p_ids text[])` | Deletes the tickets whose receipts were read. |
| `request_monitor()` | Shaped like Dressing Room's weekly-summary job: reads `monitor_url` and `monitor_secret` from `vault.decrypted_secrets` and, with both, `net.http_post`s `{}` with the header `x-webhook-secret` and a 30 s timeout; without them it does nothing. A failure is a warning carrying only the SQLSTATE. `security definer`, owned by `postgres`, no client execute. |
| Job `monitor` | `cron.schedule('monitor', '5 * * * *', 'select public.request_monitor()')`: at :05 every hour (GMT), run as `postgres`. |
| `prune_expired_caches()` | Redefined with the earlier deletes unchanged, plus `signals` whose `computed_at` is over 30 days old, except each user's newest pushed quiet stretch, and `push_tickets` over 2 days old. |

Each RPC above is `security definer` with `search_path = ''`, revoked from `public`, `anon` and `authenticated` and
granted to `service_role` only.

**Why the prune keeps one pushed quiet stretch.** A signal that still holds is recomputed every hour, so a row 30 days
stale is a key that cannot come back: its date, month, attack or stage has passed. The quiet tracker is the exception. Its
key is `quiet:<last check-in>`, and once that check-in leaves the 90-day records window the same stretch reads as
`quiet:never`. The monitor drops `quiet:never` when the push log holds a pushed dated quiet stretch (`withoutRepeatedQuiet`),
and `claim_signal_push` checks the same, so the newest such row must outlive the prune. Keeping only the newest bounds it to
one row per user. The cost: a stretch whose dated key was never pushed (a cap of 0 for months) and that follows an older
pushed one is not pushed as `quiet:never` either, which errs on the side of fewer pushes.

## Trusted contacts

`20261211120100_trusted_contacts.sql` lets a person share their own record, read-only, with someone they choose
([`architecture.md`](architecture.md#trusted-contacts)). It adds two tables, one profile column
([`shared_name`](#publicprofiles)), two consent kinds ([consent versions](#consent-versions)) and five client
functions, and changes no other table's policy: a contact reads another person's data only through `shared_record`.
`20261212120100_care_log.sql` adds a role to each grant, the texts that cover writing, `set_contact_role`,
`accept_writing`, a fifth argument to `invite_contact` and three keys to `shared_record`, besides the care log's table
and its two functions ([the care log](#the-care-log)). `20261227120100_care_daily.sql` adds the part `daily`, two more
keys to `shared_record` and the daily sheet's table and two functions ([the daily sheet](#the-daily-sheet)).
`20261228120000_care_medications.sql` adds two more keys again and the medication list's two tables and four functions
([the care record's medications](#the-care-records-medications)): fifteen client functions in all, and still no policy
for a contact.

| Object | Contract |
| --- | --- |
| `public.care_contacts` | One row per invitation. `id uuid` pk (`gen_random_uuid()`); `user_id`, the owner of the record (cascade from `auth.users`); `member_id`, the contact, null until they accept (cascade from `auth.users`; a check keeps it from being the owner); `owner_label`, what the owner calls the contact (1 to 40 characters, trimmed); `status` (`invited`, `active`, `revoked`, `left` or `cancelled`, default `invited`); `code_hash`, the SHA-256 of the code in hex (`^[0-9a-f]{64}$`), present exactly while the status is `invited`; `code_expires_at`; `invited_at`, `accepted_at`, `ended_at` and `last_viewed_at`; `owner_consent_version` with `owner_locale` and `member_consent_version` with `member_locale`, the text each side agreed to and its language; `role`, `viewer` (the default) or `writer`, set only by `invite_contact` and `set_contact_role`. Three checks keep a row whole: a grant that was ever live (`active`, `revoked` or `left`) has its `member_id`, `accepted_at` and the contact's version and locale, the proof of their consent; an `invited` or `cancelled` row has no `member_id`; and a row that is neither `invited` nor `active` has `ended_at`, which the prune's 90 days count from. Indexes: `(user_id)`, `(member_id)`, unique `(code_hash) where code_hash is not null`, and unique `(user_id, member_id) where status = 'active'`, one live grant per pair. |
| `care_contacts` access | RLS on with one policy, `care_contacts_select_own` (`user_id = (select auth.uid())`): the owner selects their own rows and a contact selects none, not even the grant they hold. Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated` on thirteen columns, every one but `code_hash`, `member_id` and `member_locale` (`role` joined with the care log), so the owner reads neither the code's hash nor what is the contact's own, their user id and their language (`42501`). No client write: the functions below are its only writers. |
| `public.care_access_log` | `contact_id` (references `care_contacts`, `on delete cascade`), `viewed_on date`, `user_id` (the owner, cascade from `auth.users`); primary key `(contact_id, viewed_on)`: one row per contact per day they looked, the day counted in the owner's time zone. Index `(user_id)`. RLS on with `care_access_log_select_own` on `user_id`; `select` granted to `authenticated`, every write revoked, `anon` nothing. Written only by `shared_record`. |
| `private.shares_part(p_following text[], p_part text) returns boolean` | `immutable`, `search_path = ''`, no client execute. Whether a part of the summary goes with what the owner follows: `episodes`, `medications` and `checkins` with `migraine`, `habitDays` with `brain_health`, `moments` and `daily` with `care_record` (re-created by the care log's migration, and by the daily sheet's), anything else false. It is the server's copy of which condition declares which module; `scripts/__tests__/schema-parity.test.ts` holds it equal to the registry. |
| `private.part_since(p_part text) returns text` | `immutable`, no client execute. The `share` version that brought each part of the summary: `daily` is `2026-12-27`, `moments` `2026-12-12`, every other part `2026-12-11`. A part is sent to a grant whose `owner_consent_version` is that version or later (versions are ISO dates and compare as text), so a grant keeps what its own text covered and a later text takes nothing away. |

The functions are `security definer` with `search_path = ''`, raise `42501` with no signed-in user, are revoked from
`public` and `anon` and granted to `authenticated`. Each reads the caller from `auth.uid()`: none takes or returns a
user id.

| Function | Contract |
| --- | --- |
| `invite_contact(p_label text, p_shared_name text, p_version text, p_locale app_language, p_role text default 'viewer') returns jsonb` | The owner invites. The care log's migration replaced the four-argument form with this one, the role last with a default, so every earlier call still works. `22023` for a null locale, a `p_version` that is not a `share` row of `consent_texts`, a role other than `viewer` or `writer`, a `writer` under a text older than `private.part_since('moments')`, a label or a shared name that is null or not 1 to 40 characters once trimmed, or a caller who has not finished onboarding. It locks the caller's `profiles` row, so two invitations at once cannot both pass the counts, and raises `P0003` when the caller already has 5 live grants and unexpired invitations together, and `P0004` when they have made 10 invitations in the last 24 hours, whatever became of them (inviting and cancelling in a loop would otherwise mint codes without end). Then it sets `profiles.shared_name`, draws the code (8 characters from the 30 of `ABCDEFGHJKMNPQRSTVWXYZ23456789`, which has no I, L, O, U, 0 or 1, each from a random byte below 240 so none is favoured), inserts the grant with the code's hash, an expiry 48 hours on, the owner's version and locale and the role, and appends a `share` consent event. A code whose hash a live invitation already holds is caught inside the function and another is drawn, so the unique index never tells a caller that a hash exists. It answers `{ id, code, expiresAt }`: the one time the code leaves the database. |
| `accept_invite(p_code text, p_version text, p_locale app_language) returns text` | The contact accepts. `22023` for a null locale, a `p_version` that is not a `share_member` row, or a caller who has not finished onboarding: a contact is someone who accepted the terms and finished setup, as `invite_contact` asks of the owner, and such a refusal spends neither the code nor a try. Past those it answers a word instead of raising, because a raise would roll back the count of a wrong code. It locks the caller's `profiles` row, so tries sent together run one at a time and each reads the count the one before left. `locked` when the caller's `invite_code` counter for the UTC day is already 5, whatever the code. The code is read as typed (anything but letters and digits dropped, then upper case), and matched by its hash against an `invited` row that has not expired, is not the caller's own and does not come from someone who already shares with the caller. No match answers `refused`, the same word for a wrong, used, expired, own or repeated code, after one `invite_code` unit through `consume_quota` ([AI quotas](#ai-quotas)). A match sets `member_id`, `status = 'active'`, `accepted_at`, the contact's version and locale, clears `code_hash`, appends a `share_member` consent event and answers `accepted`. |
| `end_contact(p_id uuid) returns void` | Either side ends it. `P0002` when the row is not the caller's as owner or as contact. A row that is neither `invited` nor `active` is left as it is, so a repeat changes nothing. The owner's call makes an invitation `cancelled` and a live grant `revoked`, clears `code_hash` and appends a `share` event with `granted = false`; the contact's makes it `left` and appends a `share_member` event with `granted = false`. Both stamp `ended_at`, and the event carries the version and locale kept on the row. |
| `shared_with_me() returns table (id uuid, shared_name text, since timestamptz)` | `stable`. The caller's active grants as a contact: the grant's id, the name the owner chose to show and `accepted_at`, oldest first. |
| `shared_record(p_id uuid) returns jsonb` | The one way a contact reads another person's record. Null unless `p_id` is an `active` grant whose contact is the caller: a pending, revoked, left or cancelled grant, someone else's and an unknown id all read the same. The check and the `last_viewed_at` stamp are one `update … returning`, so a read that waits on a revocation sees the revoked row and answers null. It then inserts the day's `care_access_log` row (a second look the same day adds none) and answers the summary below. Since the caregiving migration it is a thin function over `private.shared_record_all` (the summary as built, out of every client's reach) that keeps of `following` only the ids with a part to share (`private.shared_ids`, from `private.shares_part`): a contact is never told that the owner cares for someone. |
| `set_contact_role(p_id uuid, p_role text, p_version text, p_locale app_language) returns void` | The owner sets what a contact can do, and agrees to the `share` text `p_version` for that contact. `22023` for a null locale, an unpublished `share` version, a role other than `viewer` or `writer`, a `writer` under a text older than `private.part_since('moments')`, or a version older than the one the grant holds (a grant never goes back to an earlier text); `P0002` unless the row is the caller's `invited` or `active` grant, which it locks. It sets the role, `owner_consent_version` and `owner_locale` and appends a `share` consent event, so it is also how a grant made under `2026-12-11` gains the moments, and one made under either earlier text the daily sheet. Lowering a writer to `viewer` holds from their next `log_moment`, `save_care_day`, `save_care_medication` or `log_care_dose`, each of which reads the grant under a lock this update holds. |
| `accept_writing(p_id uuid, p_version text, p_locale app_language) returns void` | The contact agrees to the `share_member` text that says what writing means. `22023` for a null locale, an unpublished `share_member` version or one older than the grant holds; `P0002` unless the row is an `active` grant whose contact is the caller, which it locks. It sets `member_consent_version` and `member_locale` and appends a `share_member` consent event. A contact is asked only for a part their own text does not cover yet: one who accepted the code under `2026-12-12` writes moments unasked, and agrees to `2026-12-27` once before their first daily sheet or their first note of the medications, whichever they open first. |

`shared_record` answers exactly `{ sharedName, following, today, role, writing, dailyWriting, episodes, medications, checkins, habitDays, moments, careDays, careMedications, careDoses }`. Every
date in it is already the owner's calendar day, counted in their profile's zone (`UTC` without one), and `today` is
their local date; the zone itself and every instant stay in the database.

| Field | Rows |
| --- | --- |
| `sharedName`, `following` | The owner's `shared_name` and what they follow, which the phone turns into the sections it shows. |
| `role`, `writing` | The grant's role, and whether its contact can write now, by `private.care_writing`, the rule `log_moment` applies: `no` (a viewer, an owner's text older than the moments' or an owner who does not follow `care_record`), `consent` (a writer whose own text is older than the moments', who is asked to agree first) or `yes`. |
| `dailyWriting` | Whether its contact can fill the daily sheet, keep the medication list and note what was given now, by `private.daily_writing`, the rule `save_care_day`, `save_care_medication` and `log_care_dose` apply: the same three words as `writing`, counted against the text that brought the daily part ([the daily sheet](#the-daily-sheet)). |
| `episodes` | `{ localDate, minutes, intensity }` for attacks started in the last 90 days, newest first: the day it started, its length in whole minutes (null while it is open) and its intensity. |
| `medications` | `{ name, doseDaysThisMonth }` for each medication not archived, by name; the count is the distinct local days with a dose of it this calendar month. |
| `checkins` | `{ localDate, sleepBand, stress }` for the last 14 local days, today included, oldest first. |
| `habitDays` | `{ localDate, activityMinutes, vigorous, social, mental }` from this week's Monday to today, oldest first. |
| `moments` | `{ id, localDate, dayPart, kinds, distress, before, helped, length, note, mine }` for the moments of the last 90 local days, today included, newest first: the moment's own id (so its author can remove it), its catalog keys, the note its author wrote, and `mine`, true only for a moment this grant wrote. Never who wrote it, its label, the owner's id or an instant. Sent only while the owner follows `care_record` and the grant's `owner_consent_version` is `private.part_since('moments')` or later; null otherwise ([the care log](#the-care-log)). |
| `careDays` | `{ localDate, sleep, ate, drank, pain, fell, hitHead }` for the daily sheets of the last 90 local days, today included, newest first: the day and its answers, null for one nobody gave. Never who saved it, its label, an id or an instant. Sent only while the owner follows `care_record` and the grant's `owner_consent_version` is `private.part_since('daily')` or later; null otherwise ([the daily sheet](#the-daily-sheet)). |
| `careMedications` | `{ id, name, doseText, sinceMonth, retiredOn }` for every entry of the care record's medication list, by name, the retired ones included, since an answer in the window may be for one: the entry's own id (by which a writer notes a dose or edits the entry, and which names nothing else), its name, the dose text as it was written (null without one), the month it is taken since (`YYYY-MM` or null) and the owner's day it was retired (null while it is on the list). Never who saved it, its label, the owner's id or an instant. Sent under the same rule as `careDays`; null otherwise ([the care record's medications](#the-care-records-medications)). |
| `careDoses` | `{ medicationId, localDate, dayPart, status }` for the answers of the last 90 local days, today included, newest first, then by part of the day and entry: which entry, the day, the part of the day and the answer (`given`, `not_given` or `refused`). Never who noted it or its label. Sent under the same rule as `careDays`; null otherwise. |

A part is null while `private.shares_part` says the owner follows nothing it belongs to, and `[]` when they do and have
no row, so what a person stops following stops being shared at the next read; the moments, the daily sheets, the
medication list and its answers are also null
for a grant whose text predates them. The summary never holds the owner's notes, the cabinet's `dose_text` (`medications.dose_text`; the care record's list shares its own), a medication's kind, a trigger or
any other tag, alcohol or tobacco, an agent note, a signal, the area, the time zone, a clock time, the email, who wrote
a moment, saved a sheet or a list entry or noted an answer, or an id of any row or user but a moment's own and a list
entry's own.

`prune_expired_caches()` is redefined with the earlier deletes unchanged, plus `care_contacts` rows whose `ended_at`
(or, for an invitation nobody used, `code_expires_at`) is over 90 days old and `care_access_log` rows whose
`viewed_on` is over 90 days before today's UTC date. Until then an ended grant is history the owner's export keeps.
An invitation past its expiry keeps the status `invited` and its hash until that prune; it can no longer be accepted
and no longer counts toward the 5.

**The pins.** Both tables are in `account.test.sql`'s `pinned_user_tables` and in `export-data`'s `EXPORTED_TABLES`
([account deletion and export](#account-deletion-and-export)). `api_audit.test.sql` pins the fifteen functions among the
client functions and `care_access_log SELECT` among the table grants; `care_contacts` is absent from that list because
its `select` is a column grant, which `contacts.test.sql` pins by the three columns it leaves out and
`care_log.test.sql` by `role`, which it includes. `contacts.test.sql`, `care_log.test.sql`, `care_daily.test.sql`,
`care_medications.test.sql` and `carer_checks.test.sql` each pin the summary's fourteen keys.

## The care log

`20261212120000_care_moment_quota.sql` adds the `care_moment` quota kind alone, and `20261212120100_care_log.sql` the
rest: the third condition, `care_record`, in `profiles_following_check` (three ids at most), the two consent texts of
`2026-12-12`, the grants' role and its functions ([trusted contacts](#trusted-contacts)), and the difficult moments a
contact writes in the owner's record ([`architecture.md`](architecture.md#the-care-log)). No existing table's policy
changes: a contact writes only through `log_moment` and reads only through `shared_record`.

| Object | Contract |
| --- | --- |
| `public.care_moments` | One row per moment, in the owner's record. `id uuid` pk, made by the writer's phone; `user_id`, the owner (cascade from `auth.users`); `author_contact_id`, the grant that wrote it (references `care_contacts`, `on delete set null`); `author_label`, the owner's label for that contact, copied at writing (1 to 40 characters); `local_date`, the owner's calendar day; `day_part` (a key of `care_keys('day_parts')`); `kinds`, one to three keys of `care_keys('kinds')`, none twice; `distress` 1 to 3, as observed in the person; `before` and `helped`, zero or more keys of their catalogs, none twice (default `{}`); `length` (null or a key of `care_keys('lengths')`); `note` (null, or 1 to 280 characters with no leading or trailing space); `created_at`. Indexes `(user_id, local_date desc)` and `(author_contact_id)`. |
| `care_moments` access | RLS on with one policy, `care_moments_select_own` (`user_id = (select auth.uid())`): the owner selects their own rows and a contact selects none. Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated` on twelve columns, every one but `author_contact_id`, so not even the owner reads which grant wrote a moment (`42501`). No client write: `log_moment` inserts, `remove_moment` and the cascade delete. |
| `public.care_keys(p_catalog text) returns text[]` | `immutable`, `search_path = ''`. The care record's eight catalogs, a moment's five (`kinds`, `before`, `helped`, `day_parts`, `lengths`), the daily sheet's two (`sleep`, `intake`, added when the daily sheet's migration re-created it) and the answers for a dose (`dose_status`, added when the medication list's did), the server's copy of the pack's, which `scripts/__tests__/schema-parity.test.ts` holds equal key for key and in order. A catalog change is a migration that replaces it. |
| `public.care_subset(p_values text[], p_catalog text) returns boolean` | `immutable`. True when every value is in the catalog and none is repeated. Both live in `public`, executable by the service role only and by no client: the table's checks call them, and a check runs as the role that writes, which is `log_moment`'s owner or the service role, and the service role cannot reach `private`. |
| `private.care_writing(p_role text, p_owner_version text, p_member_version text, p_following text[]) returns text` | `immutable`, no client execute. `no` unless the role is `writer`, the owner's version is `private.part_since('moments')` or later and the owner follows `care_record`; then `consent` while the contact's version is older than that, else `yes`. `log_moment` writes only on `yes`, and `shared_record` reports the same word as `writing`. |

The two functions are `security definer` with `search_path = ''`, raise `42501` with no signed-in user, are revoked
from `public` and `anon` and granted to `authenticated`.

| Function | Contract |
| --- | --- |
| `log_moment(p_id uuid, p_moment jsonb) returns text` | The one way a contact writes. `p_moment`'s keys are checked with `private.check_keys` (`id`, `local_date`, `day_part`, `kinds`, `distress`, `before`, `helped`, `length`, `note`); an unknown key is `22023`. It locks the caller's `profiles` row, so saves sent together run one at a time, and answers `refused` for a caller who has not finished onboarding. It reads the grant `for share`, so it waits on a revocation or a role change and then reads the row as it is: `refused` unless `p_id` is an `active` grant whose contact is the caller and `private.care_writing` says `yes`. A moment the care log does not accept raises `22023`: no id, day, part or distress, a day after the owner's today (in their profile's zone) or 90 days before it or earlier, a key outside its catalog or repeated, no kind or more than three, a distress outside 1 to 3, an unknown length or a note over 280 characters once trimmed (a blank note is stored as null). An id that already exists answers `saved` when this grant wrote it, with nothing written and no unit spent, and `refused` otherwise, so an id says nothing about another grant's moment. Then one `care_moment` unit through `consume_quota`, 30 a UTC day (`DAILY_LIMITS.care_moment`), `limit` past it; then the insert with the owner's label for the author, and `saved`. |
| `remove_moment(p_moment_id uuid) returns boolean` | Deletes the moment when the caller is its owner, or the contact of the `active` grant that wrote it; true when a row went. Anyone else, a contact whose grant ended and an unknown id get false. |

**What stays.** `author_contact_id` is set null when the grant it names is deleted: by the 90-day prune of an ended
grant, or by the cascade when the contact deletes their account. The moment stays in the owner's record with its
`author_label`. The owner's deletion takes every moment (cascade on `user_id`).

**The pins.** `care_moments` is the 18th table in `account.test.sql`'s `pinned_user_tables` and in `export-data`'s
`EXPORTED_TABLES`, exported without `author_contact_id` ([account deletion and export](#account-deletion-and-export)).
`api_audit.test.sql` pins `log_moment` among the client functions and the `jsonb` RPCs, and `set_contact_role`,
`accept_writing` and `remove_moment` among the client functions; `care_moments` is absent from its table grants
because its `select` is a column grant, which `care_log.test.sql` pins. `schema-parity.test.ts` pins `care_keys` to the
pack, the `moments` row of `private.shares_part` to the condition that declares `carelog`, and `log_moment`'s lock
before its look and its count, its limit, its window and its note length, and `shared_record`'s window, to the pack's
`windowDays` and `noteMax` and `DAILY_LIMITS.care_moment`.

## The daily sheet

`20261227120000_care_entry_quota.sql` adds the `care_entry` quota kind alone, and `20261227120100_care_daily.sql` the
rest: the three consent texts of `2026-12-27` ([consent versions](#consent-versions)), a part of the summary of its
own, `daily`, the sheet's two catalogs, its table and its two functions, and two keys in `shared_record`
([`architecture.md`](architecture.md#the-care-log)). A contact who may write fills one sheet a day in the owner's care
record, and every contact whose grant covers the daily part reads the sheets. No existing table's policy changes: a
contact fills a sheet only through `save_care_day` and reads one only through `shared_record`.

| Object | Contract |
| --- | --- |
| `public.care_days` | One row per owner and day, with primary key `(user_id, local_date)`. `user_id`, the owner (cascade from `auth.users`); `local_date`, the owner's calendar day; `author_contact_id`, the grant that saved it last (references `care_contacts`, `on delete set null`); `author_label`, the owner's label for that contact, copied at each save (1 to 40 characters); `sleep` (null or a key of `care_keys('sleep')`: `well`, `woke_often`, `hardly_slept`); `ate` and `drank` (null or a key of `care_keys('intake')`: `well`, `little`, `almost_nothing`); `pain`, `fell` and `hit_head` (null, true or false); `updated_at`. Two checks keep a row whole: `care_days_head_needs_fall` (`hit_head` is null unless `fell` is true) and `care_days_has_answer` (at least one of `sleep`, `ate`, `drank`, `pain` and `fell` is answered). No free text. Index `(author_contact_id)`; the primary key, which `user_id` leads, serves the owner's reads. |
| `care_days` access | RLS on with one policy, `care_days_select_own` (`user_id = (select auth.uid())`): the owner selects their own rows and a contact selects none. Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated` on ten columns, every one but `author_contact_id`, so not even the owner reads which grant saved a sheet (`42501`). No client write: `save_care_day` inserts, updates and deletes, and `remove_care_day` and the cascade delete. |
| The part `daily` | `private.part_since('daily')` is `2026-12-27`, `private.shares_part` gives the part to `care_record`, and `private.shared_ids` lists it with the other parts, so `care_record` stays among the ids the summary's `following` names ([trusted contacts](#trusted-contacts)). It covers the summary's `dailyWriting` and `careDays` and the filling of a sheet, and, since the medication list's migration, `careMedications` and `careDoses` and the keeping of the list and its answers ([the care record's medications](#the-care-records-medications)). A grant whose `owner_consent_version` is older keeps its moments and its writing of moments and gets none of those keys until the owner confirms the newer text for that contact (`set_contact_role`). |
| `private.daily_writing(p_role text, p_owner_version text, p_member_version text, p_following text[]) returns text` | `immutable`, `search_path = ''`, no client execute. `private.care_writing`'s rule against the text that brought the daily part: `no` unless the role is `writer`, the owner's version is `private.part_since('daily')` or later and the owner follows `care_record`; then `consent` while the contact's version is older than that, else `yes`. A null role, version or list reads as `no`. `save_care_day`, a writer's `remove_care_day`, a writer's `save_care_medication`, `log_care_dose` and a writer's `remove_care_dose` act only on `yes`, and `shared_record` reports the same word as `dailyWriting`. |

The two functions are `security definer` with `search_path = ''`, raise `42501` with no signed-in user, are revoked
from `public` and `anon` and granted to `authenticated`.

| Function | Contract |
| --- | --- |
| `save_care_day(p_id uuid, p_day jsonb) returns text` | The one way a contact fills or corrects a sheet. `p_day`'s keys are checked with `private.check_keys` (`local_date`, `sleep`, `ate`, `drank`, `pain`, `fell`, `hit_head`); an unknown key is `22023`. It locks the caller's `profiles` row, so saves sent together run one at a time, and answers `refused` for a caller who has not finished onboarding. It reads the grant `for share`, so it waits on a revocation or a role change and then reads the row as it is: `refused` unless `p_id` is an `active` grant whose contact is the caller and `private.daily_writing` says `yes`. A sheet it does not accept raises `22023`: no day, a day after the owner's today (in their profile's zone), an answer outside its catalog, or a `pain`, `fell` or `hit_head` that is not true, false or null. A day seven days before the owner's today or earlier answers `closed`: a writer fills or corrects today and the six days before it (the pack's `sheet.editDays`). Then it takes `pg_advisory_xact_lock` on the owner and the day, so the read and the write below are one step for every writer, reads the stored sheet and merges: a key that is present sets that answer, a JSON null clears it, and an absent key leaves it, so a form opened before someone else saved cannot erase their answers. `hit_head` goes with the fall: it is cleared whenever the merged `fell` is not true, and a true `hit_head` sent without a fall is `22023`. Then one `care_entry` unit through `consume_quota`, 200 a UTC day per caller (`DAILY_LIMITS.care_entry`), `limit` past it. A merge that leaves no answer deletes the row; any other upserts it with this grant and the owner's label for it and stamps `updated_at`. Both answer `saved`. |
| `remove_care_day(p_local_date date, p_id uuid default null) returns boolean` | True when a sheet was removed. Without `p_id` it is the owner's call: it deletes the caller's own sheet of that day, of any age, while they follow `care_record` (`private.shares_part(following, 'daily')`). With `p_id` it is a writer's: it reads the grant `for share` and deletes the owner's sheet of that day only when `p_id` is an `active` grant whose contact is the caller, `private.daily_writing` says `yes` and the day is the owner's today or one of the six before it. Anyone else, a viewer, a contact whose grant ended, a closed day and a day with no sheet get false. On either path it first takes the advisory lock `save_care_day` takes for that owner and day, so a save in flight finishes first and a sheet removed is not written back. |

**What stays.** `author_contact_id` is set null when the grant it names is deleted: by the 90-day prune of an ended
grant, or by the cascade when the contact deletes their account. The sheet stays in the owner's record with its
`author_label`. No prune removes a sheet: it is kept until the owner or a writer removes it, and the owner's deletion
takes every one (cascade on `user_id`). A sheet from a time the owner followed the care record is kept while they do
not, unshared and closed to both functions, and is back when they follow it again.

**The pins.** `care_days` is the 20th table in `account.test.sql`'s `pinned_user_tables` and in `export-data`'s
`EXPORTED_TABLES`, exported as `careDays` without `author_contact_id`
([account deletion and export](#account-deletion-and-export)). `api_audit.test.sql` pins `save_care_day` among the
client functions and the `jsonb` RPCs (the eighth) and `remove_care_day` among the client functions; `care_days` is
absent from its table grants because its `select` is a column grant, which `care_daily.test.sql` pins.
`schema-parity.test.ts` pins `care_keys` to the pack's catalogs (eight since the medication list), the `daily` row of `private.shares_part` to the
condition that declares `carelog`, `private.part_since` to `SHARE_PARTS` in `src/account/consent.ts`, and
`save_care_day`'s lock before its look and its count, its limit (`DAILY_LIMITS.care_entry`), its and
`remove_care_day`'s editing days (the pack's `sheet.editDays`) and `shared_record`'s window for the sheets
(`windowDays`).

## The care record's medications

`20261228120000_care_medications.sql` adds the care record's own medication list and what was noted for it: two
tables, four functions, one more catalog in `care_keys` (`dose_status`) and two keys in `shared_record`
([`architecture.md`](architecture.md#the-care-log)). It needs no consent text and no quota kind of its own: the list
and its answers belong to the part `daily` ([the daily sheet](#the-daily-sheet)), whose `2026-12-27` texts already
name them, and each save spends a `care_entry` unit. The owner and the contacts who may write keep one list in the
owner's record, a writer notes one answer per medicine, day and part of the day, and every contact whose grant covers
the daily part reads both. The list is a record of what people wrote: nothing reads a schedule from it, and migraine's
`medications` and `doses` are other tables with other rules. No existing table's policy changes: a contact changes the
list only through `save_care_medication`, notes an answer only through `log_care_dose` and reads both only through
`shared_record`.

| Object | Contract |
| --- | --- |
| `public.care_medications` | One row per medicine, in the owner's record. `id uuid` pk, made by the phone, so a save sent twice is one entry; `user_id`, the owner (cascade from `auth.users`); `author_contact_id`, the grant that saved it last (references `care_contacts`, `on delete set null`), and `author_label`, the owner's label for that contact, copied at each save (1 to 40 characters), both null when the owner saved it; `name` (1 to 60 characters, one line: trimmed, with no tab, line break or other control character); `dose_text` (null, or 1 to 60 characters under the same rule), the dose as the prescription says, a record and never an instruction; `since_month` (null or `YYYY-MM` from `1900-01` on, a month and never a day); `retired_on`, the owner's calendar day the entry was retired, null while it is on the list; `created_at`, `updated_at`. Indexes `(user_id)` and `(author_contact_id)`. |
| `care_medications` access | RLS on with one policy, `care_medications_select_own` (`user_id = (select auth.uid())`): the owner selects their own rows and a contact selects none. Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated` on nine columns, every one but `author_contact_id`, so not even the owner reads which grant saved an entry (`42501`). No client write: `save_care_medication` inserts and updates, and `remove_care_medication` and the cascade delete. |
| `public.care_doses` | One answer per medicine, day and part of the day, with primary key `(medication_id, local_date, day_part)`. `medication_id` (references `care_medications`, `on delete cascade`: an entry's answers go with it); `local_date`, the owner's calendar day; `day_part` (a key of `care_keys('day_parts')`); `user_id`, the owner (cascade from `auth.users`); `status` (a key of `care_keys('dose_status')`: `given`, `not_given`, `refused`); `author_contact_id`, the grant that saved it last (references `care_contacts`, `on delete set null`); `author_label`, the owner's label for that contact, copied at each save (1 to 40 characters, never null: only a contact notes an answer); `updated_at`. No free text. Indexes `(user_id, local_date desc)` and `(author_contact_id)`. A medicine given twice in one part of a day has one answer. |
| `care_doses` access | RLS on with one policy, `care_doses_select_own` (`user_id = (select auth.uid())`): the owner selects their own rows and a contact selects none. Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated` on seven columns, every one but `author_contact_id` (`42501`). No client write: `log_care_dose` inserts and updates, and `remove_care_dose` and the cascades delete. |

The four functions are `security definer` with `search_path = ''`, raise `42501` with no signed-in user, are revoked
from `public` and `anon` and granted to `authenticated`.

| Function | Contract |
| --- | --- |
| `save_care_medication(p_medication jsonb, p_id uuid default null) returns text` | The one way the list changes: it adds one entry, or replaces its name, dose text and month, by the id the phone made. `p_medication`'s keys are checked with `private.check_keys` (`id`, `name`, `dose_text`, `since_month`, `retired`); an unknown key is `22023`. It locks the caller's `profiles` row, so saves sent together run one at a time, and answers `refused` for a caller who has not finished onboarding. Without `p_id` it is the owner's call, on their own list, while they follow `care_record` (`private.shares_part(following, 'daily')`). With `p_id` it is a writer's: it reads the grant `for share`, so it waits on a revocation or a role change and then reads the row as it is, and answers `refused` unless `p_id` is an `active` grant whose contact is the caller and `private.daily_writing` says `yes`. An entry it does not accept raises `22023`: no id or name, a name or a dose text that is empty, over 60 characters, not trimmed or holding a control character (the pack's `medications.nameMax` and `doseTextMax`; no dose text is a null), a `since_month` that is not `YYYY-MM`, is before `1900-01` or is after the owner's current month (in their profile's zone), or a `retired` that is not true or false. Then it takes `pg_advisory_xact_lock` on the owner (`care_meds:<owner>`), so the look, the count and the write below are one step for everyone who keeps that list. An id that belongs to another record answers `refused`, and that row is never touched. An entry coming onto the list, new or put back from retired, answers `full` when the list already holds 30 entries not retired (the pack's `medications.listMax`); a retired entry does not count, and an entry already on a full list is still edited. A new entry of any kind, retired or not, also answers `full` when the record already keeps 200 entries in all (`medications.keptMax`), so the retired ones a record keeps have an end too; one of the 200 is still edited. Then one `care_entry` unit through `consume_quota`, 200 a UTC day per caller (`DAILY_LIMITS.care_entry`), `limit` past it. The upsert sets the name, the dose text and the month as sent, this grant and the owner's label for it (both null for the owner's own save) and stamps `updated_at`; `retired: true` stamps `retired_on` with the owner's today once and keeps an earlier stamp, and `retired: false` clears it. A save that does not say `retired` leaves the entry on the list or off it, as it was, so a form opened before someone retired the entry does not put it back; a new entry starts on the list. It answers `saved`. |
| `remove_care_medication(p_medication_id uuid) returns boolean` | The owner only: it deletes the caller's own entry while they follow `care_record`, and the entry's answers go with it (the cascade). True when an entry was deleted. A writer, a viewer, the owner of another record, an owner who no longer follows the care record and an unknown id get false. |
| `log_care_dose(p_id uuid, p_dose jsonb) returns text` | The one way an answer is noted, a writer's only: the owner has no call for it. `p_dose`'s keys are checked with `private.check_keys` (`medication_id`, `local_date`, `day_part`, `status`); an unknown key is `22023`. It locks the caller's `profiles` row, answers `refused` for a caller who has not finished onboarding, and reads the grant `for share`: `refused` unless `p_id` is an `active` grant whose contact is the caller and `private.daily_writing` says `yes`. An answer it does not accept raises `22023`: no entry, day, part or status, a day after the owner's today, or a part or a status outside its catalog. A day seven days before the owner's today or earlier answers `closed` (the pack's `sheet.editDays`, the daily sheet's). It then reads the entry `for share`, so it waits on a retirement or a deletion in flight and reads the entry as it is: `closed` too when the entry is retired, deleted or not of that record, so a tap on a list that changed under an open form writes nothing. Then one `care_entry` unit, `limit` past it; a `closed` or `refused` answer spends none. The upsert sets the status, this grant and the owner's label for it and stamps `updated_at`: a later save for the same medicine, day and part replaces the answer and the label. It answers `saved`. |
| `remove_care_dose(p_medication_id uuid, p_local_date date, p_day_part text, p_id uuid default null) returns boolean` | True when an answer was removed. Without `p_id` it is the owner's call: it deletes the caller's own answer for that entry, day and part, of any age, while they follow `care_record`. With `p_id` it is a writer's: it reads the grant `for share` and deletes the owner's answer only when `p_id` is an `active` grant whose contact is the caller, `private.daily_writing` says `yes` and the day is the owner's today or one of the six before it; an answer for a retired entry inside those days is removed too, as a correction of what was noted. Anyone else, a viewer, a contact whose grant ended, a closed day, an entry of another record and a key with no answer get false. |

**What stays.** `author_contact_id` is set null, on an entry and on an answer, when the grant it names is deleted: by
the 90-day prune of an ended grant, or by the cascade when the contact deletes their account. The entry or the answer
stays in the owner's record with its `author_label`. No prune removes either: an entry is kept, retired or not, until
the owner deletes it, an answer until the owner or a writer removes it or its entry is deleted, and the owner's
deletion takes every one (cascade on `user_id`). A list from a time the owner followed the care record is kept while
they do not, unshared and closed to the four functions, and is back when they follow it again.

**The pins.** `care_medications` and `care_doses` are the 21st and 22nd tables in `account.test.sql`'s
`pinned_user_tables` and in `export-data`'s `EXPORTED_TABLES`, exported as `careMedications` and `careDoses` without
`author_contact_id` ([account deletion and export](#account-deletion-and-export)). `api_audit.test.sql` pins the four
functions among the client functions, and `save_care_medication` and `log_care_dose` among the `jsonb` RPCs (the ninth
and tenth); both tables are absent from its table grants because their `select` is a column grant, which
`care_medications.test.sql` pins. `schema-parity.test.ts` pins `care_keys` to the pack's eight catalogs
(`medications.doseStatus` the eighth), both functions' lock on the caller before the look and the count, their limit
(`DAILY_LIMITS.care_entry`), `save_care_medication`'s lengths, list size and record size (`medications.nameMax`, `doseTextMax`,
`listMax` and `keptMax`, the lengths in the table's checks too) and its lock on the list before it looks for the entry,
`log_care_dose`'s and `remove_care_dose`'s editing days (`sheet.editDays`), `log_care_dose`'s read of the
entry `for share`, and `shared_record`'s window for the answers (`windowDays`).

## Caring for someone

`20261213120000_caregiving.sql` adds the fourth condition, `caregiving`, to `profiles_following_check` (four ids at
most, held equal to the registry by `scripts/__tests__/schema-parity.test.ts`) and the weekly check of the one who
accompanies another person ([`architecture.md`](architecture.md#caring-for-someone)). The check is its author's own
health data, like a habit day: a trusted contact of theirs reads none of it, and `shared_record` has no part for it.

| Object | Contract |
| --- | --- |
| `public.carer_checks` | One row per week. `user_id` (cascade from `auth.users`); `local_date`, the Monday of the week on the caregiver's calendar (`extract(isodow from local_date) = 1`); `sleep`, `own_time`, `overwhelmed` and `health`, each a `smallint` from 0 to 2, the answer's place in the pack's list (no, sometimes, often); `created_at`, `updated_at`. Primary key `(user_id, local_date)`. No score, band or total is stored, and no function computes one. |
| `carer_checks` access | RLS on with one policy, `carer_checks_select_own` (`user_id = (select auth.uid())`). Every privilege is revoked from `anon` and `authenticated`, then `select` is granted to `authenticated`; no client write. |
| `save_carer_check(p_local_date date, p_fields jsonb) returns void` | `security definer`, `search_path = ''`, `42501` with no signed-in user, revoked from `public` and `anon` and granted to `authenticated`; called only through the outbox. `p_fields`'s keys are checked with `private.check_keys` (`sleep`, `own_time`, `overwhelmed`, `health`). `22023` for a date that is not a Monday, is before 2000 or is a week that has not started anywhere (no later than tomorrow's UTC date, since a time zone is at most a day ahead of UTC), and for a check that does not give all four answers from 0 to 2. It inserts the week, or replaces the four answers and stamps `updated_at` when the week exists, so a replay is harmless. |

**The pins.** `carer_checks` is the 19th table in `account.test.sql`'s `pinned_user_tables` and in `export-data`'s
`EXPORTED_TABLES` ([account deletion and export](#account-deletion-and-export)). `api_audit.test.sql` pins
`save_carer_check` among the client functions and the `jsonb` RPCs (the seventh) and `carer_checks SELECT` among the table
grants. `schema-parity.test.ts` holds the RPC's key list equal to the pack's `questions` and the table's answer bound
to its `answers`. `carer_checks.test.sql` covers the rest (below).

## Account deletion and export

`export-data` and `delete-account` need no table of their own ([`api.md`](api.md#export-data)). Deletion is Auth's admin
delete of the `auth.users` row; every `public` table with a `user_id` has an `on delete cascade` foreign key to it, so the
rows go in the same statement. Those tables are exactly 22: `profiles`, `episodes`, `medications`, `doses`, `checkins`,
`habit_days`, `agent_notes`, `entitlements`, `usage_counters`, `signals`, `push_tokens`, `consent_events`, `care_contacts`,
`care_access_log`, `care_moments`, `carer_checks`, `care_days`, `care_medications` and `care_doses`, which `export-data` exports, and `push_claims`, `push_claim_starts` and `push_tickets`, which it
leaves out (transient security and delivery data). `doses.medication_id` references `medications` with NO ACTION, not cascade: its check runs at the end of the
statement, after the cascade has removed the doses too, so the deletion succeeds; RESTRICT would refuse it.
`consent_events` cascade too: consent records are kept as long as the account, and the policy says so.
`care_contacts` cascades from both of its keys to `auth.users`: the owner's deletion takes every grant and invitation
of theirs with its log, and a contact's deletion takes the grants they held out of each owner's list and log.
`care_moments` cascades from its owner, so the owner's deletion takes every moment, while its link to the grant that
wrote it is `on delete set null`: a contact's deletion, or the prune of an ended grant, leaves what they wrote in the
owner's record under its label ([the care log](#the-care-log)). `care_days` is the same, with its link to the grant
that saved a sheet last ([the daily sheet](#the-daily-sheet)), and so are `care_medications` and `care_doses`, with
theirs to the grant that saved an entry or noted an answer last; `care_doses` also cascades from its entry
([the care record's medications](#the-care-records-medications)). A contact's export holds nothing they wrote in another
person's record.

`supabase/tests/account.test.sql` pins all of it. A query over `pg_constraint` finds no `public` table with a `user_id`
lacking the cascade; `set_eq` pins the set of `public` tables with a `user_id` to the 22 names of its `pinned_user_tables`
list; every `public` foreign key to `auth.users` (an `owner_id`, or a second key such as `care_contacts.member_id`) must cascade and sit on a pinned table; and
deleting a user with a row in every table leaves none of theirs and every row of another user. `export-data`'s unit test
reads `pinned_user_tables` from that file and requires `EXPORTED_TABLES` plus `EXCLUDED_TABLES` to equal it, so the two
lists cannot drift: a new user table fails pgTAP until it is pinned, then the unit test until the function exports or
excludes it.

`20261130120100_account_data.sql` changes two functions:

| Function | Change |
| --- | --- |
| `prune_expired_caches()` | Redefined with the earlier deletes unchanged, plus `usage_counters` whose `day` is over 30 days before today's UTC date. |
| `save_signals(…)` | Redefined unchanged but for one exception block: when the upsert breaks `signals_user_id_fkey` (read with `get stacked diagnostics … constraint_name`), because the account was deleted after the monitor read its targets, it answers no rows instead of raising, so the run counts no failure; any other foreign key error is raised again. `claim_signal_push` then finds no token and nothing is sent. |

Not in the cascade: `auth.audit_log_entries`, Auth's own log, which is not linked to the user and keeps the email; the
privacy policy discloses it as the sign-in security logs.

## Database audit

`20261130120300_database_audit.sql` applies the database audit's fixes ([`audits/database.md`](audits/database.md)):

| Change | Why |
| --- | --- |
| Index `consent_events (kind, version)` | Every foreign key has an index on its leading columns, so a change to `consent_texts` never scans the history. |
| `revoke all on sequence push_claim_starts_id_seq from anon, authenticated` | Supabase's default privileges grant every new sequence to the API roles; no client touches the table. |
| Checks `char_length(token) between 1 and 255` on `push_claims`, `push_claim_starts` and `push_tickets` | Server-only copies of a push token, bounded like `push_tokens.token`. |
| `private.to_text_array` returns `'{}'::text[]` | `supabase db lint` (plpgsql_check) flagged the untyped literal; the behavior is unchanged. |
| Job `prune-expired-caches` hourly at :17 | A claim start must live an hour for `push-claim`'s limits, so with an hourly run it is gone within two, the period the policy states; every other period holds to the hour. |

`pnpm db:lint` (`supabase db lint --local --level warning --fail-on warning`) runs in CI's Database job.

## Tests

pgTAP files in `supabase/tests/`, run by `pnpm db:test`. `profiles.test.sql` (37 assertions), `consent.test.sql` (63), `tracking.test.sql` (106), `onboarding_profile.test.sql` (32), `habits.test.sql` (21), `entitlements.test.sql` (29), `quota.test.sql` (26), `companion_data.test.sql` (55), `record_inputs.test.sql` (22), `weather_cache.test.sql` (25), `signals.test.sql` (20), `push_tokens.test.sql` (53), `monitor.test.sql` (59), `account.test.sql` (17), `api_audit.test.sql` (41), `database_audit.test.sql` (20), `contacts.test.sql` (84), `care_log.test.sql` (111), `care_daily.test.sql` (83), `care_medications.test.sql` (153) and `carer_checks.test.sql` (27): 1,084 in 21 files. `profiles.test.sql` covers
the signup row and its defaults, own-row visibility, the update grants and each refused column,
both RPCs including the repeat and withdrawal cases, the value checks, function privileges for
`anon` and `authenticated`, and the refused insert and delete. `consent.test.sql` covers both consent tables (RLS, the seeded versions, both terms versions and the sharing ones of the three dates included, the
version and kind checks, the history index), the dropped old signatures, the RPCs' `security definer` and empty
`search_path`, every refused `accept_terms` (a missing box, an unpublished version, no locale) leaving no version and no
event, one event per call, the stamps kept within a version and set again for a new one, a downgrade refused for terms and for an AI grant with
the newer version kept and no event, an AI withdrawal under an older version accepted (the AI off, the newer version
kept, one event naming the older text), a caller with no profile row refused with no event, `set_ai_consent`'s version on a
decline and its refusals (a terms-only version included), another user's history hidden, every refused client write to
the history, the texts and both version columns, `complete_onboarding` refusing stamps without a version, `anon`, and
the cascade on user delete. `tracking.test.sql` covers RLS and the refused direct writes on the four tables, each RPC's idempotency, patch semantics (including a moved start, a start after the end as `23514`, times ten minutes ahead stored as now, a clamped start stopping at the stored end, and times two days ahead as `22023`), ownership (`P0002`), catalog and range errors, and `anon` privileges. `onboarding_profile.test.sql` covers `complete_onboarding`, the trigger catalog check, the priorities and `track_period`; what `following` accepts as the client writes it (an unknown id and more ids than there are conditions as `23514`, brain health alone, both), an onboarded profile refused an empty list while one still in onboarding may hold it, the choice stamp (null on a new profile, set by a write of `following`, kept by a later change, `42501` for a client that writes it), and `family_history` (empty by default, both answers accepted and cleared, and a value outside yes, no and unsure, a null, a key that is no family question and a list each as `23514`). `habits.test.sql` covers `habit_days` (RLS on, user A seeing only A's day, a direct insert, update and delete refused with `42501`) and `save_habit_day`: a second save on a date merging into one row, a correction back to zero, `{}` saved as a row with every default, a date two days ahead accepted and one three days ahead or before 2000 as `22023`, an unknown key as `22023`, 1441 or negative minutes as `23514`, no check-in written, and `anon` refused. `entitlements.test.sql` covers own-row reads, the `updated_at` trigger, each refused write, the boundary at exactly now, `service_role`, the grant and purchase time cases (an expired purchase beside a grant and the reverse), the `42501` for another user, and `anon`. `quota.test.sql` covers the 41st `companion` call refused, `dictation` counted apart, another user's own budget, the day rule (a day three days off and a null day count on the UTC day, one day ahead gets its own counter), a zero or null limit, RLS with no policy, and no execute or select for `anon` or `authenticated`. `companion_data.test.sql` covers the relief checks on `helped` and `did_not_help`, `debriefed` stamping once (a repeat keeps an earlier stamp) and `false` clearing it, a non-boolean `debriefed` as `22023`, a replayed debrief, `set_dose_helped` set, repeated, cleared by omitting `p_helped` and refused on another user's dose, `agent_notes` read-own and its refused direct writes, the 200-character, blank and control-character notes, the 21st note, `delete_agent_note` leaving another user's note, the signed-out `42501`s and `anon`. `record_inputs.test.sql` covers the caller's own episodes, check-ins, doses and medications
(archived included), `hasLocation` turning true once an area is saved, another user's id giving empty lists and a null zone, the
`p_since` cut (an ended attack before it dropped, an open one kept, an older dose dropped, the check-in day before kept), no
`coarse_lat` or `coarse_lon` key or value in the output, `anon` refused and `service_role` granted. `weather_cache.test.sql` covers
RLS on with no policy, the primary key, `anon` and `authenticated` refused a select, insert or delete (and `authenticated` an
update) while the service role reads and writes, the key check (`'4.62,-74.1'`, `'4,-74'` and a prefixed key are `23514`; the
widest cells fit), the prune (a forecast 3 days old goes, one 1 day old stays; run history over 7 days old goes for
`prune-expired-caches` and `monitor` but not another job), the one job at `17 * * * *`, and the function's definer,
`search_path` and refused execute for `public`, `anon` and `authenticated`. `signals.test.sql` covers RLS on with only the
read-own policy, both indexes, user A reading only A's rows (B's not even by its id), refused inserts, updates and deletes
for `authenticated` and refused selects and inserts for `anon`, the service role inserting and stamping a push, a second
`(user_id, cause_key)` as `23505` (the same key for another user is fine), `kind = 'storm'`, an array evidence, an empty
cause and a 161-character key as `23514`, and the cascade from `auth.users`. `push_tokens.test.sql` covers RLS with only the read-own and
delete-own policies, the token index, no preference columns, no client insert or update and no read of `device_secret_hash`,
`anon` refused, `register_push_token` (definer, empty `search_path`, granted to `authenticated` only; both token forms; a bad
token, platform or short secret as `22023`), another account's token under a different secret as `42501` with the holder's row
untouched, the same secret taking the token over, the stored hash, the claim RPCs refused to `anon` and `authenticated` and
granted to the service role, each claim rule (nobody's token, the holder's own, the 10-minute and hourly limits, another claim's
nonce, the 6th attempt, an expired claim, a bad platform, a finish that removes every other claim and row), `prune_expired_caches()`
removing an expired claim and old starts, and the cascade from `auth.users`. `monitor.test.sql` covers the zone trigger as
the signed-in owner writes it (`EST`, `UTC+3`, `Mars/Base` and a `posix/` name are `22023`; `America/Santiago`, `UTC` and null
are saved), `monitor_targets` leaving out a user with no zone, one not onboarded and one with no terms version, one still on the terms from before the daily sheet or one behind a newly published terms text (and keeping one that accepted it) while keeping one outside an empty window, its grants kept by `create or replace`,
`save_signals` keeping `pushed_at` on an upsert, deleting an unpushed row missing from the new set, keeping a pushed one and
answering the push log (the push an hour ago, and one 3 days ago only while its key is in the set), `claim_signal_push`
answering the token and the language once and nothing the second time, nothing for a key already pushed or with no row,
the cap (a push at 08:00 local today blocks a cap of 1, one at 23:30 local yesterday does not), the same cause pushed 22 hours
ago blocking 24 hours but not 20, `quiet:never` after a pushed dated stretch, a user with no token (no row, `pushed_at` still
null) and a zone that is not an IANA name, the tickets (stored once, `22023` for a non-array, receipts due for a ticket 20
minutes old but not 5 minutes or 25 hours, forgotten once checked), `push_tickets`' RLS with no policy and its index, every
monitor function refused to `anon` and `authenticated`, granted to the service role and a definer with an empty
`search_path`, `request_monitor()` owned by `postgres`, without the Vault secrets doing nothing and with them posting once with the header and the
30 s timeout, the job at `5 * * * *`, and the prune (signals 30 days stale go, pushed or not, but the newest pushed quiet
stretch stays; tickets over 2 days old go). `account.test.sql` covers the cascade pin, the pinned set of 22 user tables, every foreign key to `auth.users` cascading from a pinned table,
`doses` → `medications` staying NO ACTION, a deletion of a user with doses on a medication, an open episode and a row in
every table leaving none of theirs and all of another user's, `save_signals` for a deleted user answering and storing
nothing while another foreign key error (a probe key added in the test's transaction) still raises `23503` (still
service-role only, a definer with an empty `search_path`), and the prune of `usage_counters` (31 days old
goes, 30 and 29 stay) with the prune's definer, grants and comment. `database_audit.test.sql` lists, for each rule of the
[database audit](audits/database.md), the objects that break it and requires none: RLS and a primary key on every table,
policies `to authenticated` calling `auth.uid()` only inside a select, `search_path = ''` on every function in `public` and
`private`, no function executable by `PUBLIC`, `anon` executing only `keep_alive` and `authenticated` nothing in `private`, an
index on every foreign key's leading columns, no sequence privilege for a client, no `anon` table or column privilege, no client
write but the profile settings and `push_tokens` deletes, no `timestamp without time zone`, every text column bounded by a check
or a foreign key but the two consent versions, the two jobs as `postgres` with the prune hourly, a row past and a row inside
each period the privacy policy states, the typed `to_text_array`, and `signals.kind` bounded by one check listing exactly the seven signal kinds. `contacts.test.sql`
covers the [trusted contacts](#trusted-contacts) with an owner, a contact, a stranger and an account that only signed
up: RLS on both tables, no client read of `code_hash`, `member_id` or `member_locale` and no client write of
`shared_name`; an account that has not finished setup refused both an invitation and a code (`22023`); an invitation
refused for an unpublished version, an empty label or a 41-character name; the code's 8 characters with no look-alike,
only its hash stored, the label and the shared name trimmed and the owner's consent recorded in their language; before
it is accepted, a contact seeing no row, nothing shared and a null summary; the code refused to its own owner, refused
when wrong or used, accepted in lower case with a hyphen and spaces, and each refusal counted; a second grant from the
same person refused, and a cancelled invitation reading `cancelled` with its code erased, its end stamped and its
code refused; an active contact still seeing no row of the table, and `shared_with_me` naming only the grant, the
shared name and since when; the summary's fourteen keys and no other (attacks of 90 days as their day, their length in
whole minutes and their intensity, medications in use by name with their dose days and the archived one left out,
check-ins of 14 days with sleep and stress, habit days of this week only without alcohol or tobacco) and no note,
dose text, agent note, trigger, id, email, area, time zone or instant anywhere in it; the tables and `record_inputs`
still giving the contact nothing of the owner; `last_viewed_at` and one log row a day, which the contact cannot read;
`today` following the owner's zone (a day later at UTC+14 than at UTC−11); the parts of a condition no longer followed
sent as null; a stranger with the grant's id reading nothing and unable to end it (`P0002`); five wrong codes refused
and the sixth `locked`, not counted past the limit; a revocation ending the read at once, a repeat changing nothing,
and the cancellation and the revocation each recorded once; the limit of five live grants and unexpired invitations
(`P0003`), an expired invitation freeing its place while its code is refused, a new invitation accepted after a
revoked one, and a contact leaving; the eleventh invitation of a day refused (`P0004`) whatever was cancelled since; the prune
dropping a grant ended, and an invitation expired, over 90 days ago with log rows of that age and keeping younger
ones; and both cascades, the contact's deletion and the owner's. `care_log.test.sql` covers the
[care log](#the-care-log) with an owner who follows migraine and the care record, a writer, a viewer, a stranger and a
contact on the first text: RLS on `care_moments`, no client write and no read of `author_contact_id`, the owner's read
of `role`, and `part_since`; an invitation's role (a viewer unless said, an unknown role and a writer under the first
text refused); a writer who accepted under the first contact text asked to agree (`writing` `consent`, nothing written
before), an unpublished version and another contact's grant refused, and the agreement recorded; one moment written
with exactly the listed columns, the owner's label and the note trimmed, and one with only the required answers and a
blank note stored as null; the same id sent twice saved once and counted once; each malformed moment (a day after the
owner's today or older than the window, while the window's first day is accepted; an unknown, missing, fourth or
repeated kind; a distress of 0 or 4; an unknown part, catalog answer or length; a 281-character note, while 280 is
accepted; an unknown key; a missing distress) raised as `22023`; the owner's day at UTC+14 and UTC−11; a viewer, a
stranger with the grant's id, the owner and another contact with an existing moment's id writing nothing; what each
grant reads (a moment's ten keys, newest first by the owner's day, `mine` only for the writer's own, the summary's fourteen
keys, and nothing of the moments on a grant made under the first text, which keeps what that text covered); the table
giving a contact nothing; `set_contact_role` refusing an unpublished text, a writer under the first text, an unknown
role, a step back to an earlier text and another account's grant, and recording the owner's consent and raising the
grant's text; a lowered writer writing nothing from the next call; a writer whose owner is on the first text, or who
has not finished setup, writing nothing; an owner who stops following the care record ending writing and sharing, and
the kept moments back when they follow it again; the thirty-first moment of a day answering `limit` while a saved one
still answers `saved`; `remove_moment` for the owner (any) and the author (their own, once), and for nobody else; a
contact who left or was removed writing and removing nothing, and unable to set a role; and the moments outliving the
grant's prune and the contact's deletion, unlinked, and going with the owner's deletion. `care_daily.test.sql` covers
[the daily sheet](#the-daily-sheet) with an owner who follows migraine and the care record, a writer whose grant was
made under the `2026-12-12` texts, a viewer and a second writer under the new ones, and a stranger: RLS on `care_days`,
no client write and no read of `author_contact_id`, `part_since` for the three generations of parts, `daily_writing`
never reading a missing role, text or list as `yes`, and the three texts published; a writer on the earlier texts
filling no sheet while still writing a moment, with a record of fourteen keys whose `careDays` is null and
`dailyWriting` `no`; the owner's confirmation of the new text sharing the days and leaving the contact asked
(`consent`, nothing filled before), then the contact's agreement; a save setting only the answers it carries, a
second writer's save on the same day keeping the first one's answers under the last saver's label, one row a day, and
a null clearing one answer alone; the blow to the head kept with a fall, cleared when the fall is answered no and
refused (`22023`) without one; a sheet left with no answer leaving no row; the sixth day back open and the seventh
`closed`; a day after the owner's today, an answer outside its catalog or from another question's, a yes-or-no answer
that is text, an unknown key and a save without its day each as `22023`; the owner's day at UTC+14; a viewer, a
contact with another's grant id, a stranger, the owner and an account that has not finished setup filling nothing;
what a grant reads (a day's seven keys, newest first, no id, user, grant, label or instant) and the table giving a
contact nothing, while the owner reads their own days without the grant that saved each; the 201st save of a day
answering `limit` and writing nothing; `remove_care_day` for a writer inside the editing days (once) and the owner at
any age, and for nobody else; an owner who stops following the care record ending the filling, the sharing and both
removals, and the kept sheet back when they follow it again; a lowered and a revoked writer filling and removing
nothing from the next call; and a sheet outliving its saver's account, unlinked, and going with the owner's deletion.
`care_medications.test.sql` covers [the care record's medications](#the-care-records-medications) with an owner who
follows migraine and the care record, a writer whose grant was made under the `2026-12-12` texts, a viewer and a second
writer under the `2026-12-27` ones, and a stranger who keeps a care record of their own: RLS on both tables, no client
write and no read of `author_contact_id` on either, and the three answers of `care_keys('dose_status')`; the owner
adding an entry with no grant and no label; a writer on the earlier texts adding no entry and noting no dose, with a
record of fourteen keys whose `careMedications` and `careDoses` are null, then the owner's confirmation of the new text
sharing the list and leaving the contact asked (`consent`, nothing written before) and the contact's agreement; a
writer and the owner editing each other's entries, the label the last saver's (none after the owner's save) and the
same id updating one row; an id that belongs to another record refused to a writer and to another owner and never
touched, a dose for it `closed`, its removal and its deletion false, an answer that record already had neither changed
nor removed, and someone who does not follow the care record
keeping no list; retiring stamped with the owner's today, the stamp kept by a later save, an edit that does not say
whether the entry is retired leaving it retired, and the stamp cleared when the entry is
put back; the thirty-first entry `full` for a writer and for the owner, a retired entry still saved beside a full
list and not put back onto it, and an entry already on it still edited; the two hundred and first entry of a record,
retired or not, `full`, while one of the two hundred is still edited; each malformed entry (an empty, 61-character or untrimmed
name, no name, no id, a 61-character, empty or untrimmed dose text, a tab or a line break in either, a thirteenth month, a
month not written `YYYY-MM`, before 1900 or after the
owner's, a `retired` that is text, an unknown key) raised as `22023`, while sixty characters each and the owner's own
month are saved; one answer per medicine, day and part, corrected by another writer under the last saver's label,
another part and another medicine each an answer of their own, and the sixth day back open; the seventh day back, an
entry that is gone and one the owner retired meanwhile each `closed` with nothing written and no unit spent; a day
after the owner's today, an answer or a part outside its catalog, an unknown key and an answer with no medicine, no
day, no part of the day or no status as `22023`; a viewer, a contact with another's grant id, a stranger, the owner through a grant and an account that
has not finished setup writing nothing; what a grant reads (an entry's five keys by name, the retired one with its day,
an answer's four keys newest first back to the first day of the window, no user, grant, label or instant) and the
tables giving a contact nothing, while the owner reads their own list and answers without the grant that saved each;
the daily limit as one count across sheets, entries and answers (the 200th save, a sheet, taken, then an entry and an
answer each `limit`); `remove_care_dose` for a writer inside the editing days (once, an answer of a retired entry
included) and the owner at any age, and for nobody else, a writer whose own text or whose owner's is from before the
daily part removing none, and `remove_care_medication` for the owner alone; an owner who
stops following the care record ending the writing, the sharing and every removal, and the kept list and answers back
when they follow it again; a lowered and a revoked writer writing and removing nothing from the next call; an entry's
deletion taking its answers and no other entry's; and what a contact wrote outliving their account, unlinked, an entry
keeping its link while the ended grant's row is kept, and the owner's deletion taking their list and every answer and
nobody else's. `carer_checks.test.sql` covers
[caring for someone](#caring-for-someone): RLS on, no client insert or update and nothing for `anon`; what a client may
follow now (caring for someone alone, all four, and no more ids than there are); a week saved and saved again as one
row, and a week that passed still answerable; a day that is not a Monday, a week that has not started, an answer of 3 or
below 0, a check missing one answer and a key the check does not have refused with `22023`, and a direct insert with
`42501`; another account selecting nothing, and still nothing once it is a trusted contact of the caregiver, whose
summary holds nothing of the check and no key for it; and the account's deletion taking its checks.

## New table checklist

Supabase's default privileges grant `anon`, `authenticated` and `service_role` every privilege on
each new table in `public`, and `execute` on each new function, so a new table starts open to the
API until these close it:

- `alter table … enable row level security`.
- Policies `to authenticated` that compare against `(select auth.uid())`, not a bare `auth.uid()`. An `update` policy has both `using` and `with check`.
- No policy the app does not need: a missing policy is a denial.
- `revoke all on <table> from anon, authenticated`, then grant back the exact privileges and columns the client needs. An identity or serial column's sequence gets the same revoke.
- `revoke execute on function <fn> from public, anon, authenticated` for every new function, including trigger functions; grant `execute` back only to the role that calls it.
- `security definer` functions set `search_path = ''` and qualify every name.
- An index on the column that per-user queries filter by, unless it is already the primary key or leads another index, and one on the leading columns of every foreign key (the cascade from `auth.users` and any other).
- A `check` bounding every `text` column's length or values, or a foreign key; an instant is `timestamptz`.
- A retention period goes into `prune_expired_caches()` and the three privacy policies together.
- A pgTAP test for the policies, grants and constraints, including that user A cannot read or change user B's rows.
- With a `user_id` or any other key to `auth.users`: `on delete cascade`, the name in `account.test.sql`'s `pinned_user_tables`, and an entry in `export-data`'s `EXPORTED_TABLES` (and its read) or `EXCLUDED_TABLES` ([account deletion and export](#account-deletion-and-export)).
- `pnpm db:types`, and commit the generated types (CI fails on drift); `pnpm db:lint` clean. `database_audit.test.sql` and `api_audit.test.sql` fail until the rules above hold.
