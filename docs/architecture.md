# How Nimbo works

This page covers where Nimbo runs, what each part does, how the app decides which screen to show, the bot check before sign-in,
the conditions and their modules (and how to add one), how consent is recorded, how it starts offline, how health data is kept and synced offline, crisis mode,
the red-flag paths, the companion and its guards, the overuse guard, the insights, the habits and the evidence page, the signals and the hourly monitor,
Today's companion note, the weather, push notifications, reminders, premium, trusted contacts, the care log with its daily sheet and its medication list, caring for someone, privacy and data rights, the security model, the reasons behind the design choices, and how to regenerate the diagrams. Parts that wait on
the owner's setup are drawn dashed.

![System context: the Expo app keeps nimbo.db, the outbox and the chat on the phone, talks to the Supabase project's Auth, its REST API and its Edge Functions (companion, push-claim, push-unregister, export-data, delete-account) with the user's token, to Apple and Google for native sign-in, to Cloudflare Turnstile for the bot check before a sign-in call that Auth guards with a captcha (dashed, like Auth verifying that token with Cloudflare: both wait on the owner's setup), and opens the privacy policy on GitHub Pages in the browser; the functions read the caller's rows with the caller's JWT, and companion calls Anthropic for the tool loop and the fallback screen and TypeSafe's Jev for the screens; Auth sends its email codes through Brevo's SMTP on the hosted project; Postgres runs pg_cron, pg_net and the Vault, and its hourly job calls the monitor function with a Vault secret; monitor reads the pressure forecast for a coarse cell from Open-Meteo and sends neutral pushes through Expo push, which delivers them to the app over FCM and APNs; the app's FollowedProvider (what the person follows) and monitor's per-user lookup read the condition registry, the shared code whose packFor fails on an unknown id; and a daily GitHub Actions workflow calls keep_alive() with the anon key so a free project is not paused](diagrams/system-context.svg)

System context: [interactive page](diagrams/system-context.html) · [source](diagrams/system-context.json)

The diagram tool [archify](https://github.com/tt-a1i/archify) generates the six diagrams in this
document from their JSON sources (the crisis-logging, companion-message and monitor-run sequences sit in their sections); [Regenerating the diagrams](#regenerating-the-diagrams) shows how.
Each interactive page adds search, focus and both color themes; open it in a browser.

## What the system does and where it runs

Nimbo is a health diary for four conditions, and a person follows one or more: migraine (log attacks, spot
patterns and get calm guidance from the companion), brain health (log the day's habits and see the week
against the weekly amount of activity the WHO recommends), the care record (for someone living with memory loss:
the trusted contacts they allow write down difficult moments, fill a sheet for each day and note whether each medicine on the record's list was given, and everyone with access sees what repeats) and caring for
someone (for the one who accompanies: a private weekly check on their own week, the record they help with, and people
who can help). It runs in English, Spanish or Portuguese. It is
not a medical device and never diagnoses or prescribes.

- **The phone.** An Expo SDK 58 app (React Native, strict TypeScript, Expo Router) for iOS and
  Android. It keeps the session and the last profile in an on-device key-value store, and the user's
  health records in a local SQLite database, so it opens and logs offline.
- **One Supabase project.** Auth, Postgres 17 with row-level security, and the `companion` Edge Function.
  Development and the tests run against the local stack in Docker (`pnpm db:start`,
  [`local-stack.md`](local-stack.md)); the hosted project exists and has no user yet, and the owner's steps finish its
  setup ([`owner-runbook.md`](owner-runbook.md)). The phone holds only the project
  URL and the anon key, both public by design; every request carries the user's session token.
- **The model providers.** Anthropic (Claude Sonnet 5.5 converses, Claude Haiku 5.5 is the fallback
  classifier) and TypeSafe (Jev screens every message and reply), called only from the `companion`
  function, never from the phone. Locally they are mocks on the host ([`local-stack.md`](local-stack.md#mocks)).
- **The forecast provider.** Open-Meteo's forecast API gives the hourly sea-level pressure for a coarse
  cell, fetched by the `monitor` function only and cached in `weather_cache` ([Weather](#weather)). Locally it is a
  mock on the host.
- **The push service.** Expo's push service sends the monitor's pushes on to FCM (Android) and APNs (iOS)
  ([Push notifications](#push-notifications)). Locally it is a mock on the host.
- **The email provider.** Brevo's SMTP sends Auth's confirmation and reset codes on the hosted project (the owner sets it
  up, [`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)); locally Mailpit catches them.
- **The bot check.** Cloudflare Turnstile tells a person from a script before the auth calls that hosted Supabase Auth
  guards with a captcha: the phone gets a token from Cloudflare's widget and Auth verifies it
  ([The bot check](#the-bot-check)). It is off on the local stack and in any build without a site key, and the hosted
  project asks for no token until the owner turns the protection on.
- **The policy site.** The privacy policy in English, Spanish and Portuguese is published on GitHub Pages from a public
  repository of its own (`POLICY_BASE_URL` in `src/account/consent.ts`); the app opens it in the browser.
- **The keep-alive.** `.github/workflows/keepalive.yml` calls `keep_alive()` once a day with the anon key, so a free
  project is not paused after a week without activity; it only logs a notice until the owner sets the repository
  variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

## What each component does

| Component | Runs | What it does |
|---|---|---|
| Expo app | Phone | Routes in `src/app/`, gated by account state; the three themes; the tab shell, crisis mode, the cabinet, the check-in, History, the Companion tab, brain health's habits entry, week and evidence page, the care record's page with its daily sheets, what was noted for each medicine and its difficult moments, its medication list, its summary with the PDF made on the phone, and the caregiver's check and support page ([`app.md`](app.md)). |
| Local store and outbox | Phone | `nimbo.db`: mirrors of the five tracking tables and the caregiver's weekly checks, which every screen reads, the queue of RPC calls that carries each change to the server, and the companion chat, kept only on this phone ([Health data offline](#health-data-offline)). |
| Local reminders | Phone | Preventive medication reminders scheduled on the phone, with no server ([Reminders and lock-screen privacy](#reminders-and-lock-screen-privacy)). |
| Auth | Supabase | Email and password with a 6-digit email code to confirm and to reset, and Sign in with Apple and Google through native ID tokens. |
| Postgres 17 | Supabase | The `profiles` table with RLS and column grants, the signup trigger, the consent RPCs with `consent_texts` and `consent_events`, the tracking tables `episodes`, `medications`, `doses`, `checkins` and `habit_days` (with the debrief columns), `entitlements`, `agent_notes`, `usage_counters`, the trusted contacts' `care_contacts` and `care_access_log`, the care log's `care_moments`, `care_days`, `care_medications` and `care_doses`, and the caregiver's `carer_checks` ([`database.md`](database.md)). |
| `accept_terms`, `set_ai_consent`, `complete_onboarding` | Postgres | The only writers of the consent columns, the consent versions and the onboarding stamp, and, with the contact functions below, of the consent history; they stamp the server clock. |
| `invite_contact`, `accept_invite`, `end_contact`, `shared_with_me`, `shared_record`, `set_contact_role`, `accept_writing`, `log_moment`, `remove_moment`, `save_care_day`, `remove_care_day`, `save_care_medication`, `remove_care_medication`, `log_care_dose`, `remove_care_dose` | Postgres | Trusted contacts: the only writers of a grant, its role and its access log, the one way a contact reads another person's record, as a bounded summary, and the four ways a contact writes in it, a difficult moment at a time, the answers of a day's sheet, an entry of the medication list and whether a medicine was given; the owner keeps their own list through the same `save_care_medication` ([Trusted contacts](#trusted-contacts), [The care log](#the-care-log)). |
| Tracking RPCs | Postgres | The ten `security definer` writers of the tracking tables (`set_dose_helped` and `save_habit_day` included), and `save_carer_check` for the caregiver's weekly check, called only through the outbox; a create ignores an id it already has ([`database.md`](database.md#tracking-rpcs)). |
| `save_agent_note`, `delete_agent_note` | Postgres | The only writers of the agent's notes, at most 20 per user ([`database.md`](database.md#companion-data)). |
| `consume_quota` | Postgres | Spends one unit per user, local day and kind: the companion's AI units, `export-data`'s `export` unit and, from the database, each wrong invitation code (`accept_invite`), each moment a contact writes (`log_moment`) and each save of a daily sheet, a list entry or an answer about a medicine (`save_care_day`, `save_care_medication`, `log_care_dose`); no client may call it ([`database.md`](database.md#ai-quotas)). |
| `has_premium` | Postgres | Whether the caller has premium, from their own `entitlements` row ([Premium](#premium)). |
| `keep_alive` | Postgres | A no-op the anon key may call. |
| Condition packs and registry | Shared code | Each condition's pack (migraine's catalogs, medication classes, overuse limits and red flags, brain health's habit settings and red flags, the care record's catalogs, pattern minimums, daily sheet answers, medication list limits and dose answers, record signs and red flag, and caring for someone's check questions, support links and red flag, grouped by module), the registry that resolves one (`packFor`), the emergency numbers, dose days and the crisis plan, in `supabase/functions/_shared/condition/`, imported by the app and the functions ([Conditions and modules](#conditions-and-modules)). |
| `FollowedProvider` and the module manifest | Phone | What the signed-in person follows, as one pack for every screen and as each followed pack on its own, and the table of the tabs, routes, Today sections and setup steps each module brings (`src/condition/`). `SharedProvider` does the same for the owner of a shared record, around that one screen's sections. |
| `companion` | Edge Function | One chat message: the input screen, the quota, a bounded Claude tool loop over the caller's own rows and the reply screen ([The companion](#the-companion)). |
| `push-claim`, `push-unregister` | Edge Functions | Reclaim a push token another account holds, by a code pushed to it; forget a token after a sign-out, with the device secret ([Push notifications](#push-notifications)). |
| `export-data`, `delete-account` | Edge Functions | Answer everything the server keeps about the caller as one JSON file, read with their token (the service role only for `usage_counters` and the daily `export` unit); delete the caller's auth user, whose cascade removes every row of theirs ([`api.md`](api.md#export-data), [`database.md`](database.md#account-deletion-and-export)). |
| `monitor` | Edge Function | Every hour, from `pg_cron`: Expo's receipts, then each user's signals computed, stored and at most one neutral push sent ([Signals and the monitor](#signals-and-the-monitor)). |
| Insights and signal rules | Shared code | `_shared/insights.ts` and `_shared/signals.ts`, pure, run on the phone over the mirror and on the server over `record_inputs` ([Insights](#insights)). |
| Open-Meteo, Expo push | External | The pressure forecast and the push relay to FCM and APNs, called only by `monitor` (and `push-claim` for its code push). |
| Anthropic, TypeSafe | External | Claude Sonnet 5.5 and Haiku 5.5, and Jev, called only by `companion` with the function's secrets ([`ai.md`](ai.md)). |
| Brevo SMTP, GitHub Pages | External | Auth's email codes on the hosted project; the published privacy policy. Both are owner setup ([`owner-session.md`](owner-session.md)). |
| `CaptchaHost` | Phone | Mounted over the screens; shows Cloudflare's widget in a WebView only while an auth call waits for its token, unseen unless a tap is needed ([The bot check](#the-bot-check)). |
| Cloudflare Turnstile | External | Issues the token a guarded auth call carries, to the widget on the phone, and answers Auth when it verifies that token with the widget's secret key. Owner setup, not turned on yet ([`owner-session.md`](owner-session.md#4-eas-and-the-preview-apk)). |
| Keep-alive workflow | GitHub Actions | `keepalive.yml`: a daily `POST /rest/v1/rpc/keep_alive` with the anon key, from the repository variables. |

## Data model

![Data model: the signup trigger inserts a profiles row for each auth.users row, whose zone a trigger checks; the app updates fifteen settings columns of profiles directly, what the person follows and the family answers among them (a trigger stamps the first choice of what to follow), and records consent and the end of onboarding only through the consent RPCs, which take the text's version and the locale, stamp the server time and append each answer to consent_events, whose version must be a row of consent_texts; it writes episodes, doses, medications, checkins and habit_days only through the ten tracking RPCs that the outbox calls, set_dose_helped and save_habit_day included, where a dose references its medication and loses its episode when the episode is deleted, and the caregiver's carer_checks only through save_carer_check, which the outbox calls too; it reads its own entitlements row through has_premium and writes agent_notes only through the note RPCs; the fifteen contact RPCs (invite_contact, accept_invite, end_contact, shared_with_me, shared_record, set_contact_role, accept_writing, log_moment, remove_moment, save_care_day, remove_care_day, save_care_medication, remove_care_medication, log_care_dose and remove_care_dose) are the only writers of care_contacts with each contact's role, its care_access_log, care_moments, care_days, and the care record's medication list care_medications with its answers care_doses, whose link to the grant that wrote a moment or saved a day's sheet, a list entry or an answer last is set null when that grant goes, append each side's consent to consent_events, and invite_contact sets profiles.shared_name, while a contact reads another person's record only through shared_record and writes in it only through log_moment, save_care_day, save_care_medication and log_care_dose; the companion function spends AI units and export-data spends export units through consume_quota, the only writer of usage_counters; the push token RPCs write push_tokens and its claims (push_claims, push_claim_starts); pg_cron calls monitor with the Vault secret, and monitor reads weather_cache by cell and the records through record_inputs, and through the monitor RPCs upserts and claims signals and queues push_tickets; prune_expired_caches runs hourly at minute 17 and deletes old tickets and usage counters (and old signals, claims, cached forecasts, and grants ended over 90 days ago with their log); export-data spends an export unit through consume_quota, reads usage_counters with the service role and every other table with the caller's token, and delete-account deletes the auth.users row, whose cascade removes every user table](diagrams/data-model.svg)

Data model: [interactive page](diagrams/data-model.html) · [source](diagrams/data-model.json)

One `profiles` row per auth user, created by the `handle_new_user()` trigger and deleted with the
user. The client updates its settings columns directly: the language, appearance and notification
settings, `known_triggers` (keys of the triggers catalog), `priority` (one of `fewer`, `triggers`,
`overuse` and `logging`), `track_period` (the period question in the check-in, off by default), `following`
(what the person follows, whose first choice a trigger stamps in `following_chosen_at`), `family_history` (the
optional family answers) and a coarse area, `coarse_lat` and `coarse_lon` at one decimal (about 11 km). The app
writes the area and never reads it back. The tracking tables `episodes`, `medications`, `doses`, `checkins` and
`habit_days` and the `entitlements` table have a read-own policy and no client write grant: every health row is written by a
tracking RPC, and only the service role writes an entitlement. The debrief lives on the tracking tables:
`episodes.helped` and `did_not_help` (relief keys), `debriefed_at` (stamped by `update_episode`'s `debriefed`
key), and `doses.helped` (set by `set_dose_helped`). `agent_notes` holds the agent's short notes about how the
user likes things, written only by `save_agent_note` and `delete_agent_note`. `usage_counters` holds the daily
AI units and exports; it has no policy and no grant, so only `consume_quota`, called by the functions' service role,
writes it (`export-data` reads the caller's rows with the service role). This wave adds `signals` (one row per user and cause key, read by its owner, written only by the monitor),
`push_tokens` (written only through `register_push_token` with the device secret, with `push_claims` and
`push_claim_starts` behind `push-claim`), and the server-only `weather_cache` and `push_tickets`. `record_inputs`
reads a user's records for the rules, and `profiles_check_timezone` refuses a zone `private.is_time_zone` does not
know. `care_contacts` holds who a person shares their record with and what each contact can do, `care_access_log` the days
each contact looked, `care_moments` the difficult moments contacts wrote in the person's care record, `care_days`
the sheet they filled for each day, `care_medications` the record's medication list and `care_doses` what was noted
for each medicine; the owner reads their own rows, a contact reads none of the six tables, and the
fifteen contact functions are their only writers
([Trusted contacts](#trusted-contacts), [The care log](#the-care-log)). `consent_texts` lists the published consent versions and `consent_events` keeps every answer
([The consent model](#the-consent-model)). Every table with a `user_id` cascades from `auth.users`, which is how
`delete-account` removes an account ([Privacy and data rights](#privacy-and-data-rights)). `carer_checks` holds the weekly
check of someone who accompanies another person, one row per week under its Monday, read by its owner alone and written
only by `save_carer_check` through the outbox ([Caring for someone](#caring-for-someone)). `prune_expired_caches()` runs
hourly at minute 17. The columns, policies, grants and RPC contracts are in [`database.md`](database.md).

## Sign-in and the gate

![Gate flow: on launch the stored session and cached profile feed nextRoute, which sends the app to the loading view (retry or sign out) when the profile is unknown, to the intro on a phone that never showed it and then to the sign-in group, to the boundary screen while the terms are unanswered or answered to an older text (three boxes, the health-data consent included; a returning user also sees an emergency call row), to the choice of what to follow while it was never made, to the AI consent screen while it is unanswered and something followed has the companion, then through the setup steps of the followed modules, whose last step queues complete_onboarding in the outbox and stamps the profile on the phone, and to Today once everything is answered; on Today a newer AI text turns the AI off on the phone and registers /ai-consent until the user answers](diagrams/gate-flow.svg)

Gate flow: [interactive page](diagrams/gate-flow.html) · [source](diagrams/gate-flow.json)

`nextRoute(auth, device, pack)` in `src/auth/gate.ts` is a pure function of the auth status, the profile, whether this
phone has shown the intro (`intro.seen` in the kv store, `src/onboarding/introSeen.ts`) and the pack of what the person
follows. The first row that applies gives the route:

| Account state | Route |
|---|---|
| Status `loading`, or signed in with no readable profile | `/loading` |
| Signed out on a phone that never showed the intro | `/intro` |
| Signed out | `/sign-in` |
| `adultConfirmedAt` or `boundaryAcceptedAt` is null, or `termsVersion` is null or older than `TERMS_VERSION` | `/welcome/boundary` |
| `onboardingCompletedAt` is set | `/today` |
| `followingChosenAt` is null | `/welcome/follow` |
| A followed condition has the companion, and `aiConsentAnsweredAt` is null, or the AI is on and `aiConsentVersion` is null or older than `AI_CONSENT_VERSION` | `/welcome/ai-consent` |
| A followed module brings a setup step | `/welcome/<the first one>` |
| Nothing left to ask | `/today`, where the root layout finishes onboarding |

What to follow is asked once, after the terms and before anything that depends on the answer. The choice screen
(`src/app/welcome/follow.tsx`) lists the registered conditions with the account's own ticked (a new account follows
migraine), and Continue, which needs at least one, saves `profiles.following` in one profile update. The server stamps
`following_chosen_at` on that write and the client cannot write the stamp, so the gate moves on only once the saved
choice comes back; a failed save leaves the choice unmade and the screen says so. An account onboarded before the
choice existed has no stamp and is never taken out of Today for it: it changes what it follows in Profile
([`app.md`](app.md#profile-srcprofile)).

`nextRoute` takes the pack of what the person follows, so the AI question and the setup steps are those of the choice.
The setup steps are the ones its modules bring, in the order
`SETUP_ORDER` gives (triggers, priority, medications, notifications, location; migraine brings all five, brain
health, the care record and caring for someone none), registered
together with the cabinet form for the medications step. The last one due calls `completeOnboarding`, which stamps the
profile on the phone and queues `complete_onboarding` in the outbox, so the user moves to Today even offline (`app.md`,
local store and outbox). When nothing followed brings a step, as for brain health, the care record or caring for someone alone, Today opens and the root
layout does the same, unless
the person follows only what this build does not know: then onboarding stays open for a build that does. The AI
question belongs to onboarding: someone onboarded who has never answered it answers from Profile, and is never taken
out of Today for it. A profile cached by a build from before the setup steps (the terms and the AI question answered,
no `onboardingCompletedAt`) is asked what to follow and then runs them once; it never lands on the loading view.

The root layout calls it and guards each screen with `Stack.Protected`. With expo-router 58 a guarded screen stays
registered, but it renders a replace to the landing route in place of its own component, so a deep link to a screen
the user may not reach never mounts it; `src/app/index.tsx` forwards the landing route to the allowed one. While the answer is `/loading` the layout shows a loading view instead of
the stack; once signed in it offers Try again and Sign out, so a profile that can never be read
(no row, or a row this build cannot parse) is not a dead end. `src/app/welcome/_layout.tsx` repeats the guard for
its screens, sends a screen that stops being due to the one that is, and turns off the back gesture: the gates (the
terms, what to follow, the AI question) are
answered, not skipped, and each setup step moves on with its own buttons.

An unreadable profile is not an unanswered consent, so a signed-in user whose profile cannot be
read stays on loading and never sees the consent screens.

Versions are dates and compare as text (`needsTermsConsent` and `needsAiReconsent` in `src/account/consent.ts`); a
stored version newer than the build's (accepted on a newer build) is never asked again, and the server refuses to
record an older one. The two kinds are asked again differently:

- **Terms** stay a gate for everyone, onboarded or not: a newer terms text sends the user to the boundary screen
  before anything else. Accepting needs the network, so the first launch after a terms bump needs a connection once;
  until then no other screen is registered, urgent care and the free-text fields that lead to it included, so the
  boundary screen itself shows an emergency call row (the region's number, as urgent care dials it) while it asks
  again. A first-time boundary does not: no access the user had is behind it.
- **AI**, once onboarding is done, is never a gate, so it cannot lock anyone out offline. While a newer AI text awaits
  an answer the AI is off on the phone (`aiActive`): Today, crisis mode and dictation behave as with the AI off; the
  Companion tab, Today's AI card and Profile say it is paused and open the same consent screen at `/ai-consent`, a
  route registered only while that answer is due. Profile's switch keeps showing the stored answer, so a withdrawal
  works at any time, and the server always accepts one, even under an older text. A user with the
  AI off answers no new AI text: nothing is shared with the AI providers.

The `companion` function answers `403 ai_off` while `ai_enabled` is off, and to every user of a condition without the
companion ([What is followed, in the functions](#what-is-followed-in-the-functions)). It answers
`403 consent_required` while the stored AI consent version is behind the newest `ai` text in `consent_texts`. The app
sends nothing to it while an AI re-consent is pending, so only an older build that never showed the newer text meets
that answer.

The sign-up path: sign up, then the code screen (`confirm-email`). Signing in with an unconfirmed
address leads to the same screen, which then says no code is on its way yet and leads with sending one. A password reset uses the `reset` screen
with its own code.

### The bot check

Hosted Supabase Auth can guard its public endpoints with a captcha (it supports hCaptcha and Cloudflare Turnstile):
with the protection on, a guarded call that carries no token from the provider is answered `400 captcha_failed`. Nimbo
uses Turnstile. The check is in the code and waits on the owner's setup: a build without a site key runs none, and the
hosted project does not ask for a token yet.

- **Which calls ask for it.** Sign-up, password sign-in, a sign-up code resent and a password reset asked for
  (`src/auth/emailAuth.ts`), and the delete screen's password check and emailed code (`src/auth/reverify.ts`). Each
  calls `requestCaptcha()` itself, inside the auth function and never in a screen, and sends nothing when the check
  fails; the screen then shows `auth.error.captcha`, the message the server's own `captcha_failed` also maps to. A
  token is valid for 300 seconds and for one call, so every call asks for a fresh one.
- **Which calls ask for none.** Entering a 6-digit code (`verifyOtp`), Apple and Google sign-in (`signInWithIdToken`)
  and the session's token refresh: Supabase does not guard them.
- **How it is solved.** `CaptchaHost`, mounted once in the root layout over the screens, shows Cloudflare's widget in a
  WebView that exists only while a call waits. The widget is rendered `interaction-only`, so most checks pass with
  nothing on screen; only when Cloudflare asks for a tap does a small card appear, with Cancel. The page gets the site
  key, the theme and the language, never what the person typed, and may load only itself and Cloudflare's challenge. A
  check that neither answers nor asks for a tap within 30 seconds fails, so no button waits for ever
  ([`app.md`](app.md#auth-srcauth)).
- **Off without a site key.** `EXPO_PUBLIC_TURNSTILE_SITE_KEY` is the widget's public key. While it is unset, as on the
  local stack and in the test suites, `requestCaptcha()` answers at once with no token and each request is the one sent
  before the check existed. With a site key and no host mounted it fails closed: a guarded call never goes out without
  its token.
- **The hostname.** The page's base URL is the policy site's (`POLICY_BASE_URL`), so the widget runs on
  `aabv21.github.io`, the hostname the Turnstile widget lists.
- **What Cloudflare receives.** The IP address and technical signals of the phone's WebView, never the email, the
  password or a record; the privacy policy names Cloudflare as a processor for this
  ([`privacy-policy.md`](privacy-policy.md)).
- **The order it is turned on in.** The build that sends the token ships first, and only then does the owner turn the
  protection on in the hosted project. The other way round, every build without the site key is refused on sign-up and
  password sign-in ([`owner-runbook.md`](owner-runbook.md#decisions-on-record)).

## Conditions and modules

Nimbo serves four conditions, migraine, brain health, the care record and caring for someone, and a person follows one or more. No screen, hook or function
assumes one of them: each asks what the person follows and works from what those conditions declare. This section names
the parts, says where they live and the rules that hold them, and gives the steps to add a condition or a module.

The system context diagram at the top of this page draws the condition registry between the app's `FollowedProvider`
and `monitor` ([interactive page](diagrams/system-context.html) · [source](diagrams/system-context.json)). `companion`
reads it the same way, as the diagram's card says; drawing that third line would cross the app's line to Postgres.

### Vocabulary

| Term | Meaning |
|---|---|
| Condition | An entry in the registry, `conditions` in `supabase/functions/_shared/condition/registry.ts`: `migraine`, `brain_health`, `care_record` and `caregiving`. |
| Pack | A condition's typed data, a `ConditionPack` (`types.ts` in the same folder): a core every condition has, plus the settings of each module the condition declares. |
| Module | A feature a condition can declare or leave out: `episodes`, `cabinet`, `overuse`, `checkin`, `insights`, `signals`, `companion`, `habits`, `carelog` or `strain` (the type `ModuleName`). |
| Shell | What every condition gets and none can switch off: sign-in, account and consent, Today and Profile, languages, themes, push delivery, sync, quotas, export, account deletion, and the safety path (red-flag matching, the urgent-care screen and the emergency call). |
| Pack in view | The pack of what the person follows: a condition's own pack, or one composed from several. The app shows its screens from it, and a function serves one user from it. |
| Followed packs | Each followed condition's own pack, one by one, in the registry's order. The phone reads them for what belongs to one condition and not to the sum: Today's selector, the family question and the evidence page's family part. |

### The pack: a core and its modules

A pack's core holds what every condition has: `id` (equal to the pack's key in the registry), `dayStartHour`,
`familyKey` (the key of this condition's question in the profile's family answers, or `null` when it asks none),
`redFlags` (never empty) and `push` (`sameCauseHours`, `perRunMax`). Everything else sits in `modules`, one optional settings
object per module. A module is on when its settings are present and off when they are absent; there is no separate list
of switches.

| Module | Settings type | What the settings hold | Needs |
|---|---|---|---|
| `episodes` | `EpisodeSettings` | The four catalogs (`painAreas`, `symptoms`, `triggers`, `reliefs`) and the attack duration `limits` | none |
| `cabinet` | `CabinetSettings` | `medicationClasses` | none |
| `overuse` | `OveruseSettings` | `overuseDayLimits`, `overuseWarnRatio`, `combinedClassDayLimit`, `combinedClasses` | `cabinet` |
| `checkin` | `CheckinSettings` | `sleepBandHours` | none |
| `insights` | `InsightSettings` | The window and each insight's minimums | `episodes`, `checkin` |
| `signals` | `SignalSettings` | Each rule's thresholds, the ranking (`priority`) and Today's cap (`maxOnToday`) | `episodes`, `cabinet`, `overuse`, `checkin`, `insights` |
| `companion` | `CompanionSettings` | Nothing yet: declaring it switches the companion on | `episodes`, `cabinet`, `overuse`, `checkin`, `insights`, `signals` |
| `habits` | `HabitSettings` | `minuteChoices` (the minutes a day can be given, the last one meaning "that or more"), `weeklyMinutes` (the weekly amount the week is counted against), `vigorousFactor` (how many moderate minutes a vigorous one counts as) and `pastWeeks` (the earlier weeks shown) | none |
| `carelog` | `CareLogSettings` | The five catalogs of a difficult moment (`kinds`, `before`, `helped`, `dayParts`, `lengths`), `quietKeys` (the answers that mean "nothing", never a pattern line), `noteMax` (280), `windowDays` (90, the days shown, counted and written), the pattern minimums (`patterns`: `minMoments` 5, `minCount` 3, `maxPerGroup` 2), `recordSigns`, the signs for someone who accompanies the person ([Red flags and urgent care](#red-flags-and-urgent-care)), `sheet`, the daily sheet's answers (`sleep`, and `intake`, which eating and drinking share) with `editDays` (7, the days a writer can still fill or correct, today included), and `medications`, the medication list's `doseStatus` (the three answers for a dose: `given`, `not_given`, `refused`), `nameMax` and `doseTextMax` (60 each), `listMax` (30, the entries not retired a list holds) and `keptMax` (200, the entries a record keeps in all, the retired ones included), and `summary`, the care summary's `periods` (30 and 90, the days a reader can choose, ending today, the first being the default and none longer than `windowDays`) and `topPerGroup` (3, the lines of "just before" and of "noted as helping") | none |
| `strain` | `StrainSettings` | The weekly check's `questions` (`sleep`, `own_time`, `overwhelmed`, `health`, each a column of the week's row) and `answers` (`no`, `sometimes`, `often`, stored as their place in the list: 0, 1, 2), `directoryUrl` (the international directory of national associations) and `crisisLines` (a crisis line by region, only where it was read on the service's own page with national coverage: US 988, BR 188, MX 800 911 2000) | none |

Migraine declares the first seven, brain health declares `habits` alone, with `weeklyMinutes` 150 and
`vigorousFactor` 2 from the WHO's 2020 guidelines on physical activity (150 minutes of moderate activity a week, or 75
of vigorous), the care record declares `carelog` alone and caring for someone `strain` alone. Its catalogs are plain words for what a relative sees
(restless, repeated questions, walking off, refusing help; tired, noise or many people, a change of routine; a calm
voice, music, giving space), and none of them names a medicine.

The last column is `MODULE_NEEDS` in `registry.ts`: the modules each module's code reads besides its own settings.
`computeSignals` runs its six rules together and reads the insights' window as its history, so `signals` is all or
nothing; the companion's prompt names all ten tools, and the tools read the six modules its row lists.
`missingDependencies(pack)`
lists each gap as a line such as `overuse needs cabinet`, and `registry.test.ts` requires none for every registered
pack.

Code that needs a module narrows the pack first. `hasModules(pack, ...names)` is a type guard to `PackWith<K>`, a pack
known to declare the modules `K`, for code that branches; `requireModules` returns the narrowed pack or throws, for tests
and scripts. `OverusePack`, `InsightsPack`, `SignalsPack` and `CompanionPack` name the packs the shared rules take: each
is its module plus that module's row of `MODULE_NEEDS`, read from the row itself. Each row keeps its exact module names,
so `hasModules(pack, 'signals', ...MODULE_NEEDS.signals)` narrows to `SignalsPack` and no further, and `monitor` and
Today's signal rows spread that row rather than list the modules again. A helper takes the pack or its module's
settings as an argument, never a pack of its own: `overuseStatus(doseDays, pack)`, `matchRedFlagsAnyLocale(text, pack)`,
`catalogKeys(settings, catalog)`, `computeSignals(user, now, pack)`, `signalPushCopy` with the signal settings, and the
episode store's writes with `EpisodeSettings`.

`RedFlagKey` is one union over every registered condition's flags: migraine's seven, brain health's `stroke` and
`sudden_confusion`, the care record's `own_crisis` and caring for someone's `carer_crisis`. `RecordSignKey` is a union of its own for the care log's
record signs, which are not red flags. `SignalKind` and `MedicationClass` are still migraine's unions, and become per condition when
another condition brings values of its own ([Adding a condition](#adding-a-condition) lists what holds them).

### The registry

`registry.ts` holds the conditions and the functions that resolve one:

| Export | What it is |
|---|---|
| `conditions` | The frozen registry, `{ migraine, brain_health, care_record, caregiving }`, on a null prototype, so an inherited name such as `toString` is not a condition. |
| `CONDITION_IDS` | The registered ids, in the registry's order: what a person can choose from. |
| `RED_FLAG_KEYS` | Every red-flag key a registered condition can raise, derived from the packs: what a companion reply may carry. `_shared/companion/contract.ts` re-exports it. |
| `packFor(id)` | The pack for an id, or a thrown `UnknownConditionError` that carries the `conditionId`. There is no default and no fallback. |
| `followedPack(ids)` | What a person gets for the ids in `profiles.following`: the registered pack itself for one, one composed pack for several, in the registry's order. An id this code does not know is left out; `null` when none is known, never a default. Composed packs are kept per set, so the same choice is the same object. |
| `followedPacks(ids)` | The registered packs among `ids`, one by one, in the registry's order; an id this code does not know is left out. |
| `composePacks(packs)` | One pack with every module and every red flag of `packs`. Registered packs may not share a module or a red-flag key, and must agree on `dayStartHour` and `push`, of which the composed pack keeps the first's (`registry.test.ts`). It keeps the first's `familyKey` too, so the family questions are read from the followed packs, never from a composed one. |
| `NOTHING_FOLLOWED` | A pack with no module and no red flag: what the phone shows with nothing it knows, so only the shell is left. |
| `FOLLOWED_BEFORE_CHOICE` | `['migraine']`: what a profile cached before `following` existed follows. |
| `hasModules`, `requireModules`, `packsWith` | The narrowing above; `packsWith(...names)` lists the registered packs that declare those modules. |
| `MODULE_NEEDS`, `missingDependencies` | The module dependencies and the check over them. |

The folder `supabase/functions/_shared/condition/` imports nothing at run time from outside itself and holds no React,
so Deno and the app load the same files. Its `index.ts` re-exports the registry with the rest of the pack code, and the
app imports all of it from `src/condition/`. `migraine.ts`, `brainHealth.ts`, `careRecord.ts` and `caregiving.ts` are the four packs, and
each builds its red flags with `flag()` in `redFlags.ts`; the care record builds its record signs with `sign()` there,
and `matchRecordSigns` matches them. `__tests__/fixtureCondition.ts` holds two
packs used only by tests and registered nowhere, `checkinOnly` and `episodesAndCabinet`
([The condition seam](testing.md#the-condition-seam)).

In the app and the functions, five files turn what someone follows into a pack, and `conditionScan.test.ts` lets no
other file read the registry: `src/condition/FollowedProvider.tsx` and `src/condition/SharedProvider.tsx` on the
phone, the re-export `src/condition/index.ts`, and the `companion` and `monitor` handlers.

An unknown condition is an error. `packFor` throws on an id the registry lacks, and `followedPack` gives `null` for a
list with no id it knows; nothing turns either into migraine. `companion` answers 503, `monitor` counts that user as
failed, and the phone shows the shell, where Today says to update Nimbo. An id from a newer app beside one this code
knows costs the person nothing: it is left out, and a later change of what is followed keeps it (`nextFollowing` in
`src/profile/useFollowing.ts`).

### What is followed, on the phone

`FollowedProvider` (`src/condition/FollowedProvider.tsx`) sits in the root layout's tree between `ThemeProvider` and
`GatedStack`. It reads `profile.following` and puts `followedPack` of it in view through `ConditionProvider`, together
with `followedPacks` of it, the followed packs one by one; signed
out, or with nothing this build knows, it puts `NOTHING_FOLLOWED` and no followed pack. `ConditionProvider`
(`ConditionProvider.tsx`) takes
the pack as a prop, which is how a test puts a fixture in view (the `followed` prop left out, the pack stands alone).
Its context has no default: a screen outside a provider
throws instead of showing a condition nobody chose. Three hooks read it:

- `useCondition()`: the pack in view.
- `useModule(name)`: that module's settings, or `null` when the condition does not declare it. A component that gets
  `null` renders nothing, and a hook does nothing without its module (the long-attack watch, Today's signal rows).
- `useFollowed()`: each condition the person follows, in the registry's order, for what belongs to one of them:
  Today's selector, the family questions in Profile and the family part of the evidence page.

Code that is not a component (a store, a repository, a pure helper) never reads the provider: the hook or screen that
calls it passes the pack or the module's settings down.

One screen shows another person's record, and there the pack in view is that person's. `SharedProvider`
(`src/condition/SharedProvider.tsx`) wraps the sections of a shared record in a `ConditionProvider` built from the
`following` the record carries (`followedPack` and `followedPacks`, or `NOTHING_FOLLOWED`), so the same three hooks
answer for the owner inside it and for the viewer everywhere else ([Trusted contacts](#trusted-contacts)).

The module manifest, `MANIFEST` in `src/condition/modules.ts`, says which entry points each module brings. A route is a
root screen's name, which is its first path segment:

| Module | Tabs | Routes | Today sections | Setup steps |
|---|---|---|---|---|
| `episodes` | `history` | `crisis`, `episode` | none | `triggers`, `priority` |
| `cabinet` | none | `cabinet` | none | `medications` |
| `overuse` | none | none | `medication` | none |
| `checkin` | none | `checkin` | `checkin` | none |
| `insights` | none | none | none | none |
| `signals` | none | none | `signals` | `notifications`, `location` |
| `companion` | `companion` | `memory` | none | none |
| `habits` | none | `evidence` | `habits`, `week` | none |
| `carelog` | none | `care-log`, `care-medications`, `care-summary` | `carelog` | none |
| `strain` | none | `carer-check`, `support` | `strain`, `accompany`, `support` | none |

Four readers of the manifest decide what a person sees, so the shell holds no `if` per module:

- **Tabs.** `visibleTabs(profile, pack)` in `src/profile/tabs.ts` keeps the tabs that `tabsFor` leaves on: History needs
  `episodes`, and Companion needs `companion` as well as the AI being on. Today and Profile always show. A hidden tab has
  no trigger, as with the AI off.
- **Routes.** The root layout (`src/app/_layout.tsx`) registers every root screen through one helper, which wraps it in
  `Stack.Protected` guarded by `routeAllowed(pack, name)`. A guarded screen renders a replace to the landing route
  instead of itself, so its own component never mounts and the user lands on Today. `urgent-care`, the landing route,
  the sign-in and setup groups, the data rights (`export`, `delete-account`), the trusted contacts' two screens
  (`contacts`, `shared`) and the AI consent screen (`ai-consent`) belong to no row, so no condition can switch them off. `src/__tests__/conditionScan.test.ts` fails on a
  `<Stack.Screen` registered beside the helper, and on a root route the helper does not register.
- **Today.** `todaySections` in `src/today/todaySections.ts` lists a section only when `sectionsFor` leaves it on. The
  habits entry, its week, the care log's card and caring for someone's three cards close every order.
- **Setup.** `setupSteps(pack)` keeps the steps of the modules the pack declares, in `SETUP_ORDER`. The gate opens the
  first one, and `useSetupStep` gives each its progress, its next step and, on the last, the end of onboarding.

Inside a screen, a block that belongs to a module checks that module itself. Without `episodes`, Today shows no status
line, no Start an attack button, no attack card, no "is it over?" question and no companion note. Without `companion`,
Profile shows no AI section and no "What I know about you" row; Today shows no AI-off or paused card and no Reply on its
note, and a debrief row opens the episode editor as it does with the AI off; crisis mode shows no "Tell me", no promise
of tomorrow's debrief and no line about logging without the AI. Without `overuse`, the cabinet list still lists the
medications, with no day count, overuse notice or limits line. Without `checkin`, Profile shows no period switch;
with neither `signals` nor `cabinet`, it shows no notification settings. Without `carelog`, Trusted contacts offers no
choice of what a contact can do, in the invitation or on a contact's row, and a shared record whose owner does not
follow the care record shows no moments, no daily sheets, no medication list, no way to write and no urgent help. A link into a module's route from another tab
(the
Companion tab's attack button, Profile's cabinet row) asks `routeAllowed` first. A switched-off block renders nothing in
its place; no empty state stands in for a module the condition leaves out.
[`app.md`](app.md#condition-pack-and-what-is-followed-srccondition) lists each reader.

Background work follows the modules too. The root layout mounts `ReminderSync` only with `cabinet` and cancels the
reminders whenever nothing followed has it, as it does at a sign-out, and mounts `PushSync` only with `signals`, so
someone who follows nothing with the signals registers no push token.

**Choosing and changing what is followed.** `useFollowing` (`src/profile/useFollowing.ts`) is the one writer of
`profiles.following` on the phone, used by the choice screen ([Sign-in and the gate](#sign-in-and-the-gate)) and by
Profile's "What I follow" (`FollowSetting`). Both show `ConditionChoices`, one row per id in `CONDITION_IDS` with what
following it gives. In Profile at least one stays on, and adding a condition saves at once. Turning off a condition
that brings reminders, warnings or the AI (`cabinet`, `signals` or `companion`) asks first, saying what stops, and an
open attack has to be ended before its condition can be turned off. Confirming withdraws the AI consent first, through
`set_ai_consent`, because with the condition gone nothing in Profile could withdraw it; then one profile write removes
the condition and, where its warnings used the approximate area, erases the area; the reminders go with the cabinet.
If the withdrawal fails nothing changes, and if the write fails the condition stays on with the AI already off; the
screen says which of the two happened. The records are kept, and come back when the condition is followed again.

**Following several.** Today shows one condition's cards at a time. `useTodayView` (`src/today/useTodayView.ts`) gives
the view, the followed pack whose cards show, and a segmented selector lists the followed conditions. The selection is
kept on this phone, per account (kv `today.view.<userId>`), and filters cards only: the tabs, the routes, the
reminders and the pushes never depend on it. Whatever is selected, the sync line and the signals show above the
selector, and the dock keeps Start an attack (or Back to the attack). A signal acts for everything followed, whatever
the selector shows: the no-check-in row opens the check-in itself when its card is not on screen, and the debrief row
opens the companion when the AI is on. While an attack is open its card and "is it
over?" question show there too, the view is the condition with `episodes`, and the selector waits; the selection is
back when the attack ends. A saved selection that is no longer followed falls back to the first followed. Following one condition,
or one this build knows beside one it does not, there is no selector and the view is everything followed. What is one
fact about the person is asked in one place: with the check-in followed too, the habits entry leaves out alcohol and
the week counts the check-in's answer.

### What is followed, in the functions

A handler resolves the pack from a row it already reads, and passes it down. `companion` and `monitor` both call
`deps.resolvePack(following)`, which is `followedPack` unless a test passes another, so resolving stays synchronous.

- **`companion`** resolves once per request, from the caller's profile, which it reads beside the newest AI text, the
  premium read and the screening unit; nothing else is read and no model is called before it. Nothing known followed
  answers `503 unavailable`, logged with the stage `condition` and never what is followed. Nothing followed with the
  companion, or with a module the companion needs, answers `403 ai_off`, which the phone already reads as the AI being
  off: that is the answer for someone who follows brain health, the care record or caring for someone alone. The tool list is built per condition id
  (`companionTools` in
  `_shared/companion/tools.ts`) and reused, so migraine's cached prompt block keeps its bytes, also for someone who
  follows brain health as well (`cachedBlock.test.ts`); the system prompt
  (`COMPANION_SYSTEM_PROMPT`) is still one text, written for migraine. The input screen reads the pack's red flags, so
  someone who follows migraine and another condition is screened for that condition's flags too (brain health's two,
  the care record's `own_crisis`, caring for someone's `carer_crisis`), and a response may name any key in `RED_FLAG_KEYS`. The care log's record signs are
  not red flags and never reach it.
- **`monitor`** resolves each user once, from the `following` column `monitor_targets()` returns, before the forecast
  lookups and the visit. A user with nothing known followed counts as `failed`, and the run goes on. A user whose
  pack does not declare the signals and every module
  they read, as someone who follows brain health, the care record or caring for someone alone, gets nothing computed, stored or pushed, and counts in `targets`, never as skipped or failed. The run-level settings come from the
  packs that declare the signals (`packsWith`): the forecast pool keeps the largest `maxForecastAgeHours` among them, and
  with none there is no pool and no forecast request.

The statuses and counts are in [`api.md`](api.md#companion) and [`api.md`](api.md#monitor).

`profiles.following` holds what a person follows. It defaults to `{migraine}`, the database accepts only registered
ids (`scripts/__tests__/schema-parity.test.ts` ties the list to the registry), and the client writes it as one of the
profile's settings: the choice screen and Profile's "What I follow" are its two writers
([What is followed, on the phone](#what-is-followed-on-the-phone)). A trigger stamps `following_chosen_at` on the first
write, a column the client cannot write, and a check keeps an onboarded profile from following nothing
([`database.md`](database.md#publicprofiles)). Both columns travel in the profile cache (`PROFILE_COLUMNS`); a copy
cached before `following` existed reads as `FOLLOWED_BEFORE_CHOICE`, and one cached before the stamp reads as not
chosen.

### Patterns

Each pattern below has one home and one rule. They are functions, typed objects and tables, not class hierarchies: a
strategy is a typed object, the one factory is a function and a repository is a module of functions. The only class is
`UnknownConditionError`. An interface is drawn only where two real users of it exist or a test exercises the seam, as
the fixture packs do.

| Pattern | Where it lives | Rule |
|---|---|---|
| Strategy | The pack (`ConditionPack` in `types.ts`, `migraine.ts`, `brainHealth.ts`, `careRecord.ts`, `caregiving.ts`). What the person follows picks it, and a module's settings are its parameters for one feature. | Shared code never asks "is this migraine?". It asks the pack for a module's settings and works from them. |
| Registry | `conditions` in `registry.ts`, read through `packFor(id)`, which returns the frozen pack the registry already holds or throws `UnknownConditionError`; `MANIFEST` in `src/condition/modules.ts`. | A condition is an entry in `conditions`; a module is a row in `MANIFEST` plus the wiring [Adding a module](#adding-a-module) lists. In the app and the functions only the seam reads the registry (`conditionScan.test.ts`), and `packFor` fails closed on an unknown id. |
| Factory | `companionTools(pack)` in `_shared/companion/tools.ts` builds a condition's tool list from its settings, once per condition id, and reuses it (`tools.condition.test.ts`). | The companion's tool list comes only from this function; `cachedBlock.test.ts` pins migraine's bytes. |
| Repository | On the phone: `profileRepository.ts`, `signalRepository.ts`, `agentNotesRepository.ts`, `contactsRepository.ts`, `careLogRepository.ts`, `careDailyRepository.ts`, and the stores over the local store and the outbox (`episodeStore.ts`, `medicationStore.ts`, `doseStore.ts`, `checkinStore.ts`, `habitStore.ts`, `carerCheckStore.ts`). In the functions: `_shared/companion/data.ts` (the companion's reads as the caller), `_shared/quota.ts` (`consumeQuota`) and `_shared/premium.ts` (`hasPremium`). `_shared/records.ts` (the record shapes and their parsers) and `_shared/rest.ts` (PostgREST over `fetch`) are helpers these build on, not repositories. | A module's data goes through its repository or store. One that needs its module's settings receives them as an argument (the episode store's writes take `EpisodeSettings`, `freshPressure` takes the pack); none holds a condition of its own. This holds on the phone and in `companion`; the other functions query Supabase from their handlers (Known limits, below). |
| Adapter | One module per outside service's transport: `_shared/weather.ts` (Open-Meteo), `_shared/models.ts` (the HTTP calls to Anthropic and TypeSafe), `_shared/push.ts` (Expo push) and, on the phone, `src/lib/supabase.ts` (the Supabase client) and `src/auth/captcha.ts` with its host and page (Cloudflare Turnstile). | Every request to Open-Meteo, Expo push, Anthropic or TypeSafe is sent by its adapter, the phone reaches Supabase only through its client, and it reaches Turnstile only through the captcha host's page. Three things fall short of "one file knows the provider": the functions have no Supabase adapter, the model provider's request and reply shapes are spread wider than `models.ts`, and `monitor` matches the weather provider's address (Known limits, below). |
| Dependency injection | Each handler takes a `deps` object (`env`, `fetch`, `now` where it reads the clock, and `resolvePack` in `companion` and `monitor`); a component takes the pack from `ConditionProvider`. | No handler or component binds a pack of its own. That is what lets the fixture packs and the offline tests run. |
| Guard | The account-state gate (`nextRoute`), the route guard (`routeAllowed` in the root layout), `visibleTabs` and `todaySections`. `tabsFor`, `routeAllowed` and `sectionsFor` are the manifest's filters these call. | Whether an entry point is reachable is decided in one place per kind: routes in the root layout, tabs in `visibleTabs`, Today's sections in `todaySections`. |

Known limits, each with the change that would close it:

- **Every function but `companion` queries Supabase from its handler.** `supabase/functions/monitor/handler.ts` calls
  its seven RPCs (`monitor_targets`, `push_receipts_due`, `forget_push_tickets`, `record_inputs`, `save_signals`,
  `claim_signal_push` and `save_push_tickets`) through its own `rpc` helper. `push-claim/handler.ts` has a second `rpc`
  helper, `export-data/handler.ts` reads each exported table from PostgREST, `push-unregister/handler.ts` deletes from
  `push_tokens`, and `delete-account/handler.ts` calls the Auth admin API. Moving each function's calls into a module
  of functions that the handler takes through `deps`, as `companion` reads through `_shared/companion/data.ts`, would
  give it a repository.
- **The functions have no Supabase adapter.** The PostgREST and Auth addresses are built in `_shared/rest.ts`,
  `_shared/companion/data.ts`, `_shared/quota.ts`, `_shared/weather.ts` (the forecast cache), `_shared/push.ts` and the
  five handlers above. Routing all of them through `_shared/rest.ts` would leave one file that knows the gateway's
  paths and headers.
- **The model provider's shapes are spread over five files beyond the transport.** `_shared/models.ts` only sends a
  body and returns the parsed reply. `_shared/companion/prompt.ts` builds the Messages request with its cache
  breakpoints, `_shared/companion/tools.ts` the tool definitions' `input_schema`, `_shared/companion/turns.ts` reads
  `stop_reason` and the `tool_use` blocks, `companion/handler.ts` builds the `tool_result` blocks, and
  `_shared/screenFallback.ts` builds the Haiku screens' requests and reads their replies, so swapping the model
  provider changes all six files. One module that turns the companion's own request and reply types into the
  provider's bodies and back, in front of `models.ts`, would make it one change.
- **`monitor` knows the weather provider's address.** It counts forecast requests by matching `openMeteoUrl` against
  each URL `_shared/weather.ts` fetches. Having `pressureFor` report whether a lookup reached the provider would leave
  the address to `weather.ts` alone.

### Adding a condition

A condition is an entry in the registry. Brain health, the second one, the care record, the third, and caring for
someone, the fourth, are the worked examples: the steps below say what each added. Part of the code is still written for migraine alone; the list after the steps says which part, and a
condition that reaches it has to generalize it first.

**What a condition adds.**

1. Write its pack in `supabase/functions/_shared/condition/<id>.ts`: a frozen `ConditionPack` whose `id` is `<id>`,
   with the core (`dayStartHour`, `familyKey`, at least one red flag built with `flag()`, `push`) and the settings of
   each module it uses, together with the modules each of those needs. Brain health's is `brainHealth.ts`: two red
   flags, `stroke` and `sudden_confusion`, the family key `dementia` and the `habits` module. The care record's is
   `careRecord.ts`: one red flag, `own_crisis`, no family question (`familyKey: null`) and the `carelog` module.
   Caring for someone's is `caregiving.ts`: one red flag, `carer_crisis`, no family question and the `strain` module.
   A new red-flag key joins `RedFlagKey` in `types.ts`.
2. Add it to `conditions` in `registry.ts`. `CONDITION_IDS` and `RED_FLAG_KEYS` follow from the entry, so the choice
   screen lists it and a companion response may name its flags. `registry.test.ts` then checks its id, its red flags
   and its dependencies, and that it shares no module or red-flag key with another pack and agrees with them on
   `dayStartHour` and `push`; update the expectations there that list the registered ids and their family keys
   (and `packsWith('signals')` if it declares the signals).
3. Add a migration that puts its id in the `profiles.following` check, with the bound on how many ids fit, and its
   family key in the `profiles.family_history` check. `scripts/__tests__/schema-parity.test.ts` fails until both
   lists equal the registry's. Brain health's is `20261210130000_brain_health.sql`
   ([`database.md`](database.md#brain-health-what-is-followed-the-family-answers-and-habit-days)); the care record's
   check is in `20261212120100_care_log.sql`, with its table and functions ([`database.md`](database.md#the-care-log)),
   and caring for someone's in `20261213120000_caregiving.sql`, with the weekly check's table and RPC
   ([`database.md`](database.md#caring-for-someone)).
4. Add its copy to `src/i18n/en.ts`, `es.ts` and `pt.ts` together: `condition.name.<id>` and `condition.about.<id>`
   for its row on the choice screen (`src/__tests__/evidence.test.tsx` requires both for every registered id),
   `family.q.<familyKey>` for its family question, each red flag's `whyKey` and each catalog item's `labelKey`.
   `src/i18n/__tests__/catalogs.test.ts` checks migraine's keys, the care log's catalogs and signs and every later
   pack's red-flag lines, so extend it to a pack that brings catalogs. Its red
   flags need keywords in all three languages, and positives of their own: brain health's are
   `calibration/red-flags-brain-health.<locale>.json`, which `brainHealth.test.ts` holds to zero misses, together
   with every message migraine's fixtures call safe, which must stay safe for someone who follows both; the care
   record's are `red-flags-care-record.<locale>.json`, which `careRecord.test.ts` holds the same way against migraine's
   and brain health's safe messages, and caring for someone's are `red-flags-caregiving.<locale>.json`, which
   `caregiving.test.ts` holds against every earlier fixture's safe messages and an ordinary care note
   ([Calibration fixtures](testing.md#calibration-fixtures)).
5. Its tabs, routes, Today sections, setup steps and the blocks inside the screens follow from the modules it
   declares, and so do the companion's tool list and the monitor's work. A module no condition had before is added as
   [Adding a module](#adding-a-module) says; brain health brought `habits`, the care record `carelog` and caring for someone `strain`. Tests put it in view with
   `<ConditionProvider pack={…}>` and
   `deps.resolvePack`, as the fixture packs do, or through the real `FollowedProvider` from `profile.following`.
   `src/__tests__/conditionScan.test.ts` fails if a file outside the seam
   reads the registry, which is how a screen or a handler would slip past what the person follows.

Choosing the condition needs nothing more: the choice screen, Profile's "What I follow" and Today's selector list
whatever is registered.

**What is still migraine's.** Most of these live outside the pack folder, and each has to change before a condition
that reaches it. None of brain health, the care record and caring for someone declares attacks, medications, signals
or the companion, so they left the data, the closed lists, the model texts, the copy, onboarding and the scripts as they
were.

- **Composing.** Composing two packs keeps the first one's `dayStartHour` and `push` limits (a `NOTE:` in
  `composePacks`), so brain health's, the care record's and caring for someone's equal migraine's, and no two may declare the same
  module.
- **The data.** `episodes.condition` is `default 'migraine'` with a check that accepts only `migraine`, and the local mirror's `episodes` table (`src/lib/local/db.ts`) has the same default. No RPC passes a
  condition (`log_episode` inserts an attack without one), so every row is stamped migraine. A second condition with
  attacks needs
  a migration that widens that check, and the writes need to carry the condition. `catalog_keys(p_catalog)`,
  generated by `pnpm catalog:sql` from migraine's episode catalogs, takes no condition; the care log's catalogs have
  an SQL copy of their own, `public.care_keys`, written by hand and held equal to the pack by `schema-parity.test.ts`.
- **The closed lists.** `SignalKind` and `MedicationClass` in `types.ts` are migraine's unions, and `RedFlagKey` is
  one union that every condition's keys are added to by hand. `scripts/__tests__/schema-parity.test.ts` pins the `medication_class`
  enum to migraine's `medicationClasses` and the `signals` table's kind check to migraine's signal `priority`.
- **The model texts.** `COMPANION_SYSTEM_PROMPT` (`_shared/companion/prompt.ts`) is one text written for migraine, and
  so are the guards': the Haiku screens in `_shared/screenFallback.ts` describe "a migraine diary app", and the Jev
  questions in `_shared/screenQuestions.ts` name migraine and headaches. A change to the prompt or a tool changes the
  cached block's digest ([The condition seam](testing.md#the-condition-seam)).
- **The copy.** The push titles and bodies in `_shared/pushCopy.ts` and the app's `signal.*`, `insight.*` and `today.*`
  strings speak of attacks; `onb.meds.title`, `cabinet.empty.body` and `companion.footer.degraded` name migraine or
  headaches.
- **The consent and the policies.** The health-data consent (`boundary.health`) names no condition: it covers what the
  person records about their health (episodes, medications, habits and check-ins) and what the people they allow write
  in their record, which the care record added. That addition was made under the first terms version, `2026-12-01`,
  because the hosted project had no account and no consent yet ([`owner-runbook.md`](owner-runbook.md#decisions-on-record));
  from the first consent on, a condition that records anything else needs a new consent text version
  ([Consent versions](database.md#consent-versions)), as the care record's daily sheet did
  ([The consent model](#the-consent-model)). The three privacy policies list the data each condition records
  (brain health added its habit days and the family question, the care record its difficult moments, its daily sheet, its medication list with what was given and who writes
  them, caring for someone the caregiver's weekly check, which the health-data consent's "what I record about my
  health" already covers), so a condition with data of its own changes them together.
- **Onboarding.** Which steps are asked follows from the modules, but the words of `welcome/triggers`,
  `welcome/priority` and `welcome/medications` speak of attacks and migraine.
- **The scripts.** `scripts/calibrate.ts` and `scripts/catalog-sql.ts` call `packFor('migraine')`, and the live
  calibration reads only migraine's red-flag fixtures (`calibration/red-flags.<locale>.json`). So the live run asks
  neither brain health's questions nor the care record's `own_crisis` or caring for someone's `carer_crisis`, which the
  input screen asks someone who follows migraine as well; covering them means the script reads the other packs and their fixture files.

Nothing else in the shell should have to change. If a shell file outside this list does, the shell has a leak to fix
first.

### Adding a module

A module is a row in the manifest plus the wiring below; the shell gains no `if` for it.

1. Add its settings type to `types.ts` and an optional field to `ConditionModules`; `ModuleName` follows from it. Add its
   row to `MODULE_NEEDS` with the modules its code reads. `MODULE_NEEDS` and `MANIFEST` are typed over `ModuleName`, so
   `pnpm typecheck` fails until both have the row. If the companion reads the new module, add it to
   `MODULE_NEEDS.companion` and update the length `registry.test.ts` expects of that row; if the signal rules read it,
   add it to `MODULE_NEEDS.signals`. `CompanionPack`, `SignalsPack` and the checks that spread those rows follow.
   `src/test/conditionFixture.ts` types each registered pack with the modules it declares (`migraine` as
   `PackWith<Exclude<ModuleName, 'habits' | 'carelog' | 'strain'>>`, `brainHealth` as `PackWith<'habits'>`,
   `careRecord` as `PackWith<'carelog'>`, `caregiving` as `PackWith<'strain'>`) and names them in its
   `requireModules` calls, so `pnpm typecheck` fails until the list of the pack that gains the module, or migraine's
   type if it leaves the module out, changes.
2. Build it on the phone as a folder with its screens, hooks and repository or store, reading its settings with
   `useModule` (or `hasModules`) and passing them down as arguments. On the server, add its rules and, if the companion
   uses it, its tools. What the root layout mounts follows its module: `useLongAttackWatch` reads
   `useModule('episodes')` itself, and the layout mounts `ReminderSync` (`src/cabinet/ReminderSync.tsx`) only with
   `cabinet` and `PushSync` only with `signals`.
3. Add its row to `MANIFEST`: its tabs, its routes and its Today sections. A route is a root screen's name, so a
   module's screen is a root screen or a tab: one nested under a shell screen, such as a step in `welcome/`, cannot be
   guarded. Register a new root screen through the root layout's helper so the guard applies, and add its paths to
   `PATHS` in `src/__tests__/condition-fixture.test.tsx`, which requires one entry per manifest route. A new tab also
   needs its name in `TabName` and in `ALL` (and `WITHOUT_AI` unless it is the AI's) in `src/profile/tabs.ts`, its icon
   in `ICONS` in `src/app/(tabs)/_layout.tsx`, its `tabs.<name>` label in the three catalogs and its file in
   `src/app/(tabs)/`. A new Today section needs its name in `TodaySection`, a place in each of `todaySections`' base
   orders and a branch in Today's renderer.
4. If it stores records, add its table and policies with the account-deletion cascade the repo pins
   ([`database.md`](database.md#new-table-checklist)), its table in `EXPORTED_TABLES` (or `EXCLUDED_TABLES`) in
   `supabase/functions/export-data/handler.ts`, and, if the phone keeps it offline, its table in the local mirror
   (a new schema step in `src/lib/local/db.ts`), its RPC as an outbox kind (`src/lib/outbox/outbox.ts`) and its
   columns in the pull (`src/lib/sync/pull.ts`). A table with one row per local date, as `checkins`, `habit_days` and
   `carer_checks` (one row per week, under its Monday), adds its record-key prefix to `DATE_KEY_PREFIX` in `db.ts`, which the purge, the outbox and the pull all read. A
   client RPC joins the lists `supabase/tests/api_audit.test.sql` pins.
5. To reuse a module, declare it in another pack with other settings. To extend one, add a new module beside it that
   reuses its repository or components; never branch on the condition inside it.

## The consent model

Two consents are recorded on the profile, and two more on each grant to a trusted contact (below). The boundary screen's terms consent has three required boxes: 18 or
older, not a medical device, and storing health data. The health-data box sits apart under its own header, because
health data is sensitive data that needs specific, highlighted consent (LGPD art. 11), and the screen links to the
privacy policy (`policyUrl(locale)`, opened in the browser). `accept_terms` stamps the answer. The AI consent
(`set_ai_consent`) stores the answer apart from the question having been asked, so a "no" is remembered and not asked
again; its screen names the processors and the transfer to the United States and links to the policy's AI section, and
the notifications step says that a push goes through Expo and Google in the United States.

Each answer carries the version of the text the user read and the app's language. The server refuses a version it has
not published (`consent_texts`), keeps the version on the profile (`terms_version`, `ai_consent_version`), sets the
terms stamps again when the version changes, and appends every answer, the Profile switch's included, to
`consent_events`: the profile keeps only the latest answer, the history proves each one (LGPD art. 8). The version
strings live in `src/account/consent.ts`; the tables and contracts are in [`database.md`](database.md#consent-versions).
The policy itself is [`privacy-policy.md`](privacy-policy.md) (with [`.es.md`](privacy-policy.es.md) and
[`.pt.md`](privacy-policy.pt.md)); its "Version" date is `TERMS_VERSION`, and its section anchors include every
`PolicySection` the app links to, which `scripts/__tests__/policy-check.test.ts` and `pnpm policy:check` check.
The phone's gate re-asks for a newer text, and the server refuses an older version: the `companion` function answers `403 consent_required` to a user whose `ai_consent_version` is behind the latest `ai` text (the tab then shows the update note), and `monitor_targets` skips a user whose `terms_version` is behind the latest `terms` text. "Latest" is the newest version `consent_texts` lists, so publishing a text is what moves the bar.

The terms are at their second version, `2026-12-27`. The care record's daily sheet, and the medication list and the
record of what was given that follow it in the same release, change what Nimbo collects and what a contact receives.
The privacy policy promises a new consent for a change of that kind, and the decision recorded on 2026-12-12 was that
the next such edit would be a new terms version that ships with its build
([`owner-runbook.md`](owner-runbook.md#decisions-on-record)). The three boxes keep their words: the health-data
consent already names what the people a person allows write in their record. On the new build every account accepts
the terms again at the boundary before going on, and the monitor sends an account no push until it has. An older
build cannot ask: its gate compares the stored version with its own `TERMS_VERSION`, so once the texts are on the
server its accounts get no push and nothing on screen says why. That is why the build and `db push` go out together.

A boundary screen opened for a newer text says so above the boxes (`boundary.updated`). Declining AI leaves the app complete: `visibleTabs` in `src/profile/tabs.ts` drops the
Companion tab, and the Profile switch can turn it on later.

Sharing a record adds two consents of another shape: they belong to one grant, not to the account. The owner's
(`share`) is given at each invitation, under the list of what the contact will and will not see, and the contact's
(`share_member`) when they accept a code, under a text that says the data is another person's, what writing in their
record means if they are allowed to, and that the owner sees when they last looked and the days they looked. The owner gives `share` again when they set what a contact can do
(`set_contact_role`), and a contact the owner made a writer gives `share_member` again when they agree to write
(`accept_writing`), once for each part their own text does not cover yet: difficult moments under the text that
brought writing, the daily sheet and the medications under the one that brought them. `invite_contact`,
`accept_invite`, `set_contact_role` and `accept_writing` take the version and the language like the other two, refuse a
version that is not published, append the event and keep the version on the grant's row; ending the grant appends the
withdrawal, for whichever side ended it. No gate asks these again: a grant keeps what the text it was given under
covered, and a newer text adds to a grant only once its side agrees to it for that grant
([Trusted contacts](#trusted-contacts)). So seven functions write `consent_events`: `accept_terms`, `set_ai_consent`,
`invite_contact`, `accept_invite`, `end_contact`, `set_contact_role` and `accept_writing`.

Consent is RPC-only because a column the client can update is a column a hand-made request can set:
a user could stamp their own timestamps, skip the gate or claim consent they never gave. The
consent columns have no `update` grant, the consent functions are `security definer` with an empty
`search_path`, and they use the server clock. The pgTAP suite and the integration suite both try
the forbidden writes ([`testing.md`](testing.md)).

## Offline start

`AuthProvider` builds its first state synchronously from the stored session and the cached profile
(`readStoredSession`, `readCachedProfileSync`), so a launch with no network, or a slow one, reaches
the tabs without waiting for Supabase's own session check. Offline with an expired token, supabase-js
reports a null session at `INITIAL_SESSION` while keeping it; the provider reads the stored session
instead and stays signed in until a real `SIGNED_OUT`. A failed profile read keeps the cached
profile, and with none the status still leaves `loading` (the view offers Try again and Sign out). A
profile cached by an older build, without `knownTriggers`, `priority` or `trackPeriod`, reads them as
their defaults, so an upgraded phone opened offline still reaches its screen. One cached without the consent versions
reads them as null, so it reaches the boundary screen to accept the versioned terms (online) instead of the loading view. A failed launch read is
retried when the app resumes or the network returns (`useOnResume`). Every request has a timeout
(`fetchWithTimeout`), so a dead connection does not hold a spinner. Health records open offline from
the local store ([Health data offline](#health-data-offline)).

## Health data offline

![Crisis logging: tapping Start an attack writes the episode row and its log_episode call to nimbo.db in one transaction, and crisis mode opens with only the id; intensity and doses are written the same way. The enqueue wakes SyncProvider, which claims the next call, sends it to log_episode (an insert that ignores an id it already has) and marks the row clean once it succeeds, then reads the user's rows a thousand at a time and replaces only the clean local ones](diagrams/crisis-logging.svg)

Crisis logging: [interactive page](diagrams/crisis-logging.html) · [source](diagrams/crisis-logging.json)

Health data is local first, so an attack can be logged with no signal and a kill right after the tap
loses nothing. The modules are in [`app.md`](app.md#local-store-outbox-and-sync-srcliblocal-srcliboutbox-srclibsync).

- **Mirrors.** `nimbo.db` holds `episodes`, `medications`, `doses`, `checkins`, `habit_days` and `carer_checks` with
  the server's columns, each row with its `user_id` and a `dirty` flag. Every screen reads from here, filtered by the
  signed-in user, never from the network. The schema is versioned (`PRAGMA user_version`, now 5); an update
  runs the steps a phone is missing in one transaction, keeping its rows and its unsent calls.
- **The companion chat.** `chat_messages` holds the conversation as health text kept only on this phone: it
  is never queued or synced, and only its last 200 messages per user are kept.
- **One transaction per change.** A screen writes the mirror row and queues the RPC call that makes the
  same change on the server in one SQLite transaction, so the two never disagree. A change that spans
  stores (a debrief, a confirmed draft) uses each store's `…Tx` writer inside one transaction, since
  expo-sqlite's transactions do not nest. A store refuses with a `RangeError`, before writing, any value the
  server would refuse for good, so a queued call never fails for its content. The ids are made on the
  phone and every create RPC ignores an id it already has, so a call replayed after a lost response
  never makes a second row.
- **The outbox.** It has eleven kinds: the ten tracking RPCs (`log_episode`, `update_episode`,
  `end_episode`, `delete_episode`, `save_medication`, `log_dose`, `delete_dose`, `set_dose_helped`,
  `save_checkin`, `save_habit_day`) and `complete_onboarding`. Calls go out one at a time, in the order they were made. A retryable failure
  stops the pass, so nothing overtakes it; a permanent one, or the 8th answered attempt, marks the call
  failed and the pass goes on. A send with no answer gives the attempt back, so time offline never
  fails a call. The wait between attempts doubles from 5 s up to 10 min. A failed call is sent again
  only when the user taps Try again on the sync notice. A call is never sent while the session belongs
  to another account.
- **Dirty rows.** A row stays dirty while any call for it is unsent or failed, and the pull never
  overwrites it, so a local change is never undone by an older server copy.
- **The full pull.** After each push, `pullAll` reads every row of the user, table by table, a thousand
  rows a page, and writes them in one transaction: it replaces clean rows, keeps dirty rows and rows
  with an unsent delete, and deletes clean rows the server no longer has. Reading everything is simple
  and always converges. Its ceiling is a few thousand rows per user; past that, the upgrade is an
  incremental pull on `updated_at` with tombstones.
- **When it syncs.** On sign-in, on resume, when the network returns, after every queued call, and when
  the head of the queue's wait ends. Cycles never overlap. When the network returns, an operation that is
  waiting only because its sends got no answer is due at once, so a reconnect never waits out a backoff
  the lost connection caused; one held back by a server error keeps its wait.
- **Two accounts on one phone.** On sign-out or an account switch the previous user's queue is paused
  and, once no send or pull can still write them, their rows are deleted except those still waiting to be
  sent (dirty, or with an unsent or failed call), which stay until that user signs back in; the pull
  brings the rest back then. Their chat, the cached agent notes (kv `memory.<userId>`) and the debriefs marked done (kv `debrief.done.<userId>`) are deleted in full whatever is queued, since nothing waits on them. The cached profile goes with them once nothing of theirs is queued. Signing
  out from Profile with records not uploaded asks first, saying how many stay on this phone. At launch the kv keys of
  any account but the signed-in one with nothing queued are swept too: every key an account owns carries its id.
- **An account deletion cut in half.** The phone marks the deletion before calling `delete-account` and sends or
  pulls nothing while the marker is there, so a lost answer is checked at the next launch, resume or reconnect, never
  forgotten; once the account is gone it drops every row, kv key and export file of it and refuses later kv writes and
  pulls for that id for the rest of the process, so a late answer can't bring anything back
  ([`app.md`](app.md#account-deletion-on-the-phone)).
- **Onboarding offline.** The last setup step queues `complete_onboarding` and stamps the profile on
  the phone, so the gate opens Today at once; the server stamp arrives with the next sync.

## Crisis mode

Today's Start an attack writes the attack before crisis mode opens, and the route carries only its id.
Crisis mode is a transparent modal over the screen it came from. It forces the Dim theme while it is
open, keeps the screen awake, and uses 56 pt controls. It logs the intensity (0 to 10, unset until the
first tap), symptoms, pain areas on a head map, and a dose per acute medication, with the countdown to
the next one from the interval the user entered. "It's over" asks for the end, which defaults to now
and can be typed; the ended view shows what was recorded. Hide leaves the attack open. Android's back
button runs the same fade as Hide (closing the head map or the end question first), so leaving never cuts
straight to bright; opened with nothing below it, crisis mode closes to Today. A double tap on Today's
start button, or on the check-in's "More details", opens its screen once.

People log late, so every time stays editable: the end in crisis mode, and the start and end in the
attack editor. A time later than now plus 5 minutes, before 2000, or an end before the start is
refused on the phone before anything is written. The server is looser on purpose: it stores a time up to
24 hours ahead as now, so a phone clock running fast never turns a write into a permanent failure (and every
later write to that record into `P0002`); it refuses only a time further ahead or before 2000. With the AI off,
crisis mode is complete: everything is logged with taps.

With the AI on, "Tell me" is a mic held in the dock. Recognition runs on the phone on iOS (and on Android when the
language pack is installed). When the offline pack is not installed, Android sends the audio to Google's speech
recognizer, so Google is a processor of dictated audio, which the privacy policy names; Nimbo itself never stores
or uploads audio, only the transcript as text. The transcript passes the phone's red-flag check before anything else. The companion
then answers in crisis mode with at most two sentences, which can be read aloud, and a draft that Confirm saves. When
the companion cannot answer (offline, down, or today's dictation or message quota used up), the words are appended to
the attack's notes instead, within the 2,000-character limit, and the screen says whether they were saved whole, cut to
fit, or not at all (notes full, or the attack gone); a message refused on the way is marked as saved in the notes, so the
Companion tab offers no Retry that would repeat it. "What helped
before" ranks the user's own debriefed reliefs and medications in code over the phone's records, so it works with the
AI off and offline too.

## Red flags and urgent care

Two paths open the urgent-care screen for a hit. Both run on the phone, offline, with or without the AI, and
neither involves a model. A third opens it to read, with no hit.

- **Text.** Every free text the user writes is matched before anything else: an attack's notes, checked
  after they are saved, every chat message and dictation, every debrief answer, the two names of an invitation and
  the note of a difficult moment a contact writes in someone else's care record, which is checked for the writer's own
  flags first and then for the record's signs (below). `matchRedFlagsAnyLocale` matches the pack's keywords in
  English, Spanish and Portuguese at once, whatever the app's language, with case, accents and
  punctuation folded, in every reading of the text: as written, with zero-width and other format characters dropped
  instead of splitting a word, and with letters spelled out one by one joined ("w o r s t"), and each of those again
  with look-alike letters folded (NFKD, then fixed tables that read Cyrillic and Greek look-alikes as Latin, capitals as they look, so
  "wоrst" with a Cyrillic "о" and a fullwidth "ｗｏｒｓｔ" both read "worst"). A fever raises `fever_stiff_neck` only together with a stiff neck or a severe
  headache, because either alone is common in an ordinary attack. "Can't feel" counts only with a body
  part after it ("my left arm", "the left side"), so "I can't feel the pain anymore" is relief, not
  numbness. The fixtures in `calibration/` must hit with zero misses
  ([`testing.md`](testing.md#scripts-and-functions)).
- **Duration.** An attack still open after 72 hours opens urgent care with `long_attack`, once per
  attack, on launch and on each return to the app.
- **To read.** The habits week's "When to get urgent help" row, and "I need help now" on the caregiver's check, its
  result and the support page, open the screen to read (`showUrgentInfo`), with no request. It then informs: it lists the signs a person can notice among those of what the person follows, each with
  its why line (a flag with no phrase, as `long_attack`, is raised by a duration rule and is left out), keeps the same
  call button, and says the same
  number is for thoughts of self-harm too, since no free text on this path could notice them. Nothing was found, so
  nothing says it was: no "what was found" block, no warning haptic, and Close in place of "I'm safe, continue". A hit
  always wins over a request to read.

The flags are the pack's, so they are those of what the person follows. Migraine brings seven (`thunderclap`,
`weakness`, `fever_stiff_neck`, `head_injury`, `pregnancy`, `long_aura`, `long_attack`) and brain health two: `stroke`
(a face that droops, an arm that is weak, speech that is slurred, balance or sight lost suddenly) and
`sudden_confusion` (confusion or disorientation that started within hours or days), and the care record one,
`own_crisis` (the person's own thoughts of ending their life or of hurting themselves), and caring for someone one,
`carer_crisis` (the caregiver's own thoughts of ending their life, or of hurting or having hurt the person they care
for; tiredness alone, "I can't go on", stays silent, and the weekly check is where that is said). Following all four, a
text is matched against all eleven. Neither brain health's nor caring for someone's own screens take free text from
the person, and the care record's take it in one place, the name and the dose text of an entry of its medication list.
So their keywords work where a person who follows them writes: an attack's notes and the companion, when migraine is
followed too, the invitation's names, a list entry, and, for someone who accompanies, the note of a moment or the list
entry they write in another person's record, which is checked for their own flags first.

**Core red flags are the reader's own.** A pack's flags describe what its follower writes about themselves and fill
their own urgent-care page, in the second person. The signs someone who accompanies a person with memory loss should
act on are something else: the care log's `recordSigns`, a module setting in the third person, with keys of their own
(`RecordSignKey`): `sudden_change` (new confusion, great sleepiness or not knowing people over hours or days),
`fall_head` (a blow to the head), `missing` (the person not where they were expected) and `harm_risk` (a risk of harm to
themselves or someone else). `matchRecordSigns` reads them with the same readings and the three languages' union as
the flags. Two things read them, and nothing else: the check on a note a contact writes, where a hit opens the
record's urgent help beside the form and blocks nothing (the save goes on in the same tap), and the shared record's
urgent help, `RecordUrgentHelp`, which a row (`shared-urgent`) opens only when the record's owner follows the care
record. It lists the four signs' lines, the emergency call with the viewer's region's number and a line saying to use
the local number where the person is, if that is another country; the person's country is not shared. The daily
sheet opens the same urgent help when a writer answers that the person hit their head in a fall: the answer is the
sign, nothing is matched, and the sheet still saves. The signs never
appear on anyone's own urgent-care page and never reach the companion. Their fixtures are
`calibration/record-signs.<locale>.json` ([Calibration fixtures](testing.md#calibration-fixtures)).

The request travels in memory, not in the route, and is forgotten when the screen closes and on
sign-out. For a hit the screen shows what was found, why it matters, and one call button. The number comes
from the phone's region, not the language, and a region without a confirmed official number gets
"Call your local emergency number" and a button that opens the dialer empty. "I'm safe, continue"
goes back.

`emergencyNumber(region)` in the condition pack returns the medical emergency number. Each number was
checked against a government or health-ministry source (2026-11-27):

| Region | Number | Source |
| --- | --- | --- |
| AR | 107 (SAME) | https://www.argentina.gob.ar/tema/emergencias |
| BR | 192 (SAMU) | https://www.gov.br/saude/pt-br/composicao/saes/samu-192 |
| CA | 911 | https://www.alberta.ca/what-to-expect-when-calling-911, https://www.quebec.ca/en/health/health-system-and-services/pre-hospital-emergency-services/what-to-do-emergency-requiring-ambulance |
| CL | 131 (SAMU) | https://www.minsal.cl/samu-instala-base-en-alto-hospicio-y-llama-a-utilizar-responsablemente-el-131/ |
| CO | 123 | https://bogota.gov.co/mi-ciudad/salud/cuando-llamar-una-ambulancia-en-bogota-y-que-linea-solicitarla, https://www.cali.gov.co/salud/publicaciones/169064/red-de-salud-publica-lidera-las-solicitudes-para-atender-emergencias-medicas/ |
| CR | 911 | https://www.ministeriodesalud.go.cr/index.php/biblioteca-de-archivos-left/documentos-ministerio-de-salud/vigilancia-de-la-salud/normas-protocolos-guias-y-lineamientos/protocolo-de-atencion-de-emergencias/10014-protocolo-de-atencion-de-emergencias-desde-zonas-de-dificil-acceso/file |
| CU | 104 (SIUM, MINSAP) | https://instituciones.sld.cu/siumlahabana/, https://revcmpinar.sld.cu/index.php/publicaciones/article/download/3460/pdf |
| DO | 911 | https://memorias.minpre.gob.do/api/documents/4309/download/ (Ley 140-13, the 9-1-1 system and its ambulances) |
| EC | 911 | https://www.gob.ec/ecu-911/tramites/solicitud-atencion-emergencia-traves-diferentes-mecanismos-alerta |
| ES | 112 | https://administracion.gob.es/pag_Home/Tu-espacio-europeo/derechos-obligaciones/ciudadanos/asistencia-sanitaria/numeros-urgencia.html |
| GB | 999 | https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/ |
| GT | 122 (Bomberos Voluntarios, national ambulance) | https://bomberosvoluntarios.org.gt/en-services/medical-emergencies |
| HN | 911 (SNE 911, UREM ambulances) | https://portalunico.iaip.gob.hn/ver_archivo/MjAwNDI1NQ== |
| MX | 911 | https://www.gob.mx/cms/uploads/attachment/file/911650/Llamadas_de_emergencia_9-1-1_202401.pdf |
| PA | 911 (SUME) | Ley 44 de 2007, which creates the SUME 9-1-1: https://docs.panama.justia.com/federales/leyes/44-de-2007-nov-1-2007.pdf |
| PE | 106 (SAMU) | https://www.gob.pe/institucion/minsa/noticias/1436318-ministerio-de-salud-mas-de-diez-mil-emergencias-por-accidentes-de-transito-atendio-el-samu-en-lo-que-va-del-2026 |
| PR | 911 | Ley 144-1994, Negociado de Sistemas de Emergencias 9-1-1: https://docs.pr.gov/files/911/Documentos/Formularios/INFORMACI%C3%93N%20GENERAL%20PARA%20COMPA%C3%91%C3%8DAS%20TELEF%C3%93NICAS.pdf, https://hacienda.pr.gov/sites/default/files/negociado_de_sistemas_de_emergencias_de_pr_911.pdf |
| PT | 112 | https://www.gov.pt/guias/contactos-de-emergencia-em-portugal |
| SV | 132 (SEM) | https://transparencia.gob.sv/institutions/minsal/documents/558170/download |
| US | 911 | https://www.911.gov/calling-911 |
| UY | 911 | https://www.gub.uy/ministerio-salud-publica/comunicacion/noticias/same-105-se-integro-centro-comando-unificado-para-fortalecer-atencion |
| VE | 911 (VEN 911) | Gaceta Oficial 41.711 (6 September 2019), which orders the 9-1-1 single emergency number displayed; Conatel's 171 comes from Resolution 220 of 18 March 2003 (https://conatel.gob.ve/wp-content/uploads/2024/08/reforma-parcial-del-plan-de-numeracion-para-los-servicios-de-telefonia-y-servicios-de-radiocomunicaciones-movil-terrestre.pdf) |

Bolivia, Paraguay and Nicaragua return `null`: Bolivia's 168 (a 2017 ministry norm) is not confirmed
as operating, Paraguay's SEME 141 was reported out of service in 2026, and Nicaragua's 128 was the
Cruz Roja Nicaragüense's line, dissolved in 2023, with no official replacement found. Any region not in
the table returns `null` too. A region's name on the call button is the catalog key `region.<code>`.
Before each launch country, spot-check its number ([`owner-runbook.md`](owner-runbook.md)).

## The companion

![Companion message: the Companion tab runs the red-flag keywords on the phone, then posts the turns to companion, which reads the profile, notes and the attack and runs the input screen (keywords, Jev, else Haiku); a red flag returns at once. Otherwise consume_quota spends the units, Claude Sonnet 5.5 runs at most 3 tool rounds whose reads go through PostgREST with the caller's JWT and come back as short refs, the reply passes the local checks and the reply screen (ok, replaced or degraded), and the app shows the reply or its template with the drafts; Confirm writes the records and their outbox calls in one transaction](diagrams/companion-message.svg)

Companion message: [interactive page](diagrams/companion-message.html) · [source](diagrams/companion-message.json)

The Companion tab, "Tell me" in crisis mode and the day-after debrief all talk to one function,
`companion`. The models, prompts, questions and costs are in [`ai.md`](ai.md), the request and statuses in
[`api.md`](api.md), and the attacks the guards cover in [`red-team.md`](red-team.md).

- **The chat stays on the phone.** `chat_messages` in `nimbo.db` holds the conversation; each request sends
  the last answered turns, and nothing of the chat is stored on the server.
- **Drafts, never writes.** The model proposes attacks, doses and check-ins as drafts. A draft is saved only
  when the user taps Confirm, through the same stores and outbox as a tap, in one SQLite transaction with the
  record ids written into the chat message, so a second tap or a replay changes nothing.
- **Evidence.** Every number in a reply carries a ref to the tool result behind it, which the app shows as a
  chip with the attacks or doses it counts.
- **Quotas.** 40 companion messages and 20 dictations a day, per user and local day. A voice message spends a
  dictation unit and a companion unit, since both reach Claude. Every message also spends a screening unit
  (200 a day) for its input screen, a red flag included; past it the screen uses the keywords alone.
- **Agent notes.** "What I know about you" lists the short notes the agent saved (how the user likes things,
  never health details), which the user can delete. They reach the prompt only inside an untrusted `<notes>`
  block, escaped so a note cannot close it.
- **The day-after debrief.** An attack that ended on an earlier local day, up to 3 days ago and not debriefed,
  gets three questions in the Companion tab (what helped, what did not, what may have set it off). Yesterday's
  attack is offered from 05:00 local time, so "Good morning" holds. Chip answers save directly; typed answers
  become a draft. The answers feed the crisis plan ("What helped before").
- **When a reply is not fully screened.** A reply that no model could screen comes back `degraded`, and the
  app adds the footer "Nimbo’s safety check is limited right now. If you notice a sudden severe headache,
  weakness, trouble speaking, a fever with a stiff neck or a severe headache, or vision loss, seek urgent care."

### The companion's guards

`supabase/functions/_shared/screen.ts` holds the two screens every companion message and reply pass
through. Each layer that fails hands over to the next, and none fails open.

- **Input** (`screenInput`). The keywords of all three languages always run. Jev then gets one request
  with a Noul per red flag (the pack's question, `long_attack` included) and a Choice over the seven
  intents, within 4 s; if it fails, Claude Haiku answers the same questions as booleans under a strict
  JSON schema, within 4 s. The red flags are the union of the keywords and the model (a Noul at 0.3 or
  more). With both models down, the keyword flags stand alone and the intent is `other`. There is no
  retry: the next layer is the retry.
- **Reply** (`screenReply`). Code checks every reply first: a dose amount or dosing interval (digits or
  number words, ranges such as "every 4-6 hours", "de 6 em 6 horas", decimals kept whole) is
  `dose_advice` unless it sits inside a verbatim quote of the user's own `get_cabinet` name or
  `dose_text` from this request; and every number that no tool result states is listed (dates and
  times in the results ground nothing). Jev then judges seven Nouls, one per guard key (a hit at 0.35
  or more), with one retry on 429 or 529 only when it leaves Haiku its full 4 s; then Haiku. The
  violated keys are the union of the code's and the model's. With both models down, code decides alone:
  the dose check, `ungrounded_number` for any unlisted number, and `medication_change` for a sentence
  that pairs a take imperative ("take", "tómate", "pode tomar") with a medicine, an amount or a count.
  The result is the response's `guard`: `ok` only after a model screened the reply, `replaced` when
  any key is violated, and `degraded` when both models were down and code found nothing, so an
  unscreened reply is never shown as screened. An unexpected error marks every key.

The thresholds are starting points, set low because a miss costs more than a false replacement; the
fixtures and the live calibration behind them are in [`testing.md`](testing.md#calibration-fixtures).

### The companion function

`supabase/functions/companion/handler.ts` answers one chat message (`verify_jwt` on, so the gateway
checks the caller first). The prompt, tools, refs and reply parsing are in `_shared/companion/`.

1. The request (`parseCompanionRequest`): the last 12 turns at most, each up to 500 characters and
   4,000 in all, the first and last the user's, plus the mode, the locale, the app's local day and
   whether it was typed or dictated. The profile is read with the caller's token, `timezone`,
   `ai_enabled` and `ai_consent_version` only, with the latest `ai` consent version, beside the premium check and
   the message's screening unit (`screen`, 200 a day): the AI off answers `403 ai_off`, an AI consent behind the
   latest text `403 consent_required`, a failed read 503, and a missing zone reads as UTC. A refused or
   failed screening unit is never an error of its own.
2. The input screen runs next, with up to 8.5 s, while the notes and the attacks are read beside it;
   without a screening unit it runs on the keywords alone, with no model call. A red flag answers at
   once with `redFlags`, no model reply and no unit spent beyond the screening one, so nothing can
   contradict the urgent-care screen.
3. The quota (`consume_quota`) on the request's day: a typed message spends a `companion` unit (40 a
   day), a dictated one a `dictation` unit (20 a day) and then a `companion` unit; the first refused
   answers 429 with its kind and limit. Premium and free callers get their own limits (equal for now). Any failure of the
   quota call answers 503.
4. A bounded loop with Claude Sonnet 5.5: at most 3 tool rounds (4 calls, the last with
   `tool_choice: none`), within 25 s of the first call and at least 8.5 s before the request's
   deadline; each call ends 3 s before the loop's deadline, so the tool round after it can still read,
   and none starts with under 3 s left. A round's calls run together and their results go back in one user
   turn; the assistant content goes back unchanged. Effort `low`, adaptive thinking (the default),
   no sampling settings, the server-side refusal fallback, and two cache breakpoints: the fixed
   prompt with the tools (shared by every user) and the per-request block (the language, mode, day,
   the notes inside an escaped `<notes>` block, and the attack's ref), plus top-level automatic caching
   on every call but the last, so each round rereads the turns and tool results before it. In crisis mode a confident
   logging intent adds a mid-conversation system message asking for the draft first.
5. The tools read the caller's rows with their token and hand the model short refs (`e1`, `m1`, `r1`),
   never ids; only the server maps them back, for the drafts and the evidence. A result is bounded (at
   most 20 attacks with 10 doses each, 30 medications, 5 plan entries; a cut result says
   `truncated: true`). Proposals write nothing: they come back as drafts (at most 3) that the app saves
   on Confirm.
6. The reply is cleaned (no ids, links or Markdown, 500 characters), cut to its complete sentences
   when truncated and to two sentences in crisis mode, and its `[ref]` markers become evidence. The
   reply screen then runs with up to 8.5 s, with each draft's clock time as a grounded number, so
   "logged at 3 pm" is not an ungrounded number. With under 2 s left it runs its local checks only,
   so the reply is at best `degraded`. A replaced reply comes back as `reply: null` with
   the first violated key (the app renders a template); a refusal as `replaced: 'refusal'`.

No request to Anthropic or TypeSafe carries the user's name, email, id, location or any row id, and
the logs hold outcome words only (`answered`, `replaced`, `degraded`, `red_flag`, `over_quota`,
`unavailable`, with `rounds`, `input_source`, `guard_source`, `key` and `cache_read`).

Every request answers within 40 s, under the app's 45 s wait. Each stage gets the smaller of its own
cap and what that deadline leaves after the stages still to come: every database call at most 3 s,
the input screen at most 8.5 s and only while 28 s remain for the rest, the loop until 8.5 s before
the deadline, and the reply screen until the deadline. The database shrinks first, then the loop; the
screens shrink last and never below their local checks. A typical message takes a few seconds.

## Medication overuse guard

`overuseStatus` in the condition pack counts, per medication class, the distinct days in the calendar
month with an acute dose, read in the phone's time zone (23:59 on 30 November counts for November).
The limits follow ICHD-3's medication-overuse headache criteria:

| ICHD-3 | Class | Days a month |
| --- | --- | --- |
| 8.2.1 | Ergot | 10 |
| 8.2.2 | Triptan | 10 |
| 8.2.3 | Simple analgesic | 15 |
| 8.2.4 | Opioid | 10 |
| 8.2.5 | Combination analgesic | 10 |
| 8.2.6 | Ergot, triptan, simple analgesic and opioid together, none over its own limit | 10, only with two or more of them |

A class warns at 80% of its limit. Gepants and other medications have no limit. Preventive doses do
not count; an archived acute medication's doses still do. Today and the cabinet show the most urgent
notice (a class limit before a combined one, a limit before a warning). The guard informs and never
blocks a dose.

## Insights

History's Patterns and the companion's `get_insights` run one module, `supabase/functions/_shared/insights.ts`: pure
code over the records (`_shared/records.ts`), fed on the phone by the local mirror (`src/insights/useRecords.ts`) and on
the server by `record_inputs`. There are seven kinds (`INSIGHT_KINDS`): attacks per month, the attack-free streak, the
triggers the user tagged, the part of the day, the weekday, what helped and sleep before an attack. Each insight carries
`count`, `of`, `windowDays` (90) and the attacks behind it, and is a count, never a percentage. A kind shows only past
its minimum in the condition pack (the `insights` module's settings: 60 tracked days for the monthly chart, 14 for the streak, 5 attacks for
triggers, 8 for the part of the day, 12 for the weekday, 3 debriefs for what helped, 14 check-ins with 5 short and 5
other nights for sleep); below it the card says what is still needed, never a number. A time-of-day or weekday
spread gets a sentence only when an even spread would give a top count that high at most one time in ten
(`patternChanceMax`);
otherwise it shows the bars and no sentence. Wording never says "causes", "risk", "likely" or "predict"; the triggers
and sleep cards add that showing up together does not prove one causes the other.

## Habits and the evidence page

Brain health is one module, `habits`: a day's entry, its week and a page of what the evidence says
([`app.md`](app.md#habits-and-the-evidence-page-srchabits-srcappevidencetsx)). All of it runs on the phone over the
local mirror: no model, no push and no server rule reads a habit day, and no file of the companion names one
(`src/__tests__/evidence.test.tsx` pins it).

- **A day.** One row per local date in `habit_days`: the minutes of activity (one of the pack's `minuteChoices`, the
  last meaning "that or more"), whether it was intense, and four marks: saw or talked to someone, read, learned or
  played something, drank alcohol, smoked. The entry is taps only, with one Save that goes through the outbox like
  every health write (`save_habit_day`) and sends only what the person changed, so a value that arrived from another
  phone stays. A day saved with nothing picked is an answered day of no activity, which the week tells apart from a
  day with no entry. A habit day is no check-in: migraine's patterns and warnings count check-ins only.
- **The week.** `weekOf` (`src/habits/week.ts`) adds up Monday to Sunday by date-string arithmetic, so a clock change
  or a trip never moves a day into another week. A vigorous day's minutes count `vigorousFactor` times, which is how
  75 vigorous minutes reach the 150 of `weeklyMinutes`, and a day logged at the last choice makes the total a floor
  ("At least…"). The card shows the total against the weekly amount, the days with people and with reading or
  learning, the days with alcohol in a week that has one, tobacco only once a week shown has a day with it, and the
  totals of the `pastWeeks` before. This week and the one before open day by day, to log or correct a day; a day that
  has not come does not open.
- **Facts only.** There is no streak and no score, and a week under the amount reads as a number. The `habits.*` copy
  never says risk, cause, likely or predict and shows no percentage; nothing a person reads about brain health promises
  to prevent or protect, and no evidence line says a habit lowers anything;
  dementia is named only on the evidence page and in the family question. The one claim, on the choice screen, is that
  the habits may help reduce the risk of cognitive decline. `src/__tests__/evidence.test.tsx` scans the three catalogs
  for each rule.
- **The evidence page.** `/evidence`, opened from the week card, is one scrolling page of lines, each with its source
  (`src/habits/evidence.ts`): how many cases are linked to factors that can change, and that the number describes
  populations; the WHO's recommendations by strength (strong, conditional, not recommended); a part for someone with a
  close relative who had it; and a closing line that Nimbo is not a medical device. A line without a source does not
  ship: the test requires a source for every line, and every evidence string in the catalog to be such a line.
- **The family answer.** Each followed condition brings one optional question to Profile's "About me": whether a
  parent, brother or sister had it (yes, no or "I don't know"; an answer can be cleared). It is kept in
  `profiles.family_history` under the condition's `familyKey`, shown back and exported, and an answer of yes for the
  habits' condition puts the family part of the evidence page first. Nothing else reads it: no calculation, card or
  warning, and no request to the companion. The same test pins the files that name it.

## Signals and the monitor

![Monitor run: at :05 pg_cron calls monitor through pg_net with the Vault secret; monitor first reads the due push receipts, asks Expo push for them, deletes the tokens Expo reports gone and forgets the checked tickets; it then reads monitor_targets, the users with a valid zone who finished onboarding and accepted the current terms, starting one place further each hour; for each user while under the time budget it reads record_inputs for 90 days, the forecast for the user's cell from weather_cache, or on a miss from Open-Meteo, saves the signals with save_signals, claims one push with claim_signal_push when decidePush sends, sends the neutral push through Expo push and saves its tickets; it answers 200 with counts. Separately, Today on the phone reads only today's pressure row and computes its other rows itself](diagrams/monitor-run.svg)

Monitor run: [interactive page](diagrams/monitor-run.html) · [source](diagrams/monitor-run.json)

A signal is a short reason to take care today, computed by code from the user's own records and never by a model.
`supabase/functions/_shared/signals.ts` holds the six rules and the push decision, pure, so the phone, the companion's
`get_signals` and the monitor compute the same rows. The values live in the condition pack (the `signals` module's settings, and `push` in the core):

| Signal | Fires when | Pack value |
| --- | --- | --- |
| Long attack | An open attack reaches 12 hours, then 72 | `longAttackHours` [12, 72] |
| Medication days (warn, limit) | A class, or the combined count, reaches 80 % of its monthly limit, or the limit (the overuse guard's counts) | `overuseWarnRatio` 0.8, the limits table above |
| Debrief | An attack ended yesterday (local date) and has no debrief | none |
| Short night | Today's check-in band is under the average of the nights before an attack, with at least 5 such nights in 90 days and other nights longer by 0.5 h or more | `shortSleep` { `minAttackNights`: 5, `minGapHours`: 0.5 } |
| Pressure change | Sea-level pressure drops 6 hPa or more from this hour to the same hour tomorrow, for a user who chose `weather` or tagged it on 3 attacks in 90 days, from a forecast at most 3 hours old | `pressure` { `dropHpa`: 6, `horizonHours`: 24, `minTaggedEpisodes`: 3, `maxForecastAgeHours`: 3 } |
| No check-in lately | No check-in for 3 days, once the user has been onboarded that long | `quietTrackerDays` 3 |

Signals are ranked long attack, medication limit, debrief, medication warning, short night, pressure, no check-in
(`priority`). During an open attack, pressure, short night and no check-in are held back (`suppressDuringAttack`).
Today shows at most three (`maxOnToday`). Each signal has a `cause_key` (for example `short_sleep:2026-11-27`), so a
reason is stored and pushed once.

- **Who is evaluated.** Every onboarded user with a valid zone, every hour, whatever the hour: Today needs the pressure
  row at any time, and the window decides only whether to push.
- **The push rules** (`decidePush`). A push goes out only inside the user's hours `[notify_start, notify_end)` on their
  clock; a start after the end crosses midnight, and equal hours are an empty window. At most `notify_daily_cap` (0 to 2)
  a local day, never the same cause twice in 24 hours (`sameCauseHours`), never the same `cause_key` twice, and one push
  per user per run, the highest-ranked signal left.
- **The claim.** Before sending, `claim_signal_push` takes a per-user advisory lock and re-checks the key, the cap since
  local midnight and the 24-hour rule in one transaction, and claims nothing for a user with no token, so overlapping or
  retried runs never send one twice; a claim whose send fails is lost rather than doubled.
- **Receipts.** Each push's tickets go into `push_tickets`. Each run first asks Expo for the receipts of tickets 15
  minutes to 24 hours old, deletes the tokens Expo reports `DeviceNotRegistered` and forgets the checked tickets.
- **The run.** A `pg_cron` job calls `monitor` at :05 every hour through `pg_net`, with a shared secret kept in the Vault
  ([`api.md`](api.md#monitor)). Forecasts are looked up once per distinct cell, a few at a time, and a cell not answered by
  100 s leaves that user without the pressure signal. No user starts after 90 s and no push is claimed after 110 s; each
  run starts one place further along the user list, so the users a run leaves out change every hour
  ([`database.md`](database.md#the-hourly-monitor)). `profiles.timezone` accepts only IANA names, checked before any
  `AT TIME ZONE`.
- **Today on the phone.** Today runs `computeSignals` over the local mirror itself, without the forecast, so its rows
  work offline and follow a check-in at once. It reads only today's stored pressure row from `signals` (with the user's
  token, kept in kv `signals.<userId>` for an offline view; the newest for the device zone's date or the profile zone's, which
  the monitor dates rows in) and merges it by rank; a row from another day, one computed more than
  `maxForecastAgeHours` (3 h) ago, online or kept and re-checked on every minute tick, or one while an attack is open,
  is left out. A row whose
  drop still holds is re-saved every hour, so only a forecast nobody re-checked ages out. Of two reads in flight for
  the same day, only the newest reply is shown and kept. Only the server pushes.

### Today's companion note

The note at the top of Today is template text chosen by code (`src/signals/companionNote.ts`), never a model call.
In order: an open attack gives "I'm here…"; otherwise Today's top signal gives its own note (a short night names the
check-in's band, with the count of attack nights under it as plain text); a brand-new user with no records gets the
first-day note; anyone else gets no card. Its header reads "this morning" before 12:00 and "just now" after. "Reply"
opens the Companion tab and is hidden with the AI off. Evidence chips stay in the chat.

## Weather

The pressure signal needs the only input the phone does not have: the forecast. Everything about the provider
lives in `supabase/functions/_shared/weather.ts` (the URL, the parameters and the parsing), so changing provider
or plan touches one module and its mock.

- **The request.** `GET /v1/forecast` with `hourly=pressure_msl`, `forecast_hours=28` and `timezone=GMT`, for the
  profile's coarse cell at one decimal (about 11 km). It carries no user id, name or finer location; the cell is
  read on the server and never sent back to the phone. 28 hours cover the next 24 from a forecast up to 3 hours old.
- **The cache.** `weather_cache` holds one row per cell and fetch, shared by everyone in the cell and readable only
  by the service role. `pressureFor` answers from a row newer than the age it is given, else fetches once (5 s
  deadline) and stores the result stamped with the UTC hour, so writers in the same hour keep one row; an hourly `pg_cron` job prunes rows over 2 days old ([`database.md`](database.md#pressure-forecast-cache)).
- **Failure.** A slow, refused, rate-limited or malformed answer, one that ends before 24 hours past the hour in
  progress, or a cache that cannot be read, gives no forecast (and nothing is cached), and the pressure signal is
  skipped for that run; an hour the provider leaves empty is dropped. No
  stale forecast is used past the age asked for, nor a cached one that no longer reaches 24 hours ahead.
- **Attribution.** The pressure row's detail ends with "Weather data by Open-Meteo.com", linked to
  `https://open-meteo.com/`, as the provider's terms ask.
- **The plan.** Open-Meteo's free API is non-commercial, so it serves development and closed testing only.
  Before the public store release the owner buys the commercial API Standard plan (`OPEN_METEO_URL` set to the
  customer endpoint and `OPEN_METEO_API_KEY` to its key, which `pressureUrl` then sends) or switches provider
  ([`owner-runbook.md`](owner-runbook.md)).

## Push notifications

- **Registration.** A `push_tokens` row means "this phone gets signal pushes"; there are no per-kind switches, and the
  daily cap (0 to 2) with the system permission is the opt-out. The phone registers on launch, when something followed
  has the signals, and after "Allow
  notifications" whenever the permission is granted, through `register_push_token` with its device secret (256 random
  bits made once per install; the server keeps only its SHA-256), never by a table write ([`app.md`](app.md#push-srcpush)).
- **The device secret.** It proves the phone where there is no session: at sign-out `push-unregister` deletes the named
  account's row holding that token under that secret, and a token another account holds can move only through
  `push-claim`, by a code pushed to that token ([`api.md`](api.md#push-claim)).
- **Neutral copy.** A signal push's title is "You have a note from Nimbo" in the profile's language, with no body. The
  kind's title and a short body appear only with the lock-screen opt-in (`lock_screen_detail`), and even then never a
  medication's name. Its `data` is only `{ url: '/today' }`; a tap opens Today.
- **The Android channel** `signals` is created before the token request, with the system's lock-screen visibility, so
  the copy carries the privacy ([`native-config.md`](native-config.md#permissions)).
- **Not live yet.** Tokens need the owner's EAS project and Firebase (FCM) setup, and iOS remote push waits for the
  Apple account; until then registration reads `unavailable`, which Profile states ([`owner-runbook.md`](owner-runbook.md)).

## Reminders and lock-screen privacy

Preventive medications with a schedule (daily, monthly or quarterly) get local reminders, scheduled on
the phone with no server and no push. Each one reads "Nimbo" and a neutral line; the medication's name
appears only when the user turns on the lock-screen detail in Profile, and the notification's `data`
is empty. The Android channel has private lock-screen visibility. The permission is asked when a
schedule is saved, never at launch. Reminders are cancelled, and any already delivered are taken out of
the tray, on sign-out and at any launch that does not land on Today, so another account never gets them; they are
cancelled too when nothing followed has the cabinet any more ([`native-config.md`](native-config.md#permissions)).

## Premium

`entitlements` holds one row per user, created when first needed: an owner grant and a store purchase,
independent of each other. `has_premium` answers for the caller only. The owner grants or revokes
premium with `pnpm premium` (the service role, from `scripts/` only) or in the dashboard
([`owner-runbook.md`](owner-runbook.md#granting-premium)). The app keeps the last answer per user, so an
offline launch shows it, and `PremiumGate` shows a quiet invitation without a price to everyone else.
No feature is gated yet; the server check is the authority.

## Trusted contacts

A person can let someone they choose see their record: a daughter, a partner, a friend. The contact has an account of
their own and looks; when the person follows the care record and lets them, they also write in it, difficult moments,
a sheet for each day and the medication list with what was given ([The care log](#the-care-log)), and nothing else they do changes the record. Both sides manage it in Profile →
"Trusted contacts" ([`app.md`](app.md#trusted-contacts-srccontacts-srcappcontactstsx-srcappsharedtsx)), and the tables
and functions are in [`database.md`](database.md#trusted-contacts).

- **The grant is the person's own consent.** Sharing starts only when the owner invites, after a screen that lists
  what the contact will and will not see, and ends when either side says so: the owner removes the access or the
  contact stops seeing the record, and the next read answers nothing. It is the owner's choice about their own data,
  not a legal document, and the invitation says so: it gives the contact no authority over the owner's decisions.
  Each side's agreement is a consent event of its own kind ([The consent model](#the-consent-model)), and the owner
  sees when each contact last looked.
- **What a contact can do.** Each grant has a role, `viewer` (the default) or `writer`. The owner chooses it in the
  invitation or later on the contact's row (`RoleSetting`), and both show only while the owner follows the care
  record, since writing means nothing without it. Saving a role is a consent: `set_contact_role` records the owner's
  `share` consent to this build's text for that contact, so the box to tick says "another person will write about my
  health" for a writer. A writer also needs the contact's own consent to what writing means, for each part: a contact
  whose `share_member` text covers the part has it, and one on an earlier text is asked once, before their first
  moment, or before their first daily sheet or note of the medications, whichever comes first (`accept_writing`). Lowering a writer to a viewer holds from their next call.
- **Which text covers which part.** A grant keeps what its own text covered. `private.part_since` names the `share`
  version that brought each part of the summary (the daily sheet came with `2026-12-27`, the moments with
  `2026-12-12`, every other part with `2026-12-11`), and a part is sent when the owner's version on that grant is
  that one or later; versions are dates and compare as text. So a grant made under the first text shows no moments
  and cannot be made a writer, and one made under the second keeps its moments and its writing of moments and shows
  no daily sheet and no medication list, until the owner confirms the newer text for that contact (the row then offers "Review what they can
  see"); a later text takes nothing away from a grant made under this one. A grant never goes back to an earlier
  text. The phone holds the same table as `SHARE_PARTS` in `src/account/consent.ts`, held equal to the function by
  `scripts/__tests__/schema-parity.test.ts`, so the contacts list knows which parts each grant covers
  (`Contact.covers`). The `2026-12-27` texts name the whole delivery the daily sheet opens: the sheet, the care
  record's medication list with the dose written there, and whether each medicine was given. The list and what was
  given are therefore the same part, `daily`, with no text of their own. The delivery arrives in one release, `v1.1.0`,
  and nothing of it is deployed before that, so no build shows a text without what it describes
  ([`owner-runbook.md`](owner-runbook.md#decisions-on-record)). This is not the
  newest-text-only rule the terms and the AI consent follow ([Privacy and data rights](#privacy-and-data-rights)).
- **One function to read, one to write each part.** A contact reads through `shared_record` and writes through
  `log_moment` (a difficult moment), `save_care_day` (a day's sheet), `save_care_medication` (an entry of the
  medication list) and `log_care_dose` (whether a medicine was given), and nothing else: no table's policy changed,
  so a contact's token still selects none of the owner's rows, in `care_contacts`, `care_moments`, `care_days`,
  `care_medications` and `care_doses` included, and writes none. Widening the read-own policies to "the owner or an
  active contact" would have opened every column of every row to every path that reads those tables: the notes, the
  dose text, the triggers, the companion's tools, the insights' read and the export; an insert policy for contacts
  would have let the outbox carry another person's health data on the contact's phone. A function decides instead
  what leaves and what comes in, field by field and window by window, and it is the one place to audit. Of what the
  owner follows it names only what has a part to share (`private.shared_ids`): that someone cares for another person
  is theirs alone. `shared_record`
  checks the grant and stamps the look in one statement on every call, so a read racing a revocation answers nothing,
  and `log_moment`, `save_care_day`, `save_care_medication` and `log_care_dose` read the grant under a lock a revocation or a lowered role waits on. No contact function takes or
  returns a user id: a grant is named by its own id, and the owner by the name they chose to show.
- **A code handed over, not an email.** The owner gets an 8-character code, shown once, to give in person or by
  phone; it works once and expires in 48 hours. Inviting by email would make Nimbo keep the contact's address before
  they agreed to anything, would reach whoever reads that inbox, and would need a mail path the app does not have
  (its only email is Auth's codes). With a code, the owner decides who receives it and the server keeps only its hash. The
  alphabet has no look-alike characters, since the code is read aloud. Guessing is bounded per account: five wrong
  codes in a UTC day, then every try that day is refused, and tries sent together are counted one at a time. Both
  sides are people who accepted the terms and finished setup: an account that only signed up can neither invite, try
  a code nor write.
- **Online only.** The contacts screen and a shared record are read from the server each time they open, the record
  again when the app comes back from the background or the network returns, and kept in memory only: no local
  table, no outbox entry, no kv key, no file and no cache. A revocation has to hold from the next read,
  and a copy on the contact's phone could not be taken back: it would be another person's health data on a phone
  they do not control. So a read that fails takes the earlier answer off the screen as well, since the access may
  have ended in between; offline the screen says the record needs a connection, and an answer this build cannot
  read says so in other words, never as a connection problem. A moment, a day's sheet, a list entry and an answer
  about a medicine are written online too, and nothing of any is queued or kept: the form holds it in component state,
  a failed save leaves it on screen, and leaving the screen drops it.
- **What is shared.** A bounded summary: attacks of the last 90 days (the day, how long, the intensity), the
  medications in use by name with how many days this month a dose was taken, the check-ins of the last 14 days (sleep
  and stress), this week's habit days (minutes, whether intense, time with people, reading or learning), and the
  difficult moments of the last 90 days in the care log, with the note each one's author wrote, the daily sheets
  of the same 90 days (sleep, eating, drinking, signs of pain, a fall and a blow to the head), the care record's
  medication list (every entry, the retired ones included: its name, the dose text as written, the month it is taken
  since and the day it was retired) and what was noted for each medicine in those 90 days (the day, the part of the
  day and one of three answers). The summary also says
  what the reader can do: its `role`, `writing`, whether a moment can be written now (`no`, `consent` for a writer
  who has not agreed to write yet, or `yes`), and `dailyWriting`, the same for a day's sheet and for the medications. Each part is sent only
  while the owner follows the condition it belongs to, so what they stop following stops being shared, and the
  moments, the daily sheets and the medications only to a grant whose text covers each (above).
  Every date is the owner's calendar day as the server counted it, so the viewer's clock and zone never move one.
  The care summary a contact opens is counted on their phone from these same parts, in memory: nothing more is sent
  for it ([The care log](#the-care-log)).
- **What is never shared.** The owner's notes, the dose text of the medicine cabinet and whether a medication is
  acute or preventive, triggers and the other tags, alcohol and tobacco, the conversation with the companion, the
  agent's notes, the signals, the area, the time zone, any clock time, the email, who wrote a moment, saved a
  sheet or a list entry or noted an answer, and every id but a moment's own and a list entry's own. A moment
  carries its id so its author can remove it; the id names nothing else, and `mine` tells the reader only whether
  they wrote it, so a contact sees "You" or "Someone else with access" and never who the other contacts are. A
  sheet carries its day and its answers, with no id and no author: the label of who saved it last is the owner's to
  see. A list entry carries its id, the second id a contact receives, so a writer can note a dose for it or edit it;
  the id names nothing else, and neither an entry nor an answer says who saved it. The invitation's line says "the
  dose you wrote in your medicine cabinet" because that rule is about migraine's cabinet; the care record's
  medication list shares the dose written there. The
  habits week a contact sees therefore counts neither alcohol nor tobacco, and an attack shows its day and length, not
  when in the day it began.
- **The owner's pack on the contact's phone.** The sections and their numbers come from what the owner follows, not
  what the viewer does: someone who follows only migraine can read a brain-health record against that pack's weekly
  amount, or a care log against its pattern minimums. `SharedProvider` (`src/condition/SharedProvider.tsx`) puts the
  owner's followed packs in view around the shared sections only, from the `following` the summary carries, and the
  sections read their modules with `useModule` like any other screen. A part the server sent for a module this
  build's registry does not find behind what the owner follows is not shown, and with nothing this build knows the
  screen says there is nothing to show. It is a seam file, the one other place on the phone that turns a list of ids
  into a pack ([What is followed, on the phone](#what-is-followed-on-the-phone)).
- **Urgent help for a record.** A shared record never opens the `urgent-care` route: that page lists the warning signs
  of what the person holding the phone follows, since it renders outside `SharedProvider`, with the emergency number of
  that phone's region, so opened from someone else's record it would show the viewer's signs, neither of them the
  owner's. When the owner follows the care record, the record offers its own urgent help instead, `RecordUrgentHelp`:
  the signs for someone who accompanies the person, the emergency call and a line to use the local number where the
  person is ([Red flags and urgent care](#red-flags-and-urgent-care)). A record whose owner does not follow the care record
  offers none (`src/__tests__/shared.test.tsx` "the summary offers no urgent-help row"). The summary carries no signal and no
  warning: it is a record to read and add to, not a watch kept on someone.
- **The companion and the monitor are untouched.** Neither names a contact table or function, the care log's
  `care_moments`, `log_moment`, `remove_moment`, `set_contact_role` and `accept_writing`, the daily sheet's
  `care_days`, `save_care_day` and `remove_care_day` and the medication list's `care_medications`, `care_doses` and
  four functions included
  (`src/__tests__/shared.test.tsx` scans their files), so the companion cannot be asked about another person's
  record: its tools read with the caller's token, and no policy admits a contact.
- **The two names.** What the owner calls the contact stays with the owner; the name the owner is shown by
  (`profiles.shared_name`) is the same for all of their contacts and is set at each invitation. Both are free text,
  so both go through the red-flag check before the invitation is created.
- **Limits and retention.** At most five live grants and unexpired invitations per owner, ten invitations in any 24
  hours, so inviting and cancelling in a loop cannot mint codes without end, and 30 moments and 200 saves a UTC day
  per writer, one count for daily sheets, list entries and answers about a medicine; a list holds 30 entries not
  retired and a record 200 in all. A
  grant that ended and an invitation that expired stay 90 days as history the owner's export shows, like each day a
  contact looked, and are then erased ([Privacy and data rights](#privacy-and-data-rights)). Deleting either account
  removes the grant; what a contact wrote stays in the person's record ([The care log](#the-care-log)).

## The care log

The care record is the third condition: a person who lives with memory loss follows it, and the trusted contacts they
make writers note the hard moments, fill a sheet for each day and note whether each medicine on the record's list was
given, so the person and everyone with access see what repeats and how the days went, and a one-page summary of the
last weeks goes with the person to a visit. Its one module, `carelog`,
holds the catalogs, the window, the pattern minimums, the daily sheet's answers and editing days, the medication
list's answers and limits, the summary's periods, and the record signs ([Conditions and modules](#conditions-and-modules)).
The tables and functions are in [`database.md`](database.md#the-care-log), for the daily sheet in
[its own section](database.md#the-daily-sheet) and for the medication list in
[another](database.md#the-care-records-medications).

- **A moment.** When (the owner's calendar day and a part of the day, never a clock time), what happened (one to three
  kinds), how much it affected the person (a little, quite a lot, a lot), and optionally what came just before, what
  helped, how long it lasted and a note of up to 280 characters, "only what you saw, no names of other people". How
  hard it was for the one who writes is not part of it. Its author's label is the one the owner gave that contact,
  copied when the moment is written.
- **Writing.** On the shared record, a writer opens the form (`CareArea` → `WritingConsent` when `writing` is
  `consent` → `MomentForm`). The day is one of the owner's today and the six days before it, counted from the
  record's `today`, never the phone's date; the server accepts any of the window's 90 days and refuses a day after the
  owner's today. Save waits for a part of the day, a kind and how much; a fourth kind cannot be picked. The form makes
  the moment's id once, so a save sent twice, or again after a lost answer, is one moment and one unit of the daily
  limit. `log_moment` answers `saved`, `refused` (the access changed: a viewer, a revoked or lowered grant, a text
  that does not cover writing, an owner who stopped following the care record) or `limit`, and a malformed moment
  raises `22023`. A failed save leaves the form as typed and says why. A read of the record that fails takes the record
  off the screen and leaves a moment being written, which is the writer's own words: saving it asks the server again.
  Access that ended takes the form too.
- **Reading.** The owner reads their own moments online, by a column grant that leaves out which grant wrote each, on
  the care record page (`/care-log`, owned by `carelog`) and in Today's card, which says how many there are, how many
  since they last looked, and, when no contact can write yet, "Choose who can write" with a way to Trusted contacts.
  The last online read is kept per account for an offline view (kv `carelog.<userId>`, and `carelog.seen.<userId>`
  for "since you last looked"), with deletes off; the sign-out cleanup removes both, as it does the agent's notes. A
  contact reads the same moments inside `shared_record` only, with their own marked "You".
- **Removing.** The owner removes any moment; its author removes their own while their grant is active
  (`remove_moment`). There is no editing: a moment is removed and written again.
- **The daily sheet.** One sheet per day of the owner's calendar, with five questions: how the person slept last
  night (well, woke up several times, hardly slept), whether they ate and whether they drank (well, a little, almost
  nothing, one list for both), signs of pain (yes or no), a fall (yes or no) and, only with a fall, a blow to the
  head (yes or no). Every answer is optional and none is free text. The answers and the editing days are the pack's
  `carelog.sheet`.
- **Filling a sheet.** On the shared record, a writer whose grant covers the daily part opens the form (`CareArea` →
  `WritingConsent` when `dailyWriting` is `consent` → `DaySheetForm`). The day is one of the owner's today and the
  six days before it (`sheet.editDays`, 7), counted from the record's `today`; the server answers `closed` for an
  earlier one. The form opens with the answers the chosen day already has and sends only what the writer changed:
  `save_care_day` sets an answer that is sent, clears one sent as null and leaves one that is not sent, under a lock
  per owner and day, so a form opened before someone else saved cannot erase their answers. A sheet is shared work:
  there is one a day, any writer corrects it, and it keeps the label of whoever saved it last. A sheet left with no
  answer is removed, and a writer can remove a sheet inside the same seven days. Answering that the person hit their
  head opens the record's urgent help ([Red flags and urgent care](#red-flags-and-urgent-care)), and the sheet still
  saves. `refused` (the access changed, as for a moment), `limit` (200 saves a UTC day per writer), `closed` and
  offline each say why nothing was saved. The sheet form shows the record, so a read that fails closes it with the
  record: only a moment being written, the writer's own words, stays through a failed read.
- **Reading the sheets.** The owner reads their own sheets online, by a column grant that leaves out which grant
  saved each, on the care record page above the moments, each with the label they gave the contact who saved it last
  and a delete while the list is live. Today's card adds one line: whether today's sheet is written, or, when someone
  writes moments and no grant covers the daily part yet, that nobody can fill the sheet, with the way to Trusted
  contacts. The last online read is kept per account for an offline view (kv `careday.<userId>`), with deletes off,
  and the sign-out cleanup removes it with the care log's copy. Every contact whose grant covers the daily part,
  a viewer included, reads the same sheets inside `shared_record`: the answers of each day, never who saved them and
  with no delete. A contact on an earlier text sees one line saying the person can also share the daily sheet and the
  medications.
- **Removing a sheet.** The owner removes a sheet of any age (`remove_care_day` without a grant). It is an online
  call, like their `remove_moment`: the care record has no local mirror and no outbox.
- **The medication list.** The care record keeps a list of its own, apart from migraine's cabinet: one entry per
  medicine, with its name, optionally the dose as the prescription says and the month it is taken since. It is a
  record of what people wrote. Nimbo reads no schedule from it, reminds nobody and says nothing about what to give;
  the form's one hint is to retire an entry and add a new one when a dose changes. The person and every writer keep
  the same list through `save_care_medication`, the person with no grant and a writer with theirs, and the entry
  keeps the label of the contact who saved it last, or none when the person did; the person's own list shows it, and
  a contact's never does. An entry is saved under an id the
  phone makes once, so a save sent twice is one entry. Retiring takes it off the list and keeps it, stamped with the
  owner's day, and it can be put back. The form's save carries the name, the dose text and the month and says nothing
  about whether the entry is retired, so a form opened before someone retired it does not put it back. A list holds 30 entries not retired (`medications.listMax`): the next answers
  `full`, and a retired entry does not count. A record keeps 200 entries in all, the retired ones included
  (`medications.keptMax`), and a new one past that answers `full` too. Only the person deletes an entry, with everything noted for it
  (`remove_care_medication`); a writer retires.
- **Keeping the list.** The person's list is a route of its own, `/care-medications`, owned by `carelog` and opened
  from the care record page ("List"). They add, edit, retire, put back and delete there, each an online call with no
  outbox, like their removals; the name and the dose text pass their own red-flag check first. A writer opens the same
  list from the day's medications on the shared record ("Edit the list"), with the same form, their own red-flag check
  on what they type and no Delete. `MedicationList` is one component for the person's list, a writer's and a viewer's
  read-only one: it reads and saves through its props and imports no repository.
- **Noting what was given.** On the shared record, a writer whose grant covers the daily part opens "Note the
  medications" (`CareArea` → `WritingConsent` when `dailyWriting` is `consent` → `DayMedications`), picks one of the
  owner's today and the six days before it and a part of the day, and taps one of three answers for each entry not
  retired: given, not given, or did not want it (`medications.doseStatus`). The tap is the save (`log_care_dose`):
  there is one answer per medicine, day and part of the day, a later tap replaces it and its label, whoever tapped,
  and a tap on the answer already chosen asks first and then removes it (`remove_care_dose`). The server answers
  `closed` for a day past the editing days and for an entry retired or deleted while the day was open; the form says
  so and reads the record again, which takes that row away. `refused`, `limit` (the 200 saves a UTC day a writer
  shares with the daily sheet) and offline each say why nothing was saved. Only a writer notes an answer: the person
  has no call for it. The day's form and an entry being edited show the record, so a read that fails closes them with
  it; a new entry being typed is the writer's own words and stays through a failed read, like a moment.
- **Reading the medications.** The owner reads their own list and its answers online, by column grants that leave out
  which grant saved each (`useCareMedications`). The care record page shows a Medications block between the daily
  sheets and the moments: the way to the list, and the window's answers, newest first, each with the label of the
  contact who noted it last and a delete while the list is live, thirty shown at first and thirty more at each "Show
  more". The owner removes an answer of any age (`remove_care_dose` without a grant). The last online read is kept per
  account for an offline view (kv `caremeds.<userId>` and `caredoses.<userId>`), with every control off, and the
  sign-out cleanup removes both with the care log's copy. Every contact whose grant covers the daily part, a viewer
  included, reads the list and each answer inside `shared_record`, with no author and no control.
- **What stays.** What a contact wrote is the person's record. When the grant that wrote a moment or saved a sheet, a
  list entry or an answer last ends, is erased by the 90-day prune, or the contact deletes their account, the entry
  stays with its label and without the link to the grant (`author_contact_id` set null). The owner's deletion takes
  every moment, every sheet and the list with its answers.
- **What repeats.** `momentPatterns(moments, settings)` in `supabase/functions/_shared/carePatterns.ts`, re-exported by
  `src/care/index.ts`, counts over the moments already on screen, on the person's page and on the shared record
  alike; nothing new is stored or sent. With fewer than `minMoments` (5) there is no block, only a line that patterns
  show after five. Then, in four groups (part of the day, kind, what came just before, what was noted as helping), a key
  gets a line when its count is at least `minCount` (3), at most `maxPerGroup` (2) lines a group, the highest counts
  first and a tie in the catalog's order. Every line reads "N of M", M being the moments in the window; parts of the
  day are never added together, and "nothing I noticed" and "nothing" never get a line. The block ends with "Something
  to talk through with your doctor. It does not say why it happens." Its copy never says causes, risk, likely,
  predict, worse or progress and shows no percentage, and `src/__tests__/care-log.test.tsx` scans the three catalogs
  for it. The care copy (`care.*`, `today.carelog.*`, `contacts.role.*`) also never says due, overdue, late, should,
  must, better, improved, adherence or compliance, in a second scan of the same test: the record says what was
  written, never what ought to have been. No moment and no catalog names a medicine, a stage or a score.
- **The summary.** One page for a visit: counts of what was written over the 30 or the 90 calendar days that end on
  the owner's today (the pack's `summary.periods`, the first being the default; `careRecord.test.ts` holds the longest
  inside `windowDays`, so no period counts days nobody read). `careSummary(input, settings, { today, days })` in
  `supabase/functions/_shared/careSummary.ts` is a pure function beside `carePatterns.ts`, re-exported by
  `src/care/index.ts`, and it answers three parts. The difficult moments: how many, a count for each kind and for each
  part of the day that has one, the highest first and a tie in the catalog's order, at most `summary.topPerGroup` (3)
  lines of what came just before and of what was noted as helping, never a quiet key, and how many affected the
  person a lot. The daily sheet: how many days were written, every answer of sleep, eating and drinking with its
  count, zeros included, yes and no for signs of pain and for falls, and the falls with a blow to the head. The
  medications: one row for each list entry that was on the list during the period, those not retired first and then
  the retired, each by name, with the entry's own words and a count for each of the three answers (given, not given, did
  not want it); an entry retired before the period began has no row. It is a report of what was written, so none of the
  pattern minimums apply: two moments still give counts. It holds no percentage, average, author, note, id or
  comparison with another period.
- **Reading the summary.** `summaryText` (`src/care/summaryText.ts`) turns the counts into the lines both sides show,
  and `SummaryPage` draws them: the period, one line saying that the people who accompany wrote it and that it is not
  a diagnosis, the three parts, one line for a part with nothing in the period, and the day it was made. The page
  draws an answer already computed and imports no repository, file, sharing or print code. The person opens it from
  the care record page ("Summary for the visit"), on a route of its own, `/care-summary`, owned by `carelog`. It
  reads through `useCareLog` and `useCareMedications`, so online, and offline it shows the copy on this phone under
  the care log's notice. Choosing 90 days counts again from what was already read. A contact opens the same page
  inside the shared record (`CareArea`), a viewer included, when their grant covers the daily part, so the moments,
  the sheets, the list and its answers are all there. It is counted from the record in memory with the record's
  `today`, titled with the name the owner shares, and closed with one button. Nothing of it is stored, and a failed or
  refused read takes it off the screen with the record.
- **The summary as a file.** Only the person's route makes one. `summaryHtml` (`src/care/summaryHtml.ts`) writes the
  same lines as one HTML string: every word goes through an escape, since a medicine's name and dose text are what a
  contact typed, and loses the marks that turn the reading order around, so a name cannot print the dose beside it
  backwards, the elements are a fixed set with no script, no link and nothing loaded from the network, the page is
  plain black on white with sizes in points and no percentage anywhere in the string, and the medication rows sit in
  a CSS grid whose name column wraps, so a long name leaves the three counts on the page. `shareSummary`
  (`src/care/summaryFile.ts`) prints it to a PDF with `expo-print`, moves the printer's file to
  `nimbo-summary-<the period's last day>.pdf` in the cache directory and opens the share sheet with `expo-sharing` as
  `application/pdf`. The paper is Letter in the fifteen regions where offices print on Letter (`paperFor`, from the
  phone's region) and A4 elsewhere; twelve entries of ordinary length fit one sheet of either, in the three languages,
  so a wrong guess still prints whole, and a longer list, or entries whose name and dose text are very long, run onto
  a second page with nothing cut. Share is not offered when the
  period holds nothing, and it is off, with a line saying why, while the page shows the offline copy: a file is made
  only from this visit's successful reads, because one made from the copy would show the days since as not written.
  It is off as well while a read is on its way: when the app comes back to the foreground days later the clock has
  moved, and until the new read lands the page still shows the earlier read under a later date.
  The file carries no name of the person and is in the language of the app. Nimbo's servers never receive it: it goes
  where the person sends it. A contact has no way to share, save or print the summary.
- **Where the file lives.** Only in the cache directory, like the export file
  ([Privacy and data rights](#privacy-and-data-rights)). When it goes depends on what the share sheet's answer means.
  On an iPhone the sheet answers when it closes, so the file is removed then. On Android the sheet answers as soon as
  an app is chosen, and that app may read the file after, so there the file stays until the summary is opened again,
  the next file is made, sign-out or account deletion. On both it is removed at sign-out and at deletion, at once
  after a print or a share that failed, and when the account left while it was being made. The cleanup
  (`removeSummaries`, which `removeExports` calls, in `src/account/deviceFiles.ts`) also removes the PDFs the printer
  left in its own folder of the cache directory: the Android module names its file before the page is rendered and
  leaves it when rendering fails.
- **What reads none of it.** The companion and the monitor, and no push is sent when a contact writes. No alert or
  signal is computed from a sheet, from the medication list or from what was noted for it, and the only counts are
  the summary's, made on the phone that shows them: an answer of "not given" raises nothing.

## Caring for someone

Caring for someone (`caregiving`) is the fourth condition, for the one who accompanies a person: a daughter, a partner,
a friend. Its one module, `strain`, holds the weekly check's questions and answers, the directory link and the crisis
lines ([Conditions and modules](#conditions-and-modules)); its one red flag is the caregiver's own, `carer_crisis`
([Red flags and urgent care](#red-flags-and-urgent-care)). It does not depend on holding a grant, and a grant does not
depend on it: a contact who follows migraine can write moments, and someone can follow caring for someone before they
have a code. The table and the RPC are in [`database.md`](database.md#caring-for-someone).

- **Someone who only accompanies.** On the choice screen they pick "Caring for someone" alone: no AI question and no
  setup step, so Today opens at once with two tabs, Today and Profile. The companion answers `403 ai_off` and the
  monitor counts them as a target with nothing computed, stored or pushed, as for brain health alone. Following other
  conditions too, the three cards below show under caring for someone's selection on Today, and only there.
- **The weekly check.** Four plain questions about the caregiver's own week, not the person's: did they sleep badly, go
  without time for themselves, feel overwhelmed, put off looking after their own health; each answered no, sometimes or
  often. A week is one row under its Monday (`mondayOf` from `src/habits/week.ts`), saved on the phone and queued in one
  transaction like a habit day, so it works offline; answering again replaces it, and an answer changed keeps the rest.
  After saving the screen says one plain line ("Looking after someone is a lot to carry, and you do not have to do it
  alone.") and leads to people who can help. It is not a licensed scale: no score, band, total or trend is stored or
  computed, nothing reads the answers back as a judgement, and the copy never says score, points, level, burden, risk,
  likely or predict and shows no percentage (`src/__tests__/caregiving.test.tsx` scans the three catalogs).
- **Theirs alone.** The answers are their author's health data, in their own account: read by them alone, never by the
  person they care for, a trusted contact of theirs, `shared_record`, the companion or the monitor, and exported only
  in their own file. A record they share keeps showing what they follow, never the check.
- **The record they help with.** Today's accompany card reads `shared_with_me()` online on every visit and keeps the
  answer in memory: each record opens the shared screen by its grant's id, and with none (or offline) it says so and
  leads to "I have a code" in Trusted contacts. Nothing of another person is stored, as on the shared screen
  ([Trusted contacts](#trusted-contacts)).
- **People who can help.** One link to the international directory of national associations, shown under the
  directory's own name (`support.source.directory`, the one catalog key besides the evidence page's sources that may
  name the illness), which opens an outside site in the browser. No association is listed by name, since their own
  numbers were not checked. A crisis line shows only for the phone's region in `crisisLines`, each read on the service's
  own page with national coverage (US 988, BR 188, MX 800 911 2000), and is dialled with the phone's dialer.
- **"I need help now."** On Today, under the support card (`today-help-now`), on the check before and after answering,
  and on the support page: it opens the urgent-care screen to read (`showUrgentInfo`), with the caregiver's own signs
  and the emergency call of the phone's region. The check asks nothing about self-harm, so this stays one tap from
  Today. It sits with the caregiver's cards, not above Today's selector: the shell does not change.

## Privacy and data rights

The privacy policy ([`privacy-policy.md`](privacy-policy.md), [`.es.md`](privacy-policy.es.md),
[`.pt.md`](privacy-policy.pt.md)) is the user-facing text of this section; the owner fills its placeholders and
publishes it ([`owner-session.md`](owner-session.md#2-the-privacy-policy)).

- **Two consents, versioned.** `terms` covers 18 or older, not a medical device, storing health data and the policy;
  `ai` covers sharing with Anthropic and TypeSafe and the transfer to the United States. The versions are dates: the
  terms are at `2026-12-27`, the policy's "Version" line, and the AI text at `2026-12-01`, published as
  `consent_texts` rows and named by `TERMS_VERSION` and
  `AI_CONSENT_VERSION` in `src/account/consent.ts`. Each answer carries the version and the app's language, and
  `consent_events` keeps every one ([The consent model](#the-consent-model)).
- **Sharing consents, per grant.** `share` (the owner's, at each invitation and each time they set what a contact can
  do) and `share_member` (the contact's, at each acceptance and when they agree to write), each in three versions:
  `2026-12-11`, for reading the record, `2026-12-12`, which adds the care log and, when chosen, writing in it, and
  `2026-12-27`, which adds the daily sheet, the care record's medication list with its dose text and whether each
  medicine was given. This build sends `2026-12-27` (`SHARE_VERSION`, `SHARE_MEMBER_VERSION`). A grant keeps what its own text covered, and a
  newer text adds to it only once that side agrees for that grant ([Trusted contacts](#trusted-contacts)). Removing the
  access, cancelling an invitation and leaving are recorded as withdrawals.
- **Re-consent.** A newer terms text is a gate again, with the emergency call row on the boundary screen; a newer AI text
  turns the AI off on the phone until the user answers at `/ai-consent` ([Sign-in and the gate](#sign-in-and-the-gate)).
- **Export.** Profile → "Your data" → Export calls `export-data`, five times a day per account (an `export` unit through
  `consume_quota` on the phone's day, spent before any read), which reads every user table with the caller's token
  (RLS applies) except `usage_counters`, read with the service role for the verified uid only, and answers one JSON
  document: the account, the profile (what is followed and the family answers in it), the records (habit days
  included), the notes, the signals, the consent history, premium, usage counts,
  the registered phones without their tokens, the trusted contacts by the label the person gave them (never a
  contact's id or a code) with the days each looked, their weekly checks as someone who accompanies another person, the difficult moments in their care record by the label of who
  wrote each, its daily sheets, its medication list and what was noted for each medicine by the label of who saved each last (never which grant), and the records shared with the person by the name each owner chose, with nothing of
  those records, what the person wrote in them included ([`api.md`](api.md#export-data)). The phone writes it to a file in the
  cache directory and opens the share sheet; the file is replaced by the next export and removed at sign-out and
  deletion. The chat is not in it: it lives only on the phone.
- **The care summary's file.** The one other file with health data the phone makes: a PDF of the care summary,
  printed on the phone when the person chooses to share it, never sent to Nimbo. It lives in the same cache
  directory and goes at sign-out and deletion with the export file, and earlier: on an iPhone when the share sheet
  closes, and on Android, where the receiving app may still be reading it, when the summary is opened again or the
  next file is made ([The care log](#the-care-log)).
- **Another person's record.** A contact sees it online, through `shared_record`, writes in it only through
  `log_moment`, `save_care_day`, `save_care_medication` and `log_care_dose` when the owner made them a writer, and the
  phone stores none of it, a moment, a sheet or a list entry being written included, and the care summary of that
  record is on their screen only, with no file;
  the owner sees who has access, what each can do and when each last looked, and either side ends it at once
  ([Trusted contacts](#trusted-contacts)). What a contact wrote is the owner's record and stays in it after the access
  ends ([The care log](#the-care-log)).
- **The family answers.** Optional, shown back in Profile and exported, and read by nothing that computes, warns or
  talks to a provider ([Habits and the evidence page](#habits-and-the-evidence-page)).
- **Deletion, on the server.** `delete-account` checks the session with Auth, then deletes the `auth.users` row; every
  `public` table with a `user_id` cascades from it, a list pgTAP pins and the export's test mirrors
  ([`database.md`](database.md#account-deletion-and-export), [`api.md`](api.md#delete-account)).
- **Deletion, on the phone.** `runDeletion` writes a marker first, pauses the outbox, calls the function and, once the
  server answers `deleted`, purges the mirror, the chat, the outbox, the kv keys, the reminders, the export file and
  a care summary's PDF. A
  lost answer leaves the marker, and the next launch confirms with Auth before purging
  ([`app.md`](app.md#account-deletion-on-the-phone)).
- **The kv guard.** Every kv key an account owns carries its user id as a dot segment, so after a deletion `kvSet`
  refuses any key of that id for the rest of the process (a late profile read, signals cache or quota write cannot bring
  data back), and the launch sweep removes the keys of every account that is not signed in and has nothing queued.

Retention, as the policy states it and `prune_expired_caches()` (hourly at minute 17) enforces it:

| Data | Kept |
|---|---|
| Records, notes, settings, premium, consent history | Until the user deletes them or the account |
| Push token | Until sign-out on that phone, a new token, Expo reporting it dead, or deletion |
| Signals | 30 days (each user's newest pushed quiet stretch longer) |
| Usage counters (wrong invitation codes among them) | 30 days |
| A trusted contact's access | While it lasts; once removed, left or cancelled, or an invitation expired, its line 90 days |
| The days a trusted contact looked | 90 days |
| A difficult moment a contact wrote | Until the owner (or its author, while their access lasts) deletes it, or the owner's account goes; kept, without the link to the contact, when that access ends or the contact deletes their account |
| A daily sheet a contact filled | Until the owner deletes it (or a contact who can write, for the owner's today and the six days before), or the owner's account goes; kept, without the link to the contact who saved it last, when that access ends or the contact deletes their account |
| The care record's medication list | Each entry, retired or not, until the owner deletes it, with everything noted for it, or the owner's account goes; kept, without the link to the contact who saved it last, when that access ends or the contact deletes their account |
| What was noted for a medicine | Until the owner deletes it (or a contact who can write, for the owner's today and the six days before), its entry is deleted, or the owner's account goes; kept, without the link to the contact who noted it last, when that access ends or the contact deletes their account |
| Pressure forecasts (per cell, not linked to a user) | 2 days |
| Push receipts | 2 days |
| Push claims and claim starts | Up to 2 hours |
| The phone's copies | Until sign-out (queued changes until they are sent), deletion or uninstall |
| The care summary's PDF, on the phone only | On an iPhone until the share sheet closes; on Android until the summary is opened again, the next file is made, sign-out or deletion |
| Auth's sign-in logs | The provider's period, read from the hosted project |

## Security

- **Row-level security on every table**, with `select` limited to the caller's rows. On `profiles`,
  column grants narrow the update to fifteen settings columns and there is no insert or delete
  policy, so the signup trigger is the only creator of rows.
- **Health writes only through RPCs.** The tracking tables grant the client `select` and nothing else;
  every write is a `security definer` RPC that checks the caller, the catalogs and the time range, called
  through the outbox. Consent, the onboarding stamp and the trusted contacts' grants are RPC-only too, and only the
  service role writes `entitlements`.
- **Another person's record only through its functions.** A trusted contact has no policy on any table: their token
  selects and writes none of the owner's rows, `shared_record` answers a bounded summary only while the grant is
  active, null for a revoked grant, a stranger and an id that is no grant, and `log_moment` writes a moment only for
  the contact of an active writer grant whose texts cover writing, at most 30 a day, and answers `refused` to anyone
  else. `save_care_day` fills a day's sheet under the same rule against the text that brought the daily sheet, at
  most 200 saves a day, for the owner's today and the six days before. `save_care_medication` and `log_care_dose` keep
  the medication list and note what was given under that rule and inside the same 200: an entry's id that belongs to
  another record is refused and never touched, a list holds 30 entries not retired and a record 200 in all, and an answer is taken only for
  an entry of that record still on the list and a day inside the same seven. No contact function takes or returns a user id;
  the code is stored as a hash, works once, expires in 48 hours and is guessed at most five times a day per account,
  by an account that finished onboarding; the summary carries no instant, time zone or id but a moment's own and a
  list entry's own; the
  shared screen reads only a UUID from its route and stores nothing, a moment, a sheet or a list entry being written included ([Trusted contacts](#trusted-contacts),
  [`red-team.md`](red-team.md#trusted-contacts)).
- **Coarse location only.** The phone rounds a fix to one decimal before saving it, the columns hold
  nothing finer, and the app never reads the area back (`PROFILE_COLUMNS` leaves it out). The forecast
  request carries that cell and nothing else ([Weather](#weather)).
- **No secrets in the bundle.** `EXPO_PUBLIC_*` holds only the Supabase URL, the anon key, the
  Google OAuth client ids and the Turnstile site key, which is public by design. The service-role key is read by
  `integration/helpers.ts` and scripts only, never under `src/`, and the Turnstile secret key exists only in the
  hosted project's Auth settings.
- **A bot check on sign-up and the other guarded auth calls.** Sign-up is open, and every limit on what an account can
  spend is per account, so scripted sign-ups are the way around them. Beside Auth's own rate limits, the app gets a
  Cloudflare Turnstile token before sign-up, password sign-in, a code resent or emailed and a reset asked for, and a
  failed check sends nothing ([The bot check](#the-bot-check)). The control is in the code and not in force yet: Auth
  refuses a call without a token only once the owner turns the protection on in the hosted project, after the build
  that carries the site key is out ([`owner-session.md`](owner-session.md#4-eas-and-the-preview-apk)). Until then a
  script can still call the sign-up endpoint directly.
- **AI behind the server.** The Anthropic and TypeSafe keys are function secrets; the phone holds none.
  `companion` reads only the caller's rows with the caller's token, sends providers no name, email, id or
  location, and screens every message and reply ([`red-team.md`](red-team.md)).
- **Sign-in tokens.** Apple and Google sign-in exchange native ID tokens with Supabase Auth. Apple's
  carries a nonce; Google's does not, because the Google Sign-In library cannot send one Supabase
  Auth would match, so a Google ID token has no replay protection beyond its short lifetime
  (`src/auth/socialAuth.ts`).
- **No health text in logs, route params or notification payloads.** Routes carry ids only (Today's debrief row
  opens the Companion tab with `debrief=<episode id>`); the urgent-care request stays in memory; a reminder's `data`
  is empty and a signal push's is `{ url: '/today' }`, and both are neutral unless the user turns on the
  lock-screen detail.
- **The gateway checks every user's token.** `companion`, `push-claim`, `export-data` and `delete-account` run with
  `verify_jwt = true`, so the gateway verifies the JWT's signature and expiry before the function reads its `sub`
  (`callerOf`, which does not verify it again); a test fails if a function that calls `callerOf` loses the flag.
  `export-data` and `delete-account` also ask Auth about the token first, so a signed-out session can neither export
  nor delete (`401`). `push-unregister` (the device secret) and `monitor` (the Vault secret) run without a JWT.
- **The session on the phone.** The Supabase session lives in expo-sqlite's `localStorage` inside the app sandbox, not
  the Keychain or Keystore: accepted, with an encrypted adapter as the upgrade path ([`audits/security.md`](audits/security.md) SEC-05).
  Deleting the account needs a live session, the confirm step and a sign-in in the last 10 minutes: `delete-account`
  reads the token's newest `amr[].timestamp` and otherwise answers `reauth_required`. An email account then confirms in
  the delete screen with its password or an emailed code, signed in on a second client that never touches the stored
  session, and the deletion is retried with that fresh token, so nothing is signed out and the conversation stays until
  the deletion itself; a Google or Apple account still signs in again (SEC-13, [`api.md`](api.md#delete-account),
  [`app.md`](app.md#account-deletion-on-the-phone)). Changing the password from a session older than 24 hours needs an emailed nonce
  (`secure_password_change`, SEC-16), so a stolen token cannot also take the account over.
- **The monitor and the push functions.** `monitor` is the only code that uses the service role for a whole request,
  runs only from the `pg_cron` job with the Vault's secret (refused while `MONITOR_SECRET` is shorter than 32 characters),
  and makes no model call. Every function that takes a body
  caps it (64 KiB, 2048 bytes and 1024 bytes; `monitor` reads none) ([`red-team.md`](red-team.md#request-bodies-push-and-the-monitor)).
- **Health records on the phone.** `nimbo.db` keeps the user's records for offline use. On sign-out
  or an account switch the previous user's rows are deleted, and a launch deletes any other user's
  rows left by a sign-out made while the app was closed. Only rows still waiting to be sent (dirty, or
  with an unsent or failed operation) stay until that user signs back in, and the cached profile stays
  only while something of theirs is queued. A deletion drops all of them, queued or not, with the chat, the kv keys,
  the reminders, the export file and a care summary's PDF, which live only in the cache directory and also go at every sign-out. Android backup is off
  (`allowBackup: false`); on iOS, iCloud backup still includes `nimbo.db` and the kv store, so excluding them is a blocker
  before the first iOS submission (Apple 5.1.3, [`native-config.md`](native-config.md#ios-backup-apple-513)).
- **Repository.** Rulesets on `main`, `develop` and release tags require the CI checks; private
  vulnerability reporting is on ([`SECURITY.md`](../SECURITY.md)). CI also scans for secrets, audits
  dependencies, lints the workflows and runs CodeQL ([`CONTRIBUTING.md`](../CONTRIBUTING.md)).
- **Audits.** The security audit ([`audits/security.md`](audits/security.md)), the API audit
  ([`audits/api.md`](audits/api.md), the OWASP API Top 10 over PostgREST and the functions) and the database audit
  ([`audits/database.md`](audits/database.md): RLS, policies, grants, functions, indexes, constraints, jobs and retention)
  list every finding with its fix or the reason it is accepted. Their pins run in the gate and CI: `src/__tests__/securityScan.test.ts`,
  `supabase/functions/_shared/__tests__/logScan.test.ts`, `scripts/__tests__/schema-parity.test.ts`, `supabase/tests/api_audit.test.sql`,
  `supabase/tests/database_audit.test.sql`, `pnpm db:lint` and `integration/apiAudit.int.test.ts` ([`testing.md`](testing.md)).
  The other five audits (agent guardrails, accessibility, motion, React Native performance and over-engineering) are
  indexed with these in [`audits/README.md`](audits/README.md).

## Design decisions

- **Three appearances plus Automatic.** Day, Dark and Dim are real themes with tokens of their own
  (`src/ui/theme.ts`); the profile stores `system` (default), `day`, `dark` or `dim`. Automatic follows
  the phone between Day and Dark and is Day when the phone reports nothing. Dim is also what crisis
  mode forces, so it has to be a first-class theme and not a dark variant.
- **A Liquid Glass tab bar with a reduce-transparency fallback.** `src/ui/TabBar.tsx` uses the iOS 26
  glass where the API exists and a blur otherwise. It stays opaque until the OS answers the
  reduce-transparency question, so a user who asked for none never sees a first glass frame, and it
  stays opaque when the setting is on.
- **Consent is written only through server-stamped RPCs** (above), so the timestamps cannot be
  forged by a client.
- **Gates are enforced in the layouts.** A redirect inside a screen runs after the screen mounts;
  `Stack.Protected` keeps a guarded screen's component from mounting at all (it stays registered and renders a
  replace to the landing route instead), so a deep link cannot show one. The account state and the condition's
  modules guard through the same mechanism. The tab shell does the same for Companion and History: a tab the AI
  switch or the condition leaves out has no trigger, and the shell renders nothing for a route without one while the
  headless tabs fall back to Today.
- **The profile cache is written only by the provider.** `AuthProvider` writes the cache from what
  it shows; the repository's reads and writes never do. Two writers would let a slow read, or an older
  write answering late, overwrite a newer value in the cache and the screen, and the next offline
  start would open on stale data. The provider also drops a read that began before a local change and
  reads again.
- **Condition packs shared by the app and the functions.** Each pack's catalogs, medication classes,
  limits and settings live once in `supabase/functions/_shared/condition/`, with no runtime imports so Deno and the
  app can both load it; `src/condition/index.ts` re-exports it. A test checks every catalog item has
  a label in every language catalog.
- **A condition is a strategy, not configuration for one generic engine.** Each condition declares the modules it
  uses and their settings, so a later condition can bring screens of its own instead of the same flat experience. A
  module is on when its settings are present, not through a second list of flags that could disagree with them
  ([Conditions and modules](#conditions-and-modules)).
- **What is followed is a setting; the first choice is a server stamp.** The client writes `following` like its other
  preferences, but the gate waits for `following_chosen_at`, which only a trigger sets, so the choice screen is
  answered by making the choice and not by writing a stamp.
- **Today shows one condition at a time.** Following several, the selector filters cards only and stays on this phone:
  an open attack, the warnings, the tabs and the reminders never depend on it.
- **Habits are facts, not a score.** The week is a total and counts, with no streak, and a week under the amount reads
  as a number ([Habits and the evidence page](#habits-and-the-evidence-page)).
- **An unknown condition fails closed.** `packFor` has no default, so a bad id is a server error or a failed user,
  never another condition's answer. The safety path is shell: no module owns red-flag matching, urgent care or the
  emergency call, and every pack must carry at least one red flag.
- **Red flags are matched on the phone, every time.** Every free text goes through `matchRedFlagsAnyLocale`
  (the pack's whole-phrase keywords in all three languages, whatever the app's, with case, accents and
  punctuation folded) before anything else, offline and with the AI off. Negation is not parsed: a false
  hit costs one "I'm safe, continue", a miss could cost far more. The calibration fixtures
  (`calibration/red-flags.*.json`) must hit with zero misses. The emergency number comes from the
  phone's region, not the language, and a region without a clear official number gets "call your local
  emergency number" rather than a guess.
- **Local first, with an ordered outbox.** A person's own health write never waits for the network (what a contact
  writes in someone else's care record, and what the owner removes from theirs, are the writes that do, on purpose): the mirror row
  and its RPC call commit together, and the outbox sends the calls in order. Ordering keeps an edit from
  reaching the server before the row it edits, and ids made on the phone make every replay harmless
  ([Health data offline](#health-data-offline)).
- **A full pull instead of a change feed.** Reading every row of the user on each sync needs no
  tombstones or clocks and always converges; dirty rows are skipped, so it never undoes a local change.
  It is sized for a few thousand rows per user.
- **Code computes every number.** Overuse days, countdowns, durations and counts come from tested pure
  functions (`overuseStatus`, `countdown.ts`, `formatDuration`), never from a model.
- **Modals that draw their own motion.** Crisis mode and the check-in are transparent modals with no
  native animation: each draws its own scrim and fade or sheet, so Dim and reduced motion get their own
  variants and the screen below stays visible.
- **Premium is a server answer, cached.** `has_premium` decides; the phone keeps the last answer per
  user only so an offline launch does not flash the invitation.
- **Language: the phone decides, the profile follows.** The UI language is a device-wide preference (`system`,
  `en`, `es` or `pt`), and `useLanguageSync` keeps `profiles.language` on the language the phone resolves, on mount
  and on resume, one save at a time, so the server knows it for what it sends later. On a fresh install (no stored
  preference) the first check adopts the profile's language when it differs from the phone's, so a reinstall opens in
  the language the user had; that check always stores a choice (the adopted language, or `system`), so it runs once
  and a later change of the phone's language is never pulled back by the profile's synced copy. The companion
  function never reads `profiles.language`: it answers in the request's `locale`, the language on screen.
  On a shared phone the device language overwrites the next user's `profiles.language`; that is by design,
  since the language is chosen once per device and `companion` uses the request's locale.
- **The model proposes, the user confirms.** No model call writes a health record: tools read with the caller's
  token and return drafts, and only Confirm on the phone writes, through the stores and the outbox. A
  reply the guards replace never reaches the phone; the app renders a fixed template instead.
- **Two classifiers, then code.** Jev screens first because it is fast and returns probabilities the
  thresholds act on; Haiku answers the same questions as booleans when Jev fails; the local checks run on
  every reply and decide alone when both are down. A reply is `ok` only after a model screened it, so an
  unscreened reply is always marked.
- **Recall first for red flags.** The keywords match the union of the three languages and the models add
  to them, never subtract; a false hit costs one "I'm safe, continue".
- **Signals on the phone, pushes from the server.** Today computes its rows over the local mirror with the same rules
  as the monitor and fetches only the pressure row, so rows work offline and follow a check-in at once; a server-only
  read would lag up to an hour. The monitor evaluates everyone hourly and the window gates only the push.
- **Sleep in bands, not minutes.** Check-ins store a band, so signals and pushes name the band ("You slept under 5 h")
  and averages are band midpoints in hours with one decimal in the locale's separator, never minutes.
- **"Weather in your history" means tags.** The pressure signal applies to a user who chose `weather` or tagged it on
  3 attacks in 90 days; there is no per-user statistical test, and only drops count.
- **Two sleep insights.** Trigger frequency counts the user's own tags; sleep before an attack reads check-in nights
  against the other nights. One is what the user suspects, the other what they logged.
- **No `weather` endpoint.** The forecast is a shared module and a cache read only by `monitor`; an endpoint comes only
  when a screen needs live weather.
- **Equal notification hours are an empty window.** No push goes out, and no constraint refuses the save; Profile says so
  under equal hours.
- **The neutral push says "You have a note from Nimbo".** The approved copy, the same line the reminders use.
- **Consent versions are dates, and only the app asks again.** The server refuses a version it never published; the
  app compares the stored version with its own and re-asks, so an old build keeps an older answer until it updates, and
  a version from a newer build is never downgraded.
- **The AI re-consent never locks anyone out.** Terms gate everything, so their re-consent screen carries an emergency
  call; the AI only pauses, so Today and crisis mode keep working offline.
- **Health-data consent is its own box.** LGPD art. 11 asks for specific, highlighted consent for sensitive data, so it
  sits apart from the other two and an account needs all three.
- **A contact reads through one function, not through wider policies.** Letting an active contact through the
  read-own policies would have exposed every column to every reader of those tables; `shared_record` names each
  field it sends, checks the grant on every call and logs the look, and no other policy changes
  ([Trusted contacts](#trusted-contacts)).
- **A contact writes through functions too.** An insert policy for contacts on `care_moments` or `care_days` was the
  conventional way, and it would have let the outbox carry the write, leaving another person's health data queued on
  the contact's phone. `log_moment`, `save_care_day`, `save_care_medication` and `log_care_dose` check the grant, the
  role, both texts and what the owner follows on every call, answer instead of raising when access is the reason so
  the phone can say so, and write online only.
- **Roles are per contact, with a consent each.** The owner chooses per contact whether they only see or also write,
  and each choice is a `share` consent for that contact; a writer also agrees to what writing means. One consent for
  every contact would have let a choice made for one person cover another.
- **A grant keeps what its text covered.** A newer sharing text adds parts and never takes one away, and a grant made
  under an earlier one shows only what that text named until its owner confirms the newer one for that contact. The
  newest-text-only rule of the terms would have cut every earlier grant off at each new text, or, read the other way,
  shared the care log with contacts whose owner never agreed to it. The daily sheet is a part of its own (`daily`)
  for the same reason, not an addition to the moments: a grant on the earlier text keeps exactly what it had.
- **A new terms version for the daily sheet's delivery.** It changes what Nimbo collects and what a contact receives,
  which the policy promises to ask about again. One version and one release cover its three pull requests (the daily
  sheet, the medication list with what was given, the one-page summary): the texts name the sheet, the list and what
  was given from the first, the summary is counted on the phone from those same parts and shares nothing more, and no
  build shows a text without what it describes ([The consent model](#the-consent-model)).
- **One sheet a day, merged answer by answer.** A day has one set of answers that every writer corrects, not a row
  per writer, and the label is the last saver's. A save carries only the answers its writer changed and the server
  merges them under a lock per owner and day; sending the whole sheet would have let a form opened earlier erase what
  someone else saved since.
- **A writer's days are bounded, the owner's are not.** A writer fills, corrects or removes the owner's today and the
  six days before, and an older day answers `closed`, a word the form can show, not an error. Only the owner removes
  an older sheet.
- **A sheet raises no alert.** A fall or a blow to the head is recorded, and the urgent help opens for the one filling
  the sheet, then and there. Nothing is pushed to anyone and nothing is computed from it but the care summary's
  counts, on the phone: the monitor and the companion read none of the care record.
- **The care record's medication list is its own, and only a record.** Migraine's cabinet is the person's own
  medicines with classes, an overuse guard and reminders, written through the outbox. The care record's list is kept
  by several people in one person's record, so it has its own tables and functions, online only, and none of
  that machinery: no class, no schedule, no reminder, no guard. The dose is text copied from the prescription, never a
  number Nimbo reads, and the one count made of what was noted is the care summary's.
- **One list for the person and the writers, one function to change it.** `save_care_medication` takes the grant as
  an optional argument: without it the caller changes their own list, with it a writer changes the owner's. One body
  holds the lengths, the lock on the list and the count of 30 for both, so the person's path and a contact's cannot
  drift. An entry's id that belongs to another record is refused on either path.
- **Retire, not delete, for a writer.** A writer takes an entry off the list by retiring it, which keeps the entry
  and everything noted for it; only the person deletes, since a deletion takes the answers with it and cannot be
  brought back.
- **One answer per medicine, day and part of the day.** An answer is a row under that key and a later save replaces
  it, the way a sheet's answer is corrected. A medicine given twice in one part of a day has one answer; a count per
  part is the upgrade if a family needs it.
- **Patterns on the phone, counts only.** `momentPatterns` is one pure function over the moments already on screen,
  shared by the person's page and the shared record, so nothing more is stored or sent and the rule is tested with
  fixtures; counting in SQL inside `shared_record` would have been a second copy of it. The lines are "N of M" with
  minimums, never a percentage, a cause or a trend.
- **The care summary is a report, not a pattern.** `careSummary` is a second pure function beside `momentPatterns`, over what each side
  already read, so the person's page and the shared record count the same way and nothing more is stored or sent. It
  says what was written, so no minimum hides a count, and it stays counts, like every line of the care record: no
  percentage, average or comparison.
- **A PDF printed on the phone.** The page is one HTML string that `expo-print` turns into a PDF on the device, and
  the share sheet hands it on, so the file never passes through Nimbo's servers and needs no function and no table.
  Only the person makes one, and only from reads that just succeeded, with none on its way. A contact reads the care
  summary on screen: a file on their phone would be a copy of another person's health data that a revocation could
  not take back.
- **The care summary's file outlives the share sheet on Android.** The file goes as soon as nothing still needs it.
  On an iPhone the share sheet answers when it closes, so the file is removed then. On Android the sheet answers as
  soon as an app is chosen, and that app may read the file afterwards, so there it stays in the cache directory and
  goes when the summary is opened again, before the next file, at sign-out and at deletion. A failed print or share
  removes it at once on both, with whatever the printer left in its own folder.
- **Signs for someone who accompanies are a setting, not red flags.** A pack's red flags are what its follower writes
  about themselves and fill their own urgent-care page; the signs a relative acts on are in the third person and
  belong to the shared record, so they are `carelog.recordSigns`, read only by a contact's note check and the record's
  urgent help ([Red flags and urgent care](#red-flags-and-urgent-care)).
- **What a contact wrote stays in the person's record.** It describes the person, so it is theirs: it stays when the
  contact leaves, is removed or deletes their account, under the label the person gave them and without the link.
- **Two conditions, one per side.** The person follows the care record and the one who accompanies follows caring for
  someone, so each person's data sits in their own account under their own consent, and what stops being followed
  stops being shared with one meaning. One condition with two roles would have put two people's data under one consent.
- **No score for the caregiver.** The weekly check is four plain questions with three answers, and the screen gives
  one plain line and people who can help, never a number, a band or a judgement: it is not a licensed scale, and a score
  would read as one.
- **An invitation is a code the owner hands over.** No address is collected and no email is sent: the owner picks
  who gets the code, it works once for 48 hours, and only its hash is kept.
- **A wrong code is an answer, not an error.** `accept_invite` returns `refused` or `locked` instead of raising,
  because a raise would roll back the count that limits guessing; it locks the caller's profile row first so tries
  sent together cannot all read the same count.
- **Another person's record is never stored on the phone.** It is read on every visit and on resume and kept in
  memory, so removing the access needs nothing from the contact's phone, and a failed read shows nothing rather than
  an older answer. A moment, a sheet or a list entry being written is not saved as a draft either: a failed save
  leaves it on screen only.
- **A shared record carries days, not instants.** The server turns each attack into the owner's calendar day and a
  length in minutes and sends no time zone: the contact learns neither when in the day something happened nor where
  the owner's clock is, and their own phone's zone cannot shift a date.
- **A shared record shows the owner's condition.** The sections follow what the owner follows through
  `SharedProvider`, a second seam file, and the server sends each part only for a condition the owner follows, from
  a copy of the registry that a parity test holds equal to it.
- **Export and deletion are Edge Functions.** The export reads with the caller's token so RLS still applies, and only
  `usage_counters` (no client grant) needs the service role; deletion is Auth's admin delete plus the cascade, so no
  table can be forgotten without pgTAP failing.
- **The share sheet, not a download.** React Native's `Share` cannot attach a file on Android, so the export goes through
  `expo-file-system` (a cache file) and `expo-sharing`, and the care summary's PDF goes the same way once `expo-print`
  has printed it.
- **The post-deletion guard lives in memory.** A deleted account cannot sign in again, so a guard for the process is
  enough; a sign-in of the same id lifts it.
- **No Apple revoke and no auth-log purge in `delete-account`.** iOS is parked, and Auth's audit log is disclosed in the
  policy instead; both are one step to add later.
- **The session stays in expo-sqlite's `localStorage`.** It exceeds SecureStore's per-item size, Android backup is off and
  the sandbox protects it; an encrypted adapter is the recorded upgrade ([`audits/security.md`](audits/security.md)).
- **The policy is published apart, with placeholders.** `pnpm policy:check` fails while any owner placeholder is left,
  so nothing is published half-filled.
- **Turnstile for the bot check, in a WebView.** Someone in a migraine attack should not have to solve an image puzzle:
  Turnstile usually passes with nothing on screen and at most asks for one tap. Its free plan has no limit on
  challenges, and Supabase Auth verifies its tokens itself. It adds no captcha SDK, only `react-native-webview`, the
  WebView Expo supports, with no config plugin and no permission ([The bot check](#the-bot-check)).
- **The captcha token is asked for inside the auth functions.** A token is spent by the call that carries it, so the
  function that makes the call asks for it: no screen can forget the check or reuse a token, and a failed check stops
  the call before anything is sent. The solver is a parameter with `requestCaptcha` as its default, so the tests pass
  their own.
- **Commits by milestone.** Each wave's branch history has one commit per milestone, each reviewed
  before it is kept, so the history reads as the build order.

## Regenerating the diagrams

Each diagram's source is a JSON file in `docs/diagrams/`. archify renders the `*.html` page from it,
and the `*.svg` image is that page's own export. Edit only the JSON, then regenerate the other two.

The tool is [archify](https://github.com/tt-a1i/archify), a Node.js command-line tool that needs no
install. Keep it outside this repo, so `pnpm lint` does not scan its files, and set `ARCHIFY` to its
`bin/archify.mjs`.

| Diagram | Type |
|---|---|
| `system-context.json` | `architecture` |
| `data-model.json` | `architecture` |
| `gate-flow.json` | `workflow` |
| `crisis-logging.json` | `sequence` |
| `companion-message.json` | `sequence` |
| `monitor-run.json` | `sequence` |

Run the commands from the repo root, because each source's `meta.output` path is relative to it.
For one diagram, with its type and name:

1. `node "$ARCHIFY" validate <type> docs/diagrams/<name>.json --quality showcase --json`, after
   every edit, until all 9 artifact checks pass with 0 composition errors and 0 warnings.
2. `node "$ARCHIFY" deliver <type> docs/diagrams/<name>.json docs/diagrams/<name>.html --quality showcase --json`
   writes the page.
3. Open the page in a browser, choose **Export**, then **SVG**, and save the download over
   `docs/diagrams/<name>.svg`, which this page embeds.
4. `node "$ARCHIFY" visual-check <copy>.html --json` checks a copy of the page in a real browser; it
   writes PNG screenshots next to the page, so run it on a copy outside the repo.

Update the diagrams when the schema, the gate rules, the sync path, the companion's request, the monitor's run, the condition registry's readers or an outside service changes, and
keep the alt text above in step with them.
