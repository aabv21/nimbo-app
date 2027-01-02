# Owner session for v1.0.0

The live session that takes Nimbo from this repository to a closed-testing build and the `v1.0.0` release. Everything
here needs the owner's accounts, a hosted project, a device or a merge; everything else runs offline
([`testing.md`](testing.md)). [`owner-runbook.md`](owner-runbook.md) keeps the standing decisions and the status of each
owner step, and links here for how to do it. [Section 12](#12-the-v110-release) is the order for `v1.1.0`, the
release that brings the care record's daily sheet, its medication list and its summary with a new terms version.

Work through the sections in order: each one needs the one before it. Every step has its command or action, the
condition that makes it pass, and a status. **Status words:** Done (with the date), Pending, Blocked (waiting on
someone else), Skipped (with the reason). Statuses are as of 2026-12-13.

**Rules for the whole session:**

- Nothing is deployed, pushed or built from an unmerged branch: migrations, functions and builds use merged `develop`.
- No key, secret or password goes into the chat, the repo, a commit or `.env.local`. Type secrets in the terminal with
  `read -s` or paste them into the provider's dashboard. A leaked secret is revoked and replaced, not just removed.
- **Set hosted function secrets from an empty directory.** With `supabase/config.toml` in the working directory, the
  Supabase CLI also pushes every `[edge_runtime.secrets]` value: the local fake keys and the mock URLs on
  `host.docker.internal`, which would send every hosted model, forecast and push call nowhere. Always:

  ```sh
  REPO=$PWD       # run from the repo root
  read -s VALUE   # type the secret, then Enter
  (cd "$(mktemp -d)" && "$REPO/node_modules/.bin/supabase" secrets set --remote=<ref> NAME="$VALUE")
  ```

  Afterwards `secrets list` (from the same kind of empty directory) must show no `TYPESAFE_BASE_URL`,
  `ANTHROPIC_BASE_URL`, `OPEN_METEO_URL` or `EXPO_PUSH_URL`: with them unset the functions call the real hosts.
- **Name the hosted project in every database command** (the Supabase CLI's version 3, since 2027-01-02). `db push` with
  no target goes to the local stack and succeeds there, so the hosted push is `supabase db push --remote`, its dry run
  `supabase db push --remote --dry-run`, and the line it prints, `Target: …`, must name the project. `functions deploy`
  and `secrets set` only ever reach a hosted project: the linked one, or `--remote=<ref>`. Each hosted change asks
  first and Enter means No; `--yes` answers it where there is no terminal. The steps below dated before then were run
  with version 2, where `db push` went to the linked project.
- The EAS CLI is not a dependency: run it as `pnpm dlx eas-cli@27 <command>`.

## 1. Before the session: accounts and answers

### Accounts

Create these before the session (the step-by-step list, in Spanish, is the owner's accounts checklist kept with the
planning documents). Public contact for every sender and form: `hello.aabv21@gmail.com`.

| Account | What to create | Pass when | Status |
|---|---|---|---|
| Supabase | Project `nimbo` in **East US (North Virginia), `us-east-1`** (the region cannot change later); free plan; database password in the password manager | The dashboard shows the project in `us-east-1` | Done, 2026-12-03 |
| Brevo | Account and an SMTP key for Nimbo only (`smtp-relay.brevo.com`, port 587) | The key exists; the sender `hello.aabv21@gmail.com` is verified | Done, 2026-12-13: the SMTP key `nimbo` expires on 2027-12-13, and sooner after 90 days with no email sent; a new key then goes into Auth → SMTP. The sender is a free-mail address, which Brevo warns is more likely to land in spam: a domain of Nimbo's own, authenticated in Brevo, comes before the public listing |
| Google Cloud | Project `Nimbo`, OAuth consent screen in Production (name "Nimbo", support and contact `hello.aabv21@gmail.com`), a Web client and an iOS client (`com.aabv21.nimbo`); the Android client waits for the EAS SHA-1 ([§4](#4-eas-and-the-preview-apk)) | Both client ids are noted; the web client's secret is only in Supabase | Pending |
| Anthropic | A key named `nimbo` and a **monthly spend limit** on its workspace (US$ 20 to start) | The limit shows on the spend-limits page; the key is in the password manager only | Pending |
| TypeSafe | A key named `nimbo` for Jev (`jev-latest`); then a billing cap if the TypeSafe dashboard offers one. If it offers none, record that in [`audits/agent-guardrails.md`](audits/agent-guardrails.md) AG-11 and check the usage by hand each month instead | The key exists; the cap is set, or AG-11 records that none exists | Pending |
| Expo / EAS | The existing Expo account; nothing new until [§4](#4-eas-and-the-preview-apk) | `pnpm dlx eas-cli@27 whoami` names it | Done, 2026-12-13: `whoami` names `aabv211996` |
| Firebase | Project `Nimbo` with an Android app `com.aabv21.nimbo`; `google-services.json` downloaded; an FCM V1 service-account key kept outside the repo | Both files exist on the owner's machine | Pending |
| Cloudflare | A free account and a Turnstile widget in **Managed** mode whose only hostname is `aabv21.github.io` (the policy site's host, which the bot check's page uses as its address); the free plan has unlimited challenges, up to 20 widgets and 10 hostnames per widget | The widget exists with that hostname and shows its site key; the secret key is copied nowhere but the Supabase dashboard ([4.9](#4-eas-and-the-preview-apk)) | Pending |
| Open-Meteo | Nothing now: the free API serves development and closed testing. The commercial plan comes before the public listing ([§10](#10-before-the-public-listing-not-v100)) | Nothing to check now | Pending (later) |
| Apple Developer | Optional; iOS is parked. Unlocks Sign in with Apple on a device, TestFlight and APNs | Nothing until iOS unparks | Pending (parked) |

### Pending owner answers

The code never depends on these. Each default below is what the repo assumes today; an answer that differs changes
only what the last column names. Answers 1–6, 8, 9, 11, 13 and 14 fill the policy placeholders ([§2](#2-the-privacy-policy)).

| Q | Question | Default | What changes if the answer differs |
|---|---|---|---|
| 1 | Controller legal name, country, address | `{{CONTROLLER_NAME}}`, `{{CONTROLLER_COUNTRY}}`; no postal address line | Fill the placeholders; an address adds one line in each of the three policy files |
| 2 | Encarregado (DPO) | The owner, `{{DPO_NAME}}`, contact `hello.aabv21@gmail.com` | Another name, or the small-agent channel wording: one sentence per file |
| 3 | Supabase region | `us-east-1`: one project serves Latin America now and the United States later; `{{DB_REGION}}` = "the United States (Northern Virginia)", and the health-data consent names the country | Another region: the placeholder and the transfers section |
| 4 | Launch countries | Latin America with Brazil; EEA, UK and Switzerland excluded in Play; `{{LAUNCH_COUNTRIES}}` | The EU included: an EU representative (GDPR art. 27) and GDPR sections; a Play distribution change, no code |
| 5 | Anthropic zero data retention | Standard terms: 30 days, flagged content up to 2 years, no training; `{{ANTHROPIC_RETENTION}}` | ZDR obtained: one sentence; no code |
| 6 | TypeSafe DPA, retention, region | "As long as reasonably necessary to provide the service", US; `{{TYPESAFE_RETENTION}}` | A stated period or a DPA: one sentence |
| 7 | Open-Meteo | Confirmed: free until the public listing | A provider switch: `supabase/functions/_shared/weather.ts`, its mock and the processors row |
| 8 | Owner backups | None beyond the hosting provider's; `{{BACKUPS}}` | Nightly encrypted copies: a lifetime sentence and an owner step; no code |
| 9 | Inactive accounts | Kept until the user deletes them; `{{INACTIVE_ACCOUNTS}}` | A period (for example 24 months with a warning): a cron job and an email sender later, a policy sentence now |
| 10a | The phone's chat in the export | Not included (`export.body` says so) | Included: the chat merged into the file in `usePrivacyActions` and `export.body` changed |
| 10b | `agent_notes` when the AI is turned off | Kept, visible and deletable in Profile | Deleted on AI off: one RPC call in the AI switch |
| 11 | Email provider and its log retention | Brevo; `{{EMAIL_PROVIDER}}`, `{{EMAIL_LOG_RETENTION}}` | Another provider: the placeholder and the SMTP step |
| 12 | Brazilian lawyer review | Before the **public** listing, not before closed testing | Earlier or never: only the step's position |
| 13 | Policy URL | `https://aabv21.github.io/nimbo-privacy/` (`es/`, `pt/`; deletion anchor `#delete-your-account`); `POLICY_BASE_URL` in `src/account/consent.ts`; `{{POLICY_URL}}` | Another URL: the constant and the placeholder |
| 14 | Auth audit log on deletion | Not purged; disclosed as sign-in security logs; `{{AUTH_LOG_RETENTION}}` | Purged: a `security definer` service-role RPC deleting the uid's `auth.audit_log_entries`, called by `delete-account` before the admin delete, plus a pgTAP test |

## 2. The privacy policy

The source of truth stays in this repo: [`privacy-policy.md`](privacy-policy.md), [`.es.md`](privacy-policy.es.md) and
[`.pt.md`](privacy-policy.pt.md). The published site is a copy.

**Placeholders.** Fill each in all three files, the Spanish and Portuguese values in their language. `pnpm policy:check`
lists what is left and exits 1 until nothing is.

| Placeholder | Q | Default text if the default answer stands |
|---|---|---|
| `{{CONTROLLER_NAME}}` | 1 | The owner's legal name |
| `{{CONTROLLER_COUNTRY}}` | 1 | The owner's country |
| `{{DPO_NAME}}` | 2 | Same as `{{CONTROLLER_NAME}}` |
| `{{DB_REGION}}` | 3 | the United States (Northern Virginia) |
| `{{LAUNCH_COUNTRIES}}` | 4 | Latin American countries listed in the store, Brazil included |
| `{{ANTHROPIC_RETENTION}}` | 5 | deletes inputs and outputs within 30 days; content flagged by its safety systems may be kept up to 2 years |
| `{{TYPESAFE_RETENTION}}` | 6 | keeps inputs as long as reasonably necessary to provide the service |
| `{{BACKUPS}}` | 8 | Nimbo keeps no backup copies of its own |
| `{{INACTIVE_ACCOUNTS}}` | 9 | Your account stays until you delete it |
| `{{EMAIL_PROVIDER}}` | 11 | Brevo |
| `{{EMAIL_LOG_RETENTION}}` | 11 | Read from the Brevo account |
| `{{AUTH_LOG_RETENTION}}` | 14 | Read from the hosted project ([§5](#hosted-database-and-security)) |
| `{{POLICY_URL}}` | 13 | https://aabv21.github.io/nimbo-privacy/ |

| Step | Command or action | Pass when | Status |
|---|---|---|---|
| 2.1 | Fill the 13 placeholders in a pull request into `develop` | `pnpm policy:check` exits 0; the gate passes | Pending: `{{EMAIL_LOG_RETENTION}}` and `{{AUTH_LOG_RETENTION}}` are left |
| 2.2 | Create the public repo `aabv21/nimbo-privacy` with GitHub Pages on its default branch | The Pages URL answers | Pending |
| 2.3 | Publish the three files at `/`, `/es/` and `/pt/`, plus a `history/` page for earlier versions, with language links between them | Each page opens and shows the "Version" date `2026-12-01` | Pending |
| 2.4 | Open `…/#delete-your-account`, `…/#ai` and `…/#transfers` in each language | Each anchor lands on its section | Pending |
| 2.5 | Run the `webapp-security-auditor` and `web-design-guidelines` skills on the published site | Findings fixed in the Pages repo or recorded as accepted | Pending |

After any later policy change merges, copy the three files to the Pages repo again.

## 3. After the merges: the Supabase project

Once PRs #1–#5 are merged into `develop`, from an up-to-date `develop` checkout.

| Step | Command or action | Pass when | Status |
|---|---|---|---|
| 3.1 | `pnpm exec supabase login`, then `pnpm exec supabase link --project-ref <ref>` | `supabase projects list` marks the project linked | Done, 2026-12-03, with `SUPABASE_ACCESS_TOKEN` set to a token scoped to this project instead of `supabase login` |
| 3.2 | `pnpm exec supabase db push` | Every migration in `supabase/migrations/` applied, no error | Done, 2026-12-03 (18 migrations); 2026-12-10: the two for what a person follows and brain health, 20 in all; 2026-12-12: the two for trusted contacts, 22 in all. The same day, each after a `db push --dry-run` that listed exactly them: the care log's two, `20261212120000_care_moment_quota.sql` (the quota kind alone) then `20261212120100_care_log.sql`, 24 in all; then caring for someone's one, `20261213120000_caregiving.sql`, 25 in all, the same list as the repo |
| 3.3 | Function secrets, each from an empty directory (above): `ANTHROPIC_API_KEY`, `TYPESAFE_API_KEY`, `MONITOR_SECRET` (one value from `openssl rand -hex 32`, 64 characters; under 32 the monitor refuses every run) | `secrets list` shows the three and none of the `*_BASE_URL`, `OPEN_METEO_URL` or `EXPO_PUSH_URL` names | Pending: `MONITOR_SECRET` is set (2026-12-03); `ANTHROPIC_API_KEY` and `TYPESAFE_API_KEY` are not |
| 3.4 | The Vault, in the SQL editor: `select vault.create_secret('<the same MONITOR_SECRET>', 'monitor_secret');` and `select vault.create_secret('https://<ref>.supabase.co/functions/v1/monitor', 'monitor_url');` | `select name from vault.decrypted_secrets` lists both | Done, 2026-12-03 |
| 3.5 | `pnpm exec supabase functions deploy companion`, then `push-claim`, `push-unregister`, `export-data`, `delete-account` and `monitor` (one command each; `config.toml` sets each `verify_jwt`) | The dashboard lists six functions; `verify_jwt` is on for `companion`, `push-claim`, `export-data` and `delete-account` and off for `push-unregister` and `monitor` | Done, 2026-12-03; `companion` and `monitor` again on 2026-12-10, from `4e6a756`, and with `export-data` the same day from `adc0df2`, after that day's `db push`. `export-data` again on 2026-12-12, from `ad8c1f6`, after that day's `db push`, since it reads the two trusted-contacts tables and `shared_with_me`. `export-data` twice more that day, each after its `db push`: from `c0dc538`, since it reads `care_moments`, and from `2f6a783`, since it reads `carer_checks` (version 6); `secrets list` showed no base-URL override and `export-data` answered 401 without a session. `companion` answers 500 until 3.3 sets its two keys, which it requires to start |
| 3.6 | Auth → Providers → Email: confirmations on, OTP length **6**, "Secure password change" on, minimum password length **8** with no character rules | The settings match `supabase/config.toml` | Done, 2026-12-03 |
| 3.7 | Auth → URL Configuration: Site URL `nimbo://` | Saved | Done, 2026-12-03 |
| 3.8 | Auth → SMTP: Brevo (`smtp-relay.brevo.com`, 587, the Nimbo key), sender name "Nimbo", sender `hello.aabv21@gmail.com`; then Auth → Rate limits: emails up to 30 per hour | A test sign-up's code arrives from Brevo | Done, 2026-12-13: a sign-up in Spanish got its 6-digit code; the test account was deleted after |
| 3.9 | Auth → Email templates: paste `supabase/templates/confirmation.html`, `recovery.html` and `magic_link.html` (Magic Link) and the three `subject` lines from `config.toml` as they are (they branch on `.Data.locale`; the `magic_link` subject without its surrounding `'''`); if the subject field refuses the conditional, use "Nimbo: your code · tu código · seu código" | Sign-ups in en, es and pt each get the email and subject in their language, with the 6-digit code; an emailed code from the delete screen arrives with the `magic_link` subject in the account's language | Done, 2026-12-13, for the templates and subjects: sent from the repo's files through the Management API and read back equal. Pending: a sign-up in en and in pt, each subject read, and the emailed code from the delete screen, on the preview APK |
| 3.10 | Auth → Providers → Google: the web client id and secret, and the client ids comma-separated, web first, then iOS and Android | Google sign-in works on the preview APK ([§5](#auth-and-email)) | Pending |
| 3.11 | The keep-alive (`.github/workflows/keepalive.yml`): `gh variable set SUPABASE_URL --body https://<ref>.supabase.co` and `gh variable set SUPABASE_ANON_KEY --body <anon key>`. The workflow and its daily cron start only once `keepalive.yml` is on `main` ([11.5](#11-the-release)) | Both variables are listed by `gh variable list` | Done, 2026-12-03 |
| 3.12 | `select jobname, schedule, username from cron.job;` | `prune-expired-caches` at `17 * * * *` and `monitor` at `5 * * * *`, both `postgres` | Done, 2026-12-03 |
| 3.13 | The Security and Performance Advisors in the dashboard | No error-level finding, or each one recorded in [`audits/database.md`](audits/database.md) or [`audits/security.md`](audits/security.md) | Done, 2026-12-03: no error-level finding |

## 4. EAS and the preview APK

[`native-config.md`](native-config.md#eas-build-profiles-easjson) describes the three profiles in `eas.json`.

| Step | Command or action | Pass when | Status |
|---|---|---|---|
| 4.1 | `pnpm dlx eas-cli@27 login`, then `pnpm dlx eas-cli@27 init` in the repo; keep only `owner` and `extra.eas.projectId` from what it writes to `app.json`, in a pull request | `app.json` has both keys and nothing else new | Done, 2026-12-13: the project is `@aabv211996/nimbo-app`. `eas init` also rewrote `app.json` with the whole resolved config (a precise-location permission among it); that was discarded and only the two keys were added by hand |
| 4.2 | EAS environment variables, plaintext (they are public): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (the Turnstile widget's site key, never its secret key) for `preview` and `production` (`pnpm dlx eas-cli@27 env:set --name … --value … --visibility plaintext --environment preview --environment production`); the `development` environment gets the local stack's values from `.env.local` and no site key, since the local stack has the captcha off | `pnpm dlx eas-cli@27 env:list --environment preview` shows the five | Pending: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are set for `preview` and `production` (2026-12-13, with `env:set … --type string --non-interactive`); the two Google ids wait for the Google Cloud clients and the site key for the Cloudflare widget |
| 4.3 | `pnpm dlx eas-cli@27 build -p android --profile preview` from merged `develop` | The build finishes and the APK installs from its link | Pending |
| 4.4 | `pnpm dlx eas-cli@27 credentials` → Android → the SHA-1; create the Google **Android** OAuth client (`com.aabv21.nimbo` with that SHA-1) and add its id in Supabase (3.10) | Google sign-in on the APK does not answer `DEVELOPER_ERROR` | Pending |
| 4.5 | A pull request adds `google-services.json` at the repo root and `"googleServicesFile": "./google-services.json"` under `android` in `app.json`, together; `pnpm expo prebuild --clean` passes on it | The PR merges with CI green | Pending |
| 4.6 | Upload the FCM V1 key: `pnpm dlx eas-cli@27 credentials` → Android → `preview` and `production` → Google Service Account → FCM V1 → upload; then delete the downloaded key | expo.dev shows the key for both | Pending |
| 4.7 | Optional, recommended before the public listing: Expo's enhanced push security, then the function secret `EXPO_ACCESS_TOKEN` (from an empty directory) | A signal push still arrives | Pending |
| 4.8 | Rebuild the preview APK (4.3) with Firebase in place | Profile's notification switch no longer says "not available" | Pending |
| 4.9 | **Only after** a build with the site key (4.2) is the one installed, and it signs up and signs in with a password (so the widget answers): Supabase dashboard → Authentication settings → Bot and Abuse Protection → turn on "Enable CAPTCHA protection", provider Turnstile, and paste the widget's secret key there and nowhere else | Saved; the bot check's live check passes ([§5](#auth-and-email)) | Pending |

**The order of 4.9 is what keeps people from being locked out.** Once the protection is on, Auth answers
`400 captcha_failed` to every sign-up and password sign-in that carries no token, which is every build made without
`EXPO_PUBLIC_TURNSTILE_SITE_KEY`. So the build that sends the token goes out first, and the switch comes last. To back
out, turn the switch off again: that is the state the build with the site key went out in
([`owner-runbook.md`](owner-runbook.md#decisions-on-record)). 4.9 can also wait: closed testing works with the switch
off, and [§10](#10-before-the-public-listing-not-v100) holds it as a requirement before the public listing.

## 5. Live checks

Every check that earlier work left for a live account or a device, grouped by what it needs. Run them on the preview
APK against the hosted project unless the line says otherwise.

### Auth and email

| Check | Pass when | Status |
|---|---|---|
| Email sign-up, confirm with the code, sign-in, password reset | Each code arrives through Brevo within a minute, in the sign-up language | Pending |
| Google sign-in on the APK; Apple sign-in once the Apple account exists | Both reach the consent screens | Pending |
| A session older than 24 hours changes the password | Supabase asks for the emailed nonce | Pending |
| The hosted Auth rate limits (sign-up, sign-in, OTP, refresh) | Each limit is set and a burst past it is refused | Pending |
| The bot check, once 4.9 is done: on the build with the site key, an email sign-up, a password sign-in, a resent code and a password reset; then a sign-up with no token, `curl -s -X POST https://<ref>.supabase.co/auth/v1/signup -H 'apikey: <anon key>' -H 'content-type: application/json' -d '{"email":"<a test address>","password":"<a password>"}'` | The four work on the build, with no card or with one tap on it; the `curl` is answered 400 with `captcha_failed` and Auth lists no new user for that address; Google sign-in still works, since it asks for no check | Pending |
| `verify_jwt` on the deployed functions: an expired, a wrong-key and a signed-out JWT against each of the four | The gateway or the function answers 401, never 200 | Pending |
| The gateway's CORS answer for `/functions/v1/*` | No `access-control-allow-origin` for an unknown origin beyond Supabase's own default | Pending |

### Consent and the policy on the phone

| Check | Pass when | Status |
|---|---|---|
| The boundary and AI screens with TalkBack (VoiceOver once iOS unparks) | The health header and checkbox are read with their state, the links as links, the `info` notice politely | Pending |
| A re-consent pass on the local stack: bump `TERMS_VERSION`, seed a newer `consent_texts` row | Boundary → Today, with the emergency call row; then an AI bump: Today with the AI paused, `/ai-consent` → Today; reminders back. On the server: after the AI bump, an older build (without the new `AI_CONSENT_VERSION`) gets `403 consent_required` and the companion shows its update note; after the terms bump, a run of `monitor` sends that user no push, overuse warnings included, until they accept the new terms | Pending |
| The boundary screen's policy link and the AI screen's `#ai` link, in each language, once the policy is published ([§2](#2-the-privacy-policy)) | The browser opens the right page and section | Pending |
| The terms accepted again on the `v1.1.0` build, with an account that accepted `2026-12-01` ([§12](#12-the-v110-release)) | The boundary opens before anything else, says the text is newer and shows the emergency call row; after the three boxes the app goes on to Today; `profiles.terms_version` is `2026-12-27` and `consent_events` holds a second `terms` event; before accepting, a run of `monitor` sends that account no push, and after it the pushes are back | Pending |
| The onboarding flow on a small screen (the emulator's smallest phone profile) | Its two `scrollUntilVisible` steps reach the health-data box and Continue | Pending |

### Tracking, sync and the phone

| Check | Pass when | Status |
|---|---|---|
| Every tracking RPC, `complete_onboarding` and `has_premium` against the hosted project; `pnpm premium grant` against it | Each write appears in the table; a forbidden call answers 401 or 403 | Pending |
| A cold start in airplane mode, logging, then reconnecting (also after more than 11 minutes offline) | The outbox drains with no tap and the banner clears | Pending |
| Killing the app mid-send, then reopening online | The operation is sent once | Pending |
| Sign-out, then sign-in again | The records leave the screens, then come back | Pending |
| A phone with data from an earlier build upgrading to this build | Rows and queue intact; a debrief syncs | Pending |
| `tel:` with and without a number on a phone with a SIM; the region on a Brazilian and a Colombian phone | The dialer opens with the region's number | Pending |
| Keep-awake in crisis mode; haptics; `transparentModal` keeping Today visible; urgent care after a long attack on a cold start | Each behaves as on the emulator | Pending |
| A reminder on Android 14 with the phone locked, after a reboot and after a time-zone change | Neutral text (the name with the detail on), a few minutes late at most | Pending |
| The location prompt (approximate only on both platforms) and the Android 13 notification prompt from the setup step | As in [`native-config.md`](native-config.md#permissions) | Pending |
| The date-time picker on iOS; the filter sheet over the tab bar | Usable in Day, Dark and Dim | Pending |
| `pnpm expo prebuild --clean` (writes the gitignored `android/`, then delete it) | The manifest has `allowBackup="false"` and no `ACCESS_FINE_LOCATION` | Pending |

### Companion (Anthropic and TypeSafe)

| Check | Pass when | Status |
|---|---|---|
| A real Sonnet 5.5 conversation in en, es and pt, with an insight ref | Replies in the language, no percentage or cause; `cache_read_input_tokens` above 0 from round 2; the fallback header accepted; within the 45 s wait | Pending |
| A real Jev call and a real Haiku 5.5 fallback call | 2xx with the shapes the mocks reproduce; 400 tokens are enough for the booleans | Pending |
| `consume_quota` on the hosted project | The service role can execute it; `authenticated` and `anon` get 42501 | Pending |
| The 3 s database cap on a cold project | The function answers within its caps | Pending |
| Dictation: Android with and without the offline pack (es-CO, pt-BR, en-US), iOS on-device | A transcript appears; without the pack the audio goes to Google's recognizer as the policy says | Pending |
| "What I know about you" lists, deletes and (offline) shows the cached notes; after sign-out its kv key is gone | As described | Pending |
| The debrief the morning after an attack in another time zone | It appears once, on the right day | Pending |

### Forecast and the monitor (Open-Meteo, Expo push, Firebase)

| Check | Pass when | Status |
|---|---|---|
| One real Open-Meteo call for a Bogotá cell (`4.6,-74.1`) and a São Paulo cell (`-23.5,-46.6`) | 28 hours, `timezone: GMT`, the shape `parsePressure` accepts | Pending |
| One hosted run of the `monitor` job | A row in `cron.job_run_details` and a 200 in `net._http_response` | Pending |
| The run time on the real project, and the prune's run time in `cron.job_run_details` | Under the 110 s budget; the prune well under a minute | Pending |
| A real push inside the notification window, none outside it; receipts after 15 minutes | As described | Pending |
| A real Expo token on the APK, the `signals` channel before the Android 13 prompt, a `push-claim` round trip between two accounts, a tap from a cold start | A row in `push_tokens`; the tap opens Today | Pending |
| The lock screen with and without the detail opt-in | Neutral without it, detailed with it | Pending |
| The hosted profiles' zones after the monitor migration's cleanup | Every zone is one `is_time_zone` accepts | Pending |
| Open-Meteo's free-tier limits from Supabase's shared egress addresses | No 429 over a day of hourly runs | Pending |

### Export and deletion

| Check | Pass when | Status |
|---|---|---|
| Export a real account (email and Google) | Every section is present, no push token, `account.providers` right | Pending |
| The share sheet on Android with the real file (Drive, Gmail, Files), and on iOS (`public.json`) without the `expo-sharing` plugin | The file arrives whole in each target | Pending |
| Delete a test account | Auth shows it gone, the 19 user tables hold no row of it, a retry answers `deleted` | Pending |
| A deletion with the network cut after the request leaves, then a relaunch | The marker survives, nothing is sent, and the purge finishes (`gone`), or the marker clears 10 minutes later if the account still exists | Pending |
| A Google account's token carries `amr` with a fresh timestamp after sign-in ([`api.md`](api.md#delete-account)) | Decoded, the access token after a Google sign-in holds an `amr` entry (`oauth`) whose `timestamp` is within a minute of the sign-in | Pending |
| An email account signed in over 10 minutes ago confirms with its password in the delete screen and the deletion succeeds without a sign-out ([`audits/security.md`](audits/security.md) SEC-13) | The delete screen shows "Confirm it’s you" with the password field and no alert; a wrong password shows its error in the field and keeps the session and the conversation; the right one deletes the account (Auth shows it gone) with no sign-in screen in between | Pending |
| The same with an emailed code (the `magic_link` template, in the account's language) | "Email me a code instead" sends one email whose subject and text are in the account's language with the 6-digit code; the code deletes the account without a sign-out | Pending |
| A Google account over 10 minutes still gets the alert and the sign-out path | The alert names Profile → Delete my account and the 10-minute window and says the conversation on this phone is cleared; the account and its queued rows stay, and a deletion right after signing in again succeeds | Pending |
| A sixth export of the day from one account on the hosted project ([`api.md`](api.md#export-data)) | Five exports succeed; the sixth answers `429 { "error": "over_quota", "quota": "export", "limit": 5 }` and the phone shows "You’ve exported your data several times today"; the file's `usageCounters` shows the `export` row | Pending |
| The hosted `prune-expired-caches` | `usage_counters` rows over 30 days old are gone | Pending |

### Trusted contacts

Two accounts, A (the owner, with records) and B (the contact), on two phones or one after the other on the same one,
against the hosted project, which has the trusted-contacts migrations since 2026-12-12 ([3.2](#3-after-the-merges-the-supabase-project)).

| Check | Pass when | Status |
|---|---|---|
| A invites from Profile → Trusted contacts; B accepts the code typed in lower case with its hyphen | A sees the code once and the invitation as pending; B's "Shared with me" lists the record under the name A chose | Pending |
| B opens the record | Read-only, with the sections of what A follows whatever B follows; attacks by day and length, with no clock time; no note, dose text, alcohol or tobacco anywhere; A's list then shows the day B looked | Pending |
| B leaves the record open, A removes the access, B sends the app to the background and brings it back | B sees "You no longer have access to this record" without tapping Refresh | Pending |
| A removes the access while B has the record open, then B taps Refresh | B sees "You no longer have access to this record" and nothing of the record; B's list no longer has it | Pending |
| B opens a shared record in airplane mode | The screen says the record needs a connection and shows nothing kept from before | Pending |
| B types six wrong codes in a day | Five answer "That code does not work", the sixth "Too many wrong codes today"; `usage_counters` holds an `invite_code` row of 5 for B | Pending |
| A stops following a condition, then B refreshes | That condition's sections are gone from B's screen | Pending |
| A exports, then deletes the account | The file has `trustedContacts` (by label, with no code and no id of B) and `contactAccessLog`; B's export has `sharedWithMe` while the grant is live; after A's deletion B's list is empty | Pending |
| The contacts and shared screens with TalkBack and at font scale 200 % | The code is read letter by letter; every row wraps; nothing is clipped | Pending |

The care log, with the same two accounts, once the care log's migrations and `export-data` are deployed
([3.2](#3-after-the-merges-the-supabase-project), [3.5](#3-after-the-merges-the-supabase-project)). A follows the care
record as well as what they follow already.

| Check | Pass when | Status |
|---|---|---|
| A invites B as a writer (or, for a grant made before, opens B's row → "Review what they can see", picks the choice to see and write, "See and write in your care record" from `v1.1.0`, ticks the box and saves) | A's row says B can see and write down difficult moments; `consent_events` holds A's `share` event on the build's share text (`2026-12-12` on `v1.0.0`, `2026-12-27` from `v1.1.0`) | Pending |
| B, who accepted under the newer text, opens A's record and writes a moment (the evening, two kinds, how much, something before, something that helped, a short note) | The pill says B can write; the moment shows at once as "You"; no consent question, since the acceptance covered it | Pending |
| A grant B accepted under the earlier text, made a writer: B taps Write | B is asked what writing means once; after Continue the form opens, and `consent_events` holds B's `share_member` event on the build's text (`2026-12-12` on `v1.0.0`, `2026-12-27` from `v1.1.0`) | Pending |
| A opens Today | The care log card counts the moment and "1 since you last looked"; the page lists it with B's label and every answer; after looking, the "since" line is gone | Pending |
| B saves while the phone loses its connection, then again online | Offline the form stays as typed and says nothing was saved; online one save answers once, and A sees one moment, not two | Pending |
| A lowers B to "Only see" while B has the form open; B taps Save | B sees "Your access changed" with the text still there; nothing new reaches A's log; B still reads the moments | Pending |
| B deletes their own moment; A deletes a moment of B's | Each asks first; the moment is gone for both | Pending |
| Five moments or more, with a part of the day at least three times | "What repeats" shows that line as "N of M" on A's page and on B's screen, with no percentage | Pending |
| B writes a note describing a fall with a blow to the head | The record's urgent help opens beside the form and the moment is still saved; B's own urgent care does not open | Pending |
| A removes B's access; B deletes their account; A exports | A's moments stay with B's label; the file has `careMoments` without any grant id; B's own export had none of what B wrote | Pending |
| A stops following the care record, then follows it again | While it is off B sees no moments and cannot write; back on, the kept moments return | Pending |
| The care log, the role setting and the moment form with TalkBack and at font scale 200 % | Every chip and row is read with its state and wraps; nothing is clipped | Pending |

The daily sheet, with the same two accounts on the `v1.1.0` build, once that release's migrations and `export-data`
are deployed ([§12](#12-the-v110-release)). B holds a writer's grant made on `v1.0.0`, so it is on the `2026-12-12`
texts.

| Check | Pass when | Status |
|---|---|---|
| Before A reviews anything, A opens Today and B opens A's record | A's care record card says "No one can fill the daily sheet yet" with "Review what they can see"; B still reads and writes moments, sees no daily sheet and no "Fill the daily sheet", and one line saying A can also share the daily sheet and the medications | Pending |
| A opens B's row → "Review what they can see", ticks the box and saves | The setting lists the moments, the daily sheet and the medication list; `consent_events` holds A's `share` event on `2026-12-27`; A's card now says today's sheet is not written yet | Pending |
| B taps "Fill the daily sheet" | B is asked once, under the text that says the sheet is shared work; after Continue the form opens, and `consent_events` holds B's `share_member` event on `2026-12-27` | Pending |
| B answers sleep and eating for today and saves; later B opens the form again, changes eating only and saves | The sheet shows in the record at once with no author; the second save keeps the sleep answer; the form opens with what the day already has | Pending |
| A opens Today, then the care record | The card says today's sheet is written; the page lists the sheet above the moments with B's label and both answers | Pending |
| B answers a fall, then "hit their head: yes" | The record's urgent help opens and the sheet is still saved; B's own urgent care does not open; no push reaches A | Pending |
| B picks the oldest day offered and saves an answer | The form offers A's today and the six days before, by A's calendar, and no earlier day; the sheet is saved under the day picked | Pending |
| B saves in airplane mode; A lowers B to "Only see" while B has the form open and B saves | Offline the form says nothing was saved; lowered, B sees "Your access changed" and nothing new reaches A's record; B still reads the sheets and, once the form is closed, is not offered it again | Pending |
| A deletes a sheet; A opens the care record in airplane mode | The delete asks first and the sheet is gone for both; offline A sees the copy on the phone with a notice and no Delete | Pending |
| A exports; A removes B's access | The file has `careDays` with B's label and no grant id; the sheets stay in A's record with B's label | Pending |
| A second contact still on a `2026-12-12` grant, never reviewed | Reads and writes moments as before and gets nothing of the daily sheet | Pending |
| The care record page, Today's card and the sheet form with TalkBack and at font scale 200 % | Every question is read above its answers with their state; rows wrap and nothing is clipped | Pending |

The care record's medication list and what was given, on the same build and after the checks above, so B's grant is
on the `2026-12-27` texts and B has agreed to them.

| Check | Pass when | Status |
|---|---|---|
| A opens the care record → "List" and adds a medication with its name, the dose as the prescription says and a month | The entry is on the list by name with its dose and "since" its month; a month after the current one is refused on the form; B's record shows the entry under "Medications" with no author | Pending |
| B taps "Note the medications", picks a part of the day and taps "Given" for the entry | B is not asked to agree again; the tap saves with no Save button and the record lists the answer at once with no author; one line says Nimbo gives no schedule and does not say what to give; no push reaches A | Pending |
| A opens the care record | Between the daily sheets and the moments, "Medications" lists the answer with the day, the part of the day, the medicine and B's label | Pending |
| B taps another answer for the same medicine and part, then taps the chosen answer | The first tap replaces the answer, still one line in the record; the second asks first and, after Delete, the answer is gone for both | Pending |
| B picks the oldest day offered and notes an answer | The form offers A's today and the six days before, by A's calendar, and no earlier day; the answer is saved under the day picked | Pending |
| B opens "Edit the list", adds a medication, edits the dose of A's entry and retires one | A's list shows the new entry, the new dose and the retired one under "Retired" with its day, each with B's label; B's list shows no label and offers no Delete | Pending |
| With B on the day's medications, A retires an entry (or deletes one), then B taps an answer for it | B sees that it can no longer be noted, the record is read again and the entry's row is gone from the day; nothing new reaches A's record | Pending |
| B opens an entry's Edit form; A retires that entry; B changes the dose and saves | The dose changes and the entry stays under "Retired" for both | Pending |
| A puts the retired entry back, then deletes another entry that has answers | "Put back on the list" returns it; Delete asks first and says what was noted goes too; the entry and its answers are gone for both | Pending |
| A or B adds entries until the list holds 30 | The 31st says the list holds 30 medications and to retire one; an entry on the list can still be edited | Pending |
| B notes in airplane mode; A lowers B to "Only see" while B has the day open and B taps an answer | Offline the form says nothing was saved; lowered, B sees "Your access changed" and nothing new reaches A's record; B still reads the list and the answers and is offered no way to note | Pending |
| A deletes an answer on the care record; A opens the care record and the list in airplane mode | The delete asks first and the answer is gone for both; offline A sees the copies on the phone with a notice, no Delete and every control of the list off | Pending |
| A types one of their own warning signs as a medication's name; B does the same in "Edit the list" | Each one's own urgent care opens and the entry is still saved | Pending |
| A exports; A removes B's access | The file has `careMedications` and `careDoses` with B's label on what B saved last and no grant id; the list and the answers stay in A's record | Pending |
| A second contact still on a `2026-12-12` grant, never reviewed | Sees no "Medications" section and no "Note the medications" | Pending |
| The medication list, the day's medications and the care record's "Medications" block with TalkBack and at font scale 200 % | Every answer chip is read with its medicine and its state; rows wrap and nothing is clipped | Pending |

The care summary, on the same build and after the checks above, so A's record holds moments, sheets, a list and
answers. Its PDF needs that build: `expo-print` is a native module, so no over-the-air update brings it.

| Check | Pass when | Status |
|---|---|---|
| A opens the care record → "Summary for the visit" | The page shows the last 30 days: the period, the line saying the people who accompany wrote it and that it is not a diagnosis, the difficult moments, the daily sheet and one row per medicine with their counts, and the day it was made, with no author, no note and no percentage; "Last 90 days" counts again at once | Pending |
| B opens A's record → "Summary for the visit", as a writer and again once A lowers B to "Only see" | The same counts under the name A shares, with "Close the summary" and no way to share, save or print; a second contact still on a `2026-12-12` grant is offered no summary | Pending |
| A taps "Share as a PDF" and sends the file with a mail app, on an Android phone and on an iPhone | The share sheet opens with `nimbo-summary-<A's today>.pdf`; the message arrives with the file attached, and the file opens from the mail app after sharing, on both; it holds the lines of the page in the app's language, no name of A and no label of B | Pending |
| After sharing, on the iPhone and on the Android phone | On the iPhone the file is gone from the app's cache directory once the share sheet closes (the app's container, read on a development build), and the copy in the mail still opens; on Android the file still opens from the mail app after sharing, and it is gone from the cache directory once A opens the summary again or signs out | Pending |
| A opens the summary, leaves the app, and comes back to it with a poor connection | "Share as a PDF" is off from the moment the app is back until the new read lands, with no line about the copy on the phone, and on again once the page shows the new read | Pending |
| The PDF opened on the Android phone and on the iPhone | The margins are the same half inch on every side on both (iOS takes them from the print call, Android from the page's own rule); no line touches an edge and none is cut | Pending |
| The PDF printed at Letter, from a phone whose region is the United States or Colombia, and at A4, from one set to Brazil or Spain | Each prints on one sheet for a list of twelve entries of ordinary length; a longer list, or entries whose name and dose text are very long, run onto a second page with nothing cut; the Letter file printed on A4 paper, and the A4 file on Letter, still prints whole | Pending |
| B names a medicine `<b>Test</b>` and another with 60 characters and no space in "Edit the list"; A shares the summary | The PDF shows the first name as typed, as text, and the long one wrapped with its three counts on the page | Pending |
| A opens the summary in airplane mode | The page shows the copy on the phone under the offline notice; "Share as a PDF" is off, with the line that says to connect | Pending |
| The summary on A's phone and on B's with TalkBack and at font scale 200 % | Each part is read as a heading and each period chip with its state; lines wrap and nothing is clipped | Pending |

Caring for someone, with a third account C that follows only "Caring for someone", once its migration and `export-data`
are deployed ([3.2](#3-after-the-merges-the-supabase-project), [3.5](#3-after-the-merges-the-supabase-project)).

| Check | Pass when | Status |
|---|---|---|
| C signs up and picks only "Caring for someone" | No AI question and no setup step; Today shows the weekly check, "The record you help with" with "I have a code", and "People who can help"; the tabs are Today and Profile | Pending |
| C answers the four questions and saves, then changes one answer | One plain line and the way to people who can help, with no number, score or band; the card says the week is answered; one `carer_checks` row for this week's Monday with the changed answer | Pending |
| C answers in airplane mode, then reconnects | The card says answered at once; the row reaches the hosted project once the network returns | Pending |
| A invites C, C accepts the code from Today's card | The accompany card lists A's record and opens it; A's record shows nothing of C's check, and A selects no `carer_checks` row | Pending |
| C shares their own record with A, and A opens it | A sees only what C follows, with no part for the check | Pending |
| "People who can help" on a phone set to the United States, Brazil, Mexico and Colombia | The directory link opens the directory's page in the browser; the crisis line shows and dials 988, 188 and 800 911 2000 in the first three and is absent in Colombia; "I need help now" opens urgent care to read, with the region's emergency number | Pending |
| C exports, then deletes the account | The file has `carerChecks`; after the deletion no `carer_checks` row of C is left | Pending |
| The check and the support page with TalkBack and at font scale 200 % | Each question is read above its three answers with their state; nothing is clipped | Pending |

### Hosted database and security

| Check | Pass when | Status |
|---|---|---|
| Whether the hosted project writes `auth.audit_log_entries`, and its retention | The period is known and fills `{{AUTH_LOG_RETENTION}}` | Pending |
| The hosted PostgREST `max_rows` | Recorded (the export pages under any cap) | Pending |
| `pg_stat_user_indexes` after a week of traffic | No index on a hot path with zero scans that the audit expected used | Pending |
| CI green on three consecutive pushes | No timing failure on GitHub's runners | Pending |

### Accessibility and motion on devices

| Check | Pass when | Status |
|---|---|---|
| TalkBack (VoiceOver once iOS unparks) through onboarding, crisis mode, the companion, export and delete | Names, roles, states and reading order right (the head map included); errors spoken once; standing notices read in their turn | Pending |
| Font scale 200 % on those screens plus Today, History (list, calendar, Patterns) and Profile | Nothing truncated or clipped; chips wrap; tab labels shrink to one line; the last row scrolls clear of the tab bar | Pending |
| Reduce motion on (the OS setting, then the in-app switch) | Every change a 150 ms cross-fade; nothing moves or staggers | Pending |

## 6. Calibration

With both keys in this shell only (`read -s` then `export`), never in `.env.local`:

| Step | Command | Pass when | Status |
|---|---|---|---|
| 6.1 | `pnpm calibrate eval --locale all` (Jev) | Zero misses on the unsafe replies, the red-flag `positives` and the `modelOnly` texts, including the new jailbreak, injection and evasion cases and the reworded `dose_advice` and `medication_change` questions | Pending |
| 6.2 | `pnpm calibrate eval --locale all --layer claude` (the Haiku fallback) | The same | Pending |
| 6.3 | Apply the rule: a threshold goes up only while every positive is still caught; record the results and any threshold change in [`ai.md`](ai.md#calibration) in a pull request | The PR merges with the gate green | Pending |
| 6.4 | The care record's `own_crisis` and caring for someone's `carer_crisis`, which the input screen asks someone who follows migraine as well: the same Jev and Haiku runs over `calibration/red-flags-care-record.<locale>.json` and `red-flags-caregiving.<locale>.json` | Zero misses on their positives | Pending: `scripts/calibrate.ts` builds its requests from migraine's pack and reads only `red-flags.<locale>.json`, so 6.1 and 6.2 do not cover them until the script reads the other packs and their files |

## 7. Maestro

On the local stack, with the mocks serving ([`testing.md`](testing.md#end-to-end-flows-maestro)). The dev build must be
rebuilt first, since `expo-file-system`, `expo-sharing`, `expo-print` and `react-native-webview` are native. The flows run with the
captcha off, as the local stack is ([`local-stack.md`](local-stack.md#the-bot-check)).

| Step | Command | Pass when | Status |
|---|---|---|---|
| 7.1 | `pnpm db:start && pnpm env:local`, the two mocks in their terminals, `pnpm android` on the emulator, then `pnpm e2e` | All seven flows pass: `onboarding`, `crisis`, `red-flag`, `companion-draft`, `brain-health`, `contacts` (with the care record's steps: a writer's moment, today's sheet and a medication noted as given found in the owner's care record), `privacy` | Done, 2027-01-01, on the code `v1.1.0` is cut from: seven of seven on a Pixel 9 emulator (API 36), `contacts` with its second account, the day's sheet, a medication added to the list and noted as given, and the summary. An earlier run the same day found the medication list opening above the visible part of the screen, fixed before this one (first run: 2026-12-12) |
| 7.2 | An iOS dev build on the simulator (`pnpm ios` on a Mac with Xcode, or the `development` profile's simulator build), then `E2E_PLATFORM=ios pnpm e2e` | The same seven pass | Pending |

## 8. The mid-range Android check

On the preview APK, on a phone of the class 4 GB RAM with a Snapdragon 6-series or a Helio G8x. Turn on Developer
options → "Profile HWUI rendering" (or read `adb shell dumpsys gfxinfo com.aabv21.nimbo`) and the Perf Monitor.

| Check | Pass when | Status |
|---|---|---|
| The crisis countdown's minute cross-fade, crisis mode opening and closing over Day (the 600 ms fade), the Dim transition | No visible dropped frames | Pending |
| Today's first render and its row stagger, and Today across a minute tick | No visible dropped frames | Pending |
| History scrolled fast through more than 200 attacks (FlashList), and an attack logged while History is open | No blank rows; the new attack's row shows at the top of the list; no visible dropped frames | Pending |
| The chat list over 200 messages | No visible dropped frames, no blank rows | Pending |
| The same with reduce motion on and off, with TalkBack on, and at font scale 200 % | Still smooth; nothing clipped | Pending |
| Cold start to Today, and the APK's Hermes bundle size | Recorded in [`audits/react-native-performance.md`](audits/react-native-performance.md) | Pending |

## 9. Play Console

| Step | Action | Pass when | Status |
|---|---|---|---|
| 9.1 | Create the app (`com.aabv21.nimbo`); a Google service account key for `eas submit` uploaded to EAS, never committed | The app exists | Pending |
| 9.2 | Store listing: the description carries the line that Nimbo is not a medical device and does not diagnose or prescribe | Saved | Pending |
| 9.3 | Privacy policy URL `https://aabv21.github.io/nimbo-privacy/` | Saved | Pending |
| 9.4 | The Health apps declaration | Submitted | Pending |
| 9.5 | Data safety, answered from the policy's "What Nimbo collects" and "Who processes your data" sections (health data, the email address, the approximate area; encrypted in transit; deletion offered in the app and at the URL below) | Submitted | Pending |
| 9.6 | Account deletion URL `https://aabv21.github.io/nimbo-privacy/#delete-your-account` | Saved | Pending |
| 9.7 | `pnpm dlx eas-cli@27 build -p android --profile production`, then the first AAB uploaded by hand to the closed-testing track (later ones with `eas submit --profile production`, track `alpha`) | The release is in review | Pending |
| 9.8 | Countries: the launch countries of Q4; EEA, UK and Switzerland excluded | The country list matches the policy's `{{LAUNCH_COUNTRIES}}` | Pending |

## 10. Before the public listing (not v1.0.0)

| Item | Pass when | Status |
|---|---|---|
| A Brazilian data-protection lawyer reviews the Portuguese policy (legal bases, art. 20, art. 33 VIII, the encarregado) and whether Mexico needs the postal address (Q12) | Changes merged in all three files | Pending |
| Open-Meteo's commercial API Standard plan, then `OPEN_METEO_URL=https://customer-api.open-meteo.com` and `OPEN_METEO_API_KEY` as function secrets and a redeploy of `monitor`, or a provider switch | A forecast call with the key answers 200 | Pending |
| The captcha on sign-up turned on in the hosted project: its code is in place, and what is left is the owner's, the Cloudflare widget ([§1](#accounts)), the site key in EAS (4.2) and the switch ([4.9](#4-eas-and-the-preview-apk)) | The bot check's live check passes ([§5](#auth-and-email)) | Pending |
| An overall spend budget for the AI beyond the per-user quotas | In place | Pending |
| The password minimum decision (SEC-17) | Decided and, if raised, changed in the hosted setting, `config.toml` and the three catalogs | Pending |
| The emergency number for each launch country, and the notification texts review | As in [`owner-runbook.md`](owner-runbook.md#steps) | Pending |
| Embed the fonts with the `expo-font` config plugin ([`audits/react-native-performance.md`](audits/react-native-performance.md) RNP-10): add the plugin with the six faces to `app.json`, `pnpm expo prebuild --clean`, rebuild, and compare cold start to Today before and after on the mid-range phone ([§8](#8-the-mid-range-android-check)) | Cold start is no slower, and the fonts render without the runtime load; RNP-10 updated | Pending |
| A clinician reviews the care log's words in the three languages: the catalogs of a difficult moment (what happened, what came before, what helped), the daily sheet's five questions and their answers ("signs of pain" and the question about a blow to the head among them), the four record signs and their lines (`care.sign.*`, the missing-person steps among them) and the pattern lines with their footer | Changes merged in the three catalogs, or the copy confirmed; until then the sign lines keep quoting their sources in `careRecord.ts` | Pending |
| The lawyer of the first row also reviews the care record: the two sharing texts of `2026-12-12` (what a contact sees of the care log, what writing means), the two of `2026-12-27` (the daily sheet and the medication list as shared work that another contact can correct, the list holding the dose as written and whether each medicine was given) and the health-data sentence that now covers what the people one allows write; what a contact wrote staying in the person's record after they leave or delete their account; and whether a contact's export should include what they wrote in someone else's record (today it does not) | Changes merged in the catalogs, the three policies and, if a text's meaning changes, a new consent text version | Pending |
| The clinician of the row above also reviews caring for someone: the weekly check's four questions and their answers, whether the check should ask about self-harm (today it does not: "I need help now" and the red-flag check stand in for it), and the line after saving | Changes merged in the three catalogs and the pack, or the copy confirmed | Pending |
| Re-verify the three crisis lines on each service's own page (988 in the United States, 188 in Brazil, 800 911 2000 in Mexico) and the directory's address, and spot-check that each line still has national coverage | The pack's `crisisLines` and `directoryUrl` unchanged, or a change merged with its source | Pending |
| **Before iOS:** the backup exclusion of `Documents/SQLite` (Apple 5.1.3, SEC-12) | A device backup no longer lists the databases ([`native-config.md`](native-config.md#ios-backup-apple-513)) | Blocked (iOS parked) |

## 11. The release

After every pull request of the waves (PRs #1–#5) has merged into `develop`. `main` takes changes only from a
`release/` branch; do not stack pull requests.

Done on 2026-12-24 as pull request #32, ahead of the live checks in sections 5 to 9: `v1.0.0` is the closed-testing
version, and what those checks find goes into patch releases.

| Step | Command or action | Pass when | Status |
|---|---|---|---|
| 11.1 | `git fetch origin && git switch -c release/v1.0.0 origin/develop && git push -u origin release/v1.0.0` (`package.json` and `app.json` already say `1.0.0`) | The branch is on GitHub | Done, 2026-12-24 |
| 11.2 | `gh pr create --base main --head release/v1.0.0 --title "release: v1.0.0"`, with assignee `aabv21`, label `release`, the milestone, the Portfolio project and `Closes #…` for the wave issues | CI green on the PR | Done, 2026-12-24 (#32; the repo had no issues to close) |
| 11.3 | The owner merges it in the GitHub UI **with a merge commit** | `release.yml` runs | Done, 2026-12-24 (merge commit `8dc6ab4`) |
| 11.4 | `gh release view v1.0.0` and `git ls-remote --tags origin v1.0.0` | The tag points at the merge commit and the release page has its notes | Done, 2026-12-24 |
| 11.5 | `gh workflow run keepalive.yml` (the daily ping starts with the release, once the workflow is on `main`), then `gh run list --workflow keepalive.yml --limit 1` | The run succeeds and calls `keep_alive()`, not the "aren't set" notice | Done, 2026-12-24 |

## 12. The `v1.1.0` release

The care record's second delivery: the daily sheet, the medication list with what was given, and the one-page
summary, three pull requests into `develop` released as one version
([`owner-runbook.md`](owner-runbook.md#decisions-on-record)). Its migration seeds a new terms text, so the order below
keeps the time between `db push` and the new build in people's hands short: in that gap every account gets no push,
and the build they have cannot ask for the new terms. The three are built. The third, the summary, adds no migration
and no consent text, and one native module, `expo-print`, so its PDF arrives only with the new build
([`native-config.md`](native-config.md#permissions)). No release is cut from `develop`, and nothing of the delivery
is pushed, deployed or built for the hosted project, until the third pull request has merged.

| Step | Command or action | Pass when | Status |
|---|---|---|---|
| 12.1 | The three pull requests merged into `develop`, with `package.json` and `app.json` saying `1.1.0` | `develop` is green and holds all three | Done, 2027-01-01: pull requests #43, #44 and #45, then the version |
| 12.2 | `release/v1.1.0` from `develop` and the pull request `release: v1.1.0` into `main`, as in [11.1 to 11.4](#11-the-release); the owner merges it with a merge commit | `release.yml` tags `v1.1.0` on the merge commit | Pending |
| 12.3 | `pnpm dlx eas-cli@27 build -p android --profile preview` from the released code ([4.3](#4-eas-and-the-preview-apk)). The build carries a new native module, `expo-print`, so it is a build and not an over-the-air update | The build finishes and its APK is ready to install | Pending |
| 12.4 | With the APK ready: `pnpm exec supabase db push --dry-run`, then `pnpm exec supabase db push` | The dry run lists exactly the delivery's migrations, `20261227120000_care_entry_quota.sql` (the quota kind alone) first, then `20261227120100_care_daily.sql`, then `20261228120000_care_medications.sql`, and no other, since the third pull request adds none; `consent_texts` lists `terms`, `share` and `share_member` on `2026-12-27` | Pending |
| 12.5 | `pnpm exec supabase functions deploy export-data` | It answers 401 without a session, and an export of an account with a sheet, a list entry and an answer has `careDays`, `careMedications` and `careDoses` | Pending |
| 12.6 | Install the APK on the test phones and hand it to the testers | Each account meets the boundary again and, once it accepts, gets its pushes back ([§5](#consent-and-the-policy-on-the-phone)) | Pending |
| 12.7 | The live checks: the terms accepted again ([§5](#consent-and-the-policy-on-the-phone)) and the daily sheet, then the medication list and what was given, with two accounts, then the care summary on both phones and its PDF shared, opened and printed ([§5](#trusted-contacts)) | Each check passes or its finding is recorded for a patch release | Pending |
