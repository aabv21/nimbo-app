# Owner runbook

The steps that need the owner's accounts or hardware, each with its status. Everything else in this
repo runs offline ([`testing.md`](testing.md)). [`owner-session.md`](owner-session.md) is the order to run them in for
v1.0.0, with each command and pass condition; each step below links to its section there. Statuses are as of 2026-11-28;
update a step's status and date when it changes.

**Status words:** Done, Pending (not started or not finished), Blocked (waiting on someone else).

## Decisions on record

- **The app identity is final:** display name "Nimbo", slug `nimbo-app`, scheme `nimbo`, bundle id
  and Android package `com.aabv21.nimbo`.
- **Nothing is deployed before the owner merges:** migrations, functions and builds go to a hosted
  project only from merged code.
- **Open-Meteo's free API until the public release (2026-11-27):** the free, non-commercial API serves
  development and closed testing. Before the public store listing, buy the commercial API Standard plan or
  switch provider (the step below). The provider sits behind one module, `supabase/functions/_shared/weather.ts`
  ([`architecture.md`](architecture.md#weather)), and gets only coarse coordinates.
- **A new consent text ships with its build:** publish the new build and run `db push` for the migration that seeds the
  `consent_texts` row together. Between the two, every user on the current build sees "Update Nimbo" (the companion
  answers `403 consent_required`) and, after a terms bump, gets no pushes (`monitor_targets` skips them). The upgrade
  that removes the gap is enforcing `published_at <= today`, since the RPCs accept a row dated in the future now; the
  row could then be pushed ahead of the build ([`database.md`](database.md#consent-versions)).
- **One project in the United States (2026-12-03):** `us-east-1` serves Latin America now and the United States
  later, since a project's region cannot change and a second project would double every deploy. The health-data
  consent and the policy name the country. The terms text gained "on servers in the United States" under its
  first version, `2026-12-01`, without a new one: no hosted project or build had shown that version to anyone.
- **The health-data consent names no condition (2026-12-10):** it says "what I record about my health (episodes,
  medications, habits and check-ins)" instead of "my migraine records", because the app will serve more than one
  condition. Edited under its first version, `2026-12-01`, for the same reason as above: the hosted project had no
  account and no consent. After the first one, this edit would be a new version that everyone has to accept.
- **The build with the bot check ships before the captcha is turned on (2026-12-11):** hosted Auth, once its
  "Enable CAPTCHA protection" switch is on, answers `400 captcha_failed` to every sign-up and password sign-in without
  a token, and only a build made with `EXPO_PUBLIC_TURNSTILE_SITE_KEY` sends one. So the order is fixed: the Cloudflare
  widget, the site key in EAS, the build, that build installed and signing in, and only then the switch with the
  widget's secret key. Turned on earlier, the switch locks every build without the site key out of sign-up and
  password sign-in. The secret key is pasted into the Supabase dashboard and nowhere else: never the chat, the repo, a
  commit or `.env.local` ([`owner-session.md`](owner-session.md#4-eas-and-the-preview-apk),
  [`architecture.md`](architecture.md#the-bot-check)).

## Steps

| Step | Status | Notes |
|---|---|---|
| Make the repository public and turn on the rulesets | Done, 2026-11-26 | Rulesets on `main`, `develop` and `v*` tags require Quality, Security, Actions, Database and Analyze; private vulnerability reporting is on. |
| Create the Supabase project in `us-east-1` (North Virginia) | Done, 2026-12-03 | The data is health-related, so pick the region before creating it; it cannot be moved later. Then link it, push the migrations after a merge and schedule the daily `keep_alive()` call ([`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)). |
| Create the Google OAuth clients | Pending | One web client for Supabase and the native iOS and Android clients; put the client ids in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and the web client in Supabase Auth. Until both ids are set the sign-in screens show no Google button. |
| Add the Google Sign-In config plugin | Pending | After the OAuth clients exist: add `["@react-native-google-signin/google-signin", { "iosUrlScheme": "com.googleusercontent.apps.<ios-client-id>" }]` to `app.json`'s `plugins`, with Nimbo's iOS client id reversed as the URL scheme, then `pnpm expo prebuild --clean` and a rebuild ([`native-config.md`](native-config.md)). |
| Create the EAS project | Pending | Sets `owner` and `extra.eas.projectId` in `app.json`; builds are made only from merged code, with the profiles in `eas.json` ([`owner-session.md`](owner-session.md#4-eas-and-the-preview-apk)). |
| Enroll in the Apple Developer Program | Pending | Needed for Sign in with Apple on a device and for TestFlight. |
| Match the hosted Auth password settings | Done, 2026-12-03 | After the project exists: Authentication → Providers → Email: turn on "Secure password change" (`secure_password_change = true` in `supabase/config.toml`; a session older than 24 hours then needs an emailed nonce to change the password, [`audits/security.md`](audits/security.md) SEC-16) and set the minimum password length to 8 with no character requirements, as locally. |
| Decide the password minimum | Pending (before the public listing) | 8 characters today, matching the approved copy; NIST SP 800-63B-4 asks 15 for a password that is the only factor. To raise it: the hosted setting, `minimum_password_length` in `config.toml`, and `auth.signUp.passwordHint` and `auth.signUp.error.weakPassword` in en, es and pt together; turn on the leaked-password check if the plan includes it ([`audits/security.md`](audits/security.md) SEC-17). |
| Add a recent sign-in check to account deletion | Done (Wave 6) | `delete-account` answers `401 { "error": "reauth_required" }` unless the access token's newest `amr[].timestamp` is at most 10 minutes old. An email account confirms in the delete screen with its password or an emailed code, on a second client, without signing out (Wave 7); a Google or Apple account signs out locally with an alert to sign in again, then go to Profile → Delete my account within 10 minutes; the alert says signing out clears the companion conversation on this phone and the records are kept, and the queued rows stay ([`api.md`](api.md#delete-account), [`audits/security.md`](audits/security.md) SEC-13). Google's `amr` and the stale-session deletions (password, emailed code, Google) on a device are live checks ([`owner-session.md`](owner-session.md#export-and-deletion)). |
| Exclude Nimbo's databases from iOS backup | Blocked (before the first iOS submission, [`owner-session.md`](owner-session.md#10-before-the-public-listing-not-v100)) | Apple 5.1.3: health data must not be stored in iCloud, and expo-sqlite's `Documents/SQLite` (`nimbo.db`, the kv store with the session) is backed up; Expo SDK 58 has no API to exclude it. When iOS unparks: a local Expo module that sets `NSURLIsExcludedFromBackupKey` on `Documents/SQLite` at launch, added through `app.json` and autolinking (never an edit of `ios/`), then a device backup that no longer lists the databases ([`native-config.md`](native-config.md#ios-backup-apple-513)). Android is already closed (`allowBackup: false`). |
| Review the notification texts | Pending | Before the first build that ships reminders: the notifications setup step (`onb.notif.*`), the lock-screen choice (`notif.lock.*`), the reminder's neutral line (`push.neutral`) and detail line (`reminder.detail`) and the Android channel names (`reminder.channel`, `push.channel.name`), the notification settings (`notif.denied`, `notif.unavailable`, `notif.verifying`, `notif.hours.*`, `notif.cap.value.zero`), the signal rows and Today's note (`signal.*`, `today.note.*`, `today.signals.none`, the new keys listed in the signals pull request) in `src/i18n/en.ts`, `es.ts` and `pt.ts`, the push detail bodies in `supabase/functions/_shared/pushCopy.ts`, and the iOS location prompt in `app.json` (English only for now, [`native-config.md`](native-config.md#permissions)). |
| Spot-check the emergency number for each launch country | Pending | Before launching in a country, call up its source in the emergency table ([`architecture.md`](architecture.md#red-flags-and-urgent-care)) and confirm the number still stands; a country missing from the table gets "Call your local emergency number". Bolivia, Paraguay and Nicaragua are left out on purpose. |
| Create the Anthropic API key and set a spend limit | Pending | In the Anthropic Console, a key for Nimbo only, and a monthly spend limit on its workspace: the daily quotas bound each user, but only the spend limit bounds the total ([`ai.md`](ai.md#quotas-and-cost)). Keep the key out of the repo and out of `.env.local`. |
| Create the TypeSafe API key and cap its billing | Pending | A key for Jev (`jev-latest`), which screens every companion message and reply; a billing cap if the dashboard offers one, otherwise a monthly usage check, recorded in [`audits/agent-guardrails.md`](audits/agent-guardrails.md) AG-11 ([`owner-session.md`](owner-session.md#accounts)). |
| Set the function secrets and deploy `companion` | Pending: deployed (2026-12-10), without its two keys, so it does not start yet | Only after the merge, and from an empty directory so the local mock URLs in `config.toml` are not pushed too ([`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)): `supabase secrets set ANTHROPIC_API_KEY=<key> TYPESAFE_API_KEY=<key>` on the hosted project, then deploy `companion`. Leave `ANTHROPIC_BASE_URL` and `TYPESAFE_BASE_URL` unset so the function uses the hosted APIs; the local stack points them at the mocks ([`local-stack.md`](local-stack.md#mocks)). |
| Calibrate the guards | Pending | In the live session, with both keys exported in the shell (never in `.env.local`): `pnpm calibrate eval --locale all`, then `--layer claude`. Raise a threshold only where every positive is still caught; the script changes nothing itself ([`ai.md`](ai.md#calibration), [`owner-session.md`](owner-session.md#6-calibration)). |
| Name the processors of dictated audio in the privacy policy | Done | Named in `docs/privacy-policy.md` (and `.es.md`, `.pt.md`), section “Nimbo’s AI” and the processors table: on Android without the offline language pack, dictation sends the audio to Google's speech recognizer, so Google is a processor of dictated audio; on iOS recognition stays on the device. Nimbo never stores or uploads audio itself, only the transcript as text ([`native-config.md`](native-config.md#permissions)). |
| Buy Open-Meteo's commercial API or switch the forecast provider | Pending (Wave 5, before the public store release) | The free API is non-commercial. With the API Standard plan: `supabase secrets set OPEN_METEO_URL=https://customer-api.open-meteo.com OPEN_METEO_API_KEY=<key>` on the hosted project, then redeploy the functions that read the forecast; `pressureUrl` adds the key to each request. Another provider means changing `supabase/functions/_shared/weather.ts` and its mock route only. Until then leave both unset (the free `https://api.open-meteo.com`, no key). |
| Set up Firebase and FCM for Android push | Pending (Wave 5) | After the EAS project exists: create the Firebase project for `com.aabv21.nimbo`, add `google-services.json` at the repo root and `"googleServicesFile": "./google-services.json"` under `android` in `app.json` in the same change (the file holds public identifiers and may be committed), then `pnpm expo prebuild --clean`. Upload the FCM V1 service-account key with `eas credentials` (Android → Google Service Account → FCM V1); never commit it (`.gitignore` ignores `*-firebase-adminsdk-*.json` and `service-account*.json`). Check a real token on a development build, the Android 13 prompt, and the lock screen with and without the detail opt-in ([`native-config.md`](native-config.md#permissions)). Deploy `push-claim` and `push-unregister` only after the merge. |
| Set the monitor's secrets and deploy `monitor` | Done, 2026-12-03 (redeployed 2026-12-10) | Only after the merge: make one random value with `openssl rand -hex 32` (64 characters; under 32 the monitor refuses every run, logged `misconfigured`), then `supabase secrets set MONITOR_SECRET=<value>` and, in the hosted project's SQL editor, `select vault.create_secret('<value>', 'monitor_secret')` and `select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/monitor', 'monitor_url')`; then `supabase functions deploy monitor`. Without the Vault secrets the hourly job does nothing ([`local-stack.md`](local-stack.md#the-hourly-monitor)). |
| Turn on Expo's enhanced push security (recommended before the public listing) | Pending | Without it, anyone who learns a push token can send that phone pushes through Expo ([`audits/security.md`](audits/security.md) SEC-14). If enabled for the EAS project, Expo refuses pushes without an access token: create one in the Expo dashboard and `supabase secrets set EXPO_ACCESS_TOKEN=<token>` on the hosted project after the merge; `_shared/push.ts` then sends it as `authorization`. Never commit it. |
| Name Open-Meteo and Expo in the privacy policies | Done | Both are rows of the processors table in the three policy files: Open-Meteo receives the coarse cell (one decimal, about 11 km) of users who share an area, and Expo's push service (with FCM and APNs behind it) receives each push token and the push's title, body and `{ url }`. |
| Fill the privacy policy placeholders and publish the three pages | Pending ([`owner-session.md`](owner-session.md#2-the-privacy-policy)) | `docs/privacy-policy.md`, `.es.md` and `.pt.md` carry `{{…}}` placeholders for the owner's answers (controller, encarregado, region, launch countries, provider retention, backups, inactive accounts, the email provider, the auth log and the policy URL); write the Spanish and Portuguese files' values in their language. `pnpm policy:check` lists what is left and passes only when nothing is. Then publish the pages at `POLICY_BASE_URL` (`src/account/consent.ts`), with `es/` and `pt/` paths and a `history/` page, and have a Brazilian data-protection lawyer review the Portuguese text before the public store listing: the legal bases per purpose (“Legal bases”), the automated-processing, international-transfer and encarregado wording, and whether the Spanish text needs the controller's postal address for Mexico's aviso de privacidad. |
| Include `signals` in `export-data` | Done | `export-data` exports every `signals` row of the user (kind, cause key, local date, evidence, computed and pushed times) as `signals` ([`api.md`](api.md#export-data)). |
| Paste the localized confirmation, recovery and magic link email templates and subjects into the hosted project | Pending ([`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)) | Copy `supabase/templates/confirmation.html`, `recovery.html` and `magic_link.html` and the three `subject` lines from `supabase/config.toml` as they are (the `magic_link` one without the surrounding `'''`): each branches on `.Data.locale` (English, Spanish, Portuguese) and prints the 6-digit `{{ .Token }}` the app asks for; the magic link one is the code that confirms it's the user before a deletion. Then sign up once per language and check the email and subject arrive in it ([`local-stack.md`](local-stack.md#auth-and-email)). |
| Set up Brevo's SMTP and the hosted Auth settings | Pending: the Auth settings are in place (2026-12-03); the SMTP and the email rate limit are not | Brevo's SMTP as Auth's sender (`hello.aabv21@gmail.com`), confirmations on, OTP length 6, Site URL `nimbo://`, the email rate limit ([`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)). |
| Create the Cloudflare account and the Turnstile widget | Pending | A free account, then a widget in Managed mode with the hostname `aabv21.github.io`: the bot check's page uses the policy site's address (`POLICY_BASE_URL`), so that is the hostname Cloudflare sees. The free plan has unlimited challenges, up to 20 widgets and 10 hostnames per widget. The site key is public; the secret key goes only into the Supabase dashboard ([`owner-session.md`](owner-session.md#accounts)). |
| Set the Turnstile site key in EAS | Pending | `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, plaintext, for `preview` and `production`, before the build; a build without it runs no bot check and sends no token ([`owner-session.md`](owner-session.md#4-eas-and-the-preview-apk)). |
| Turn on captcha protection in the hosted project | Pending (after the build with the site key is installed) | Authentication settings → Bot and Abuse Protection → "Enable CAPTCHA protection", provider Turnstile, with the widget's secret key. Never before the build that sends the token is out (the decision above). Then the live check: sign-up and password sign-in work on that build, and a `curl` sign-up with no token is refused ([`owner-session.md`](owner-session.md#auth-and-email)). The code is in place and inactive until this step. |
| Deploy `export-data` and `delete-account` | Done, 2026-12-03 | Only after the merge, with the other functions ([`owner-session.md`](owner-session.md#3-after-the-merges-the-supabase-project)); they need no secret of their own. |
| Have a Brazilian data-protection lawyer review the policy | Pending (before the public store listing) | The Portuguese text first: the legal bases, art. 20, art. 33 VIII, the encarregado, and Mexico's postal-address point ([`owner-session.md`](owner-session.md#10-before-the-public-listing-not-v100)). |
| Fill in the Play Console forms | Pending | The privacy policy URL, the Health apps declaration, Data safety, the account-deletion URL (`<policy>#delete-your-account`), the "not a medical device" line and the closed-testing countries ([`owner-session.md`](owner-session.md#9-play-console)). |
| Run the Maestro suite on both simulators and the mid-range Android check | Pending | `pnpm e2e` on the Android emulator, then the iOS simulator; the preview APK on a 4 GB Snapdragon 6-series or Helio G8x phone ([`owner-session.md`](owner-session.md#7-maestro), [`owner-session.md`](owner-session.md#8-the-mid-range-android-check)). |
| Open the `release: v1.0.0` pull request | Pending (after PRs #1–#5 merge) | From `release/v1.0.0` cut from `develop`, merged with a merge commit; `release.yml` tags it ([`owner-session.md`](owner-session.md#11-the-release)). |

## Granting premium

No feature is premium yet; this is the mechanism. Run these on your machine against the project you mean to change.
The script needs the project's service-role key and URL in the shell (it refuses to run without the key, and never sends
a request in that case); without them it reads the local stack's values from `.env.local`.

```sh
export EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
pnpm premium grant person@example.com --note "beta tester" --until 2027-01-01
pnpm premium revoke person@example.com
```

`--note` and `--until` (a date, not in the past) are optional; without `--until` the grant has no end. `--until` ends at 23:59:59 UTC of that date: on UTC-3, `--until 2027-01-01` ends at 20:59 local time on 1 January. A grant without `--note` keeps the stored note; only the dashboard can clear it. The script prints the target host first, so check it before trusting the result. Each run prints the
entitlement row before and after as JSON. Revoking leaves any purchase untouched. The same change can be made by editing the
`granted` columns of the user's row in the dashboard's table editor.

The user can read their own entitlement row, `granted_note` included, so never put a private remark in the note.

## Live checks deferred until those steps are done

Every check that needs a hosted project, a live account or a device, from every wave, is listed with its pass
condition in [`owner-session.md`](owner-session.md#5-live-checks), grouped by what it needs. The offline suites cover the
logic around each ([`testing.md`](testing.md)).
