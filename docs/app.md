# The app: modules under `src/`

What each client module does and how the pieces fit. The flow and the reasons are in
[`architecture.md`](architecture.md); the schema the app calls is in [`database.md`](database.md);
the tests for each module are in [`testing.md`](testing.md).

## Routes (`src/app/`)

Expo Router routes: every file is a screen and `_layout.tsx` files define navigators. Non-route code
(components, hooks, helpers) stays outside `src/app/`.

- `_layout.tsx`: loads the fonts, nests `AuthProvider`, `SyncProvider`, `I18nProvider`, `ThemeProvider` and
  `FollowedProvider`, and guards the route groups with `Stack.Protected` from `nextRoute`; while the answer is `/loading` it
  shows a loading view instead (Try again and Sign out once signed in). Every root screen goes through one helper that
  also guards it with `routeAllowed`, so a screen the condition's modules do not open renders a replace to the landing
  route instead of itself ([Condition pack and what is followed](#condition-pack-and-what-is-followed-srccondition)). It mounts `ReminderSync` only while something followed has the cabinet and `PushSync` only while something followed has the signals, and `CaptchaHost` after the screens, so the card of a bot check that needs a tap is drawn over them ([Auth](#auth-srcauth)). `index.tsx` forwards the landing route to the allowed screen.
- `(auth)/`: `intro` (the three value screens a signed-out phone opens on once; every way out marks it seen),
  `sign-in`, `sign-up`, `confirm-email` (the 6-digit code, with resend) and `reset`.
- `welcome/`: `boundary` (adult confirmation, the not-a-medical-device boundary and, apart under its own header, the
  health-data consent; the policy link; `accept_terms` with this build's version and the UI language; a line saying the
  terms changed when a version is already stored, and then also an emergency call row, since no other screen opens until
  the newer terms are accepted), `follow` (what to follow, asked once after the terms: one row per registered
  condition through `ConditionChoices`, the account's own ticked, and Continue, disabled with nothing chosen, saving the
  choice through `useFollowing`; the gate moves on when the saved choice comes back with the server's stamp, and a
  failed save shows an error and leaves the choice unmade) and `ai-consent` (the processors, the US transfer, the policy's AI
  section; `set_ai_consent` with the version and language; the "updated" line when a version is already stored), each
  registered only while it is the one due (the boundary also again for a newer terms text), then, together, the setup steps the followed modules bring (`setupSteps`; migraine brings the five below, brain health, the care record and caring for someone none):
  `triggers` (pack trigger chips, `knownTriggers` in the order picked), `priority` (one of four, orders Today),
  `medications` (rows and Add, through the cabinet form), `notifications` (where a push travels, the lock-screen choice, the
  permission, and the hours and daily cap shown read-only) and `location` (an optional rough area). `useSetupStep` (`src/onboarding/`) gives each one its progress and its way on; the last one due finishes onboarding through the outbox's `complete_onboarding`. No
  back gesture; a failed save keeps the user on the step with the error.
- `(tabs)/`: `today`, `companion`, `history`, `profile` behind a headless tab shell with the floating
  bar. The tab list comes from `visibleTabs`, so Companion has no trigger when the AI is off or the condition does not
  declare the companion, History none without the episodes module, and the shell renders nothing for a route without a trigger. While a newer AI text awaits an answer, `companion` shows a prompt to answer it instead of the chat, Today's AI card
  says the AI is paused with the same button, and Profile keeps the switch on (so turning it off still withdraws) with a
  paused notice.
  `profile` holds language, appearance, reduce motion, the period question's opt-in (`trackPeriod`), the
  medicine cabinet row, "What I follow" (`FollowSetting`), "About me" (`FamilyHistory`), the notification settings with the
  lock-screen detail, the AI switch (turning it on shows what is sent, the US transfer and the policy link; for someone who
  never answered the AI question, because they followed nothing with the companion at setup, it shows all the consent
  screen says, what is never sent included), "Your data" ("What I know about you", "Trusted contacts", "Export my data"
  and the privacy policy, opened in the browser in the UI language), sign-out, which asks first while
  `useSyncState()` counts records not uploaded (pending or failed) and says they stay on this phone, and, set apart at
  the end in the danger colour, "Delete my account". The cabinet row shows only where the `cabinet` route opens, the
  period switch only with the check-in module, the notification settings only with the signals or the cabinet, and the
  AI switch and "What I know about you" only for a condition with the companion module
  ([Profile](#profile-srcprofile)). The "Trusted contacts" row (`profile-contacts`) shows for everyone. The screen
  holds its scroll view's ref: when "What I follow" opens its "Turn off …" confirmation, Profile scrolls it into
  view, since it opens under the choices, often below the fold and behind the tab bar; with reduced motion the
  scroll jumps instead of animating.
- `urgent-care.tsx`: the urgent-care screen for a red-flag hit, which also opens to read, with no hit, from the habits
  week ([Red flags](#red-flags-srcredflags-srcappurgent-caretsx)), registered with
  the tabs as a full-screen modal with no animation and no swipe to dismiss.
- `crisis.tsx`: crisis mode for the attack in `?id=` ([Attacks and crisis mode](#attacks-and-crisis-mode-srcepisodes-srccrisis-srcappcrisistsx)),
  registered with the tabs as a transparent modal with no native animation. The root layout also mounts
  the long-attack watch while the tabs are the allowed target.
- `memory.tsx`: "What I know about you", the agent's notes ([Agent notes](#agent-notes-srcmemory-srcappmemorytsx)),
  registered with the tabs and owned by the companion module, so it opens only for a condition that declares the
  companion. The root layout also mounts the language sync (`useLanguageSync`) while the tabs are the
  allowed target, keyed by account.
- `evidence.tsx`: "What the evidence says" ([Habits and the evidence page](#habits-and-the-evidence-page-srchabits-srcappevidencetsx)),
  registered with the tabs and owned by the habits module, so it opens only for someone who follows a condition that
  declares it.
- `care-log.tsx`: "Care record", the person's daily sheets, what was noted for each medicine and their difficult moments ([Care log](#care-log-srccare-srcappcare-logtsx)),
  registered with the tabs and owned by the `carelog` module, so it opens only for someone who follows the care record.
- `care-medications.tsx`: "Medication list", the care record's own list, which the person keeps there
  ([Care log](#care-log-srccare-srcappcare-logtsx)); registered and owned the same way, and opened from the care
  record page.
- `care-summary.tsx`: "Care summary", the counts of the last 30 or 90 days on one page, which the person can share as
  a PDF ([Care log](#care-log-srccare-srcappcare-logtsx)); registered and owned the same way, and opened from the
  care record page.
- `carer-check.tsx` and `support.tsx`: the caregiver's weekly check and "People who can help"
  ([Caring for someone](#caring-for-someone-srcstrain-srcappcarer-checktsx-srcappsupporttsx)), registered with the
  tabs and owned by the `strain` module, so they open only for someone who follows caring for someone.
- `ai-consent.tsx`: the AI consent screen again, registered only while an onboarded user's AI answer predates this
  build's text (its own `Stack.Protected`), opened from the paused prompts on the Companion tab, Today and Profile; no
  setup progress, and an answer leaves for the chat (yes) or Today (no) before the patch unregisters the route.
- `contacts.tsx` and `shared.tsx`: "Trusted contacts" and a record someone shares with the user
  (`/shared?id=<grant id>`, the grant's id being all the route carries), registered with the tabs through the root
  layout's helper and, like the data rights, owned by no manifest row, so they open whatever is followed
  ([Trusted contacts](#trusted-contacts-srccontacts-srcappcontactstsx-srcappsharedtsx)).
- `export.tsx` and `delete-account.tsx`: "Export my data" and "Delete my account", registered with the tabs
  ([Account deletion on the phone](#account-deletion-on-the-phone)). The export screen writes the file, then offers the
  share sheet; the deletion screen lists what goes, links to the export, and keeps its one filled button, the danger one,
  disabled until "I understand this can’t be undone" is ticked. After a `verify` answer it shows the confirm-it's-you
  fields (`ReverifyFields`) under the box, and the same button confirms and deletes.
- `checkin.tsx`: the full daily check-in, a transparent modal that draws its own sheet; `cabinet/`: the medicine
  cabinet list and form, also registered during the medications setup step; `episode/`: an attack's detail and
  its editor. Each is described in its section below.
- `src/__tests__/` holds the tests that span routes.

## Account (`src/account/`)

- `consent.ts`: the consent text versions this build shows (`TERMS_VERSION`, `AI_CONSENT_VERSION`, and for sharing a
  record `SHARE_VERSION`, the owner's at an invitation and when they set what a contact can do, and
  `SHARE_MEMBER_VERSION`, the contact's at an acceptance and when they agree to write, both `2026-12-27`, the texts
  that name the daily sheet, each a row of `consent_texts`), `SHARE_PARTS` (the share text each part of a shared
  record came with, `moments` from `2026-12-12` and `daily` from `2026-12-27`, the phone's copy of
  `private.part_since`), `policyUrl(locale, section?)` (the published privacy policy per language, with an optional anchor)
  and the re-consent checks, `needsTermsConsent` and `needsAiReconsent`, plus `aiActive`: the AI is on and answered to
  this build's text, which Today, crisis mode, dictation and the Companion tab check instead of `aiEnabled`
  ([The consent model](architecture.md#the-consent-model)). Pure, with type-only imports.
- `accountClient.ts`: `exportData()` calls `export-data` with the phone's `localDate` (the day its `export` unit counts on)
  and accepts only a `schemaVersion: 1` document, returned as
  indented JSON text; `deleteAccount(client, verified?)` calls `delete-account` with the session's token, or with
  `verified`'s fresh one after the user confirmed it's them; `verifyAccount(userId)` asks
  Auth about that token only; `exportFileName()` is `nimbo-data-YYYY-MM-DD.json` (the phone's day). Failures are
  `network` or `unknown`, plus `reauth` for a deletion and for an export's 401, `over_quota` for an export's 429 (shown as
  `export.error.limit`), and for a deletion's `401 reauth_required` (read from the error body, with no Auth call)
  `verify` when the stored session's user can confirm in place (`canVerifyInPlace`: `email` among its providers, and an
  email), else `recent_sign_in`, which `usePrivacyActions` shows as an alert and follows with a local sign-out
  (`signOutIfStill`); with `verified` given it is always `recent_sign_in`, so the user is never asked in a loop. None
  throws ([API](api.md#export-data)).
- `deletionMarker.ts`, `deletionFlow.ts`, `forgetAccount.ts`, `deviceFiles.ts`, `usePrivacyActions.ts`, and
  `useReverify.ts` with `ReverifyFields.tsx` (the confirm-it's-you form): the deletion on the phone, below.
  `deviceFiles.ts` also holds the cleanup of the two files with health data an account leaves in the cache directory:
  `removeSummaries()` removes every `nimbo-summary-*.pdf` there and every PDF the printer left in its own folder of
  the cache (`Print`), since the Android module names its file before the page is rendered and leaves it when
  rendering fails, and only the summary prints; no other folder is touched. The summary's route and `shareSummary`
  call it ([Care log](#care-log-srccare-srcappcare-logtsx)). `removeExports()` removes every `nimbo-data-*.json` and
  then calls `removeSummaries()`: at sign-out, at deletion and before a new export is written.

### Account deletion on the phone

"Delete my account" runs `runDeletion(userId, outbox, verified?)`, once per user at a time (a second tap answers `busy`):

1. It writes the kv marker `account.deleting.<userId>` (`deleting:<ms>`) before anything else, so a lost answer is
   never forgotten, then pauses the user's outbox (`SyncProvider`'s `outboxFor(userId)`) and calls `deleteAccount`.
2. **Deleted** (a 200 `deleted`, or a 401 for a token Auth answers `user_not_found` to): `clearOutbox`, then
   `signOutLocally` (local scope; when supabase-js can't finish, the stored session is cleared and the sign-out retried)
   only while the stored session is still that user's, then `forgetAccountOnDevice`: `refuseUserKeys` first, then
   `forgetUserRows` (every mirror, chat and outbox row of the user, queued or not) and every kv key with the id as a dot
   segment (the profile cache, push settings, notes, quotas, the long-attack and over-question flags, the marker).
   Then `forgetDeviceFiles` removes the export files, any care summary PDF and the reminders, and the outbox is
   unpaused without a run.
   The gate then shows the signed-out screens.
3. **Verify** (the function's `401 reauth_required` for a sign-in older than 10 minutes, [`api.md`](api.md#delete-account),
   on an email account): the server refused, so no deletion is running; the marker is cleared at once and the outbox
   resumes with a run, nothing is signed out and nothing is forgotten (the chat stays). The screen asks for the password
   (`useReverify`; "Email me a code instead" sends a 6-digit code with `signInWithOtp`, `shouldCreateUser: false`, the
   `magic_link` template, and "Use my password instead" goes back). "We sent a code" shows only once a send succeeded;
   a code goes out at most once a minute (`VERIFY_RESEND_COOLDOWN_S`, also after Auth's rate-limit refusal), with the time
   left on the resend link; the button needs a password or all six digits, and reads "Checking…" while only the password
   or code is checked. A `verify` answer for an account with no email in `AuthProvider` takes the reauth path instead
   (its alert and a sign-out). The sign-in runs on `createVerifyClient()`, a second client that keeps its session in memory
   only, so the stored session, the auth events and `SyncProvider`'s sign-out cleanup are never touched; a session for
   another user id is refused before any call. The fresh session goes to `runDeletion(userId, outbox, verified)`, which
   starts again from step 1 with that token. A wrong password or code shows in the field, cleared, and keeps the form; a
   failed retry keeps the form with its message. The second client is never signed out: its refresh token lived only in
   memory, and a deletion removes its session.
4. **Reauth** (no session, or a 401 Auth does not explain as deleted): the marker becomes `reauth`, the data stays, the
   phone signs out and an alert asks the user to sign in again and retry. **Recent sign-in** (`recent_sign_in`, the
   same `401 reauth_required` for a Google or Apple account, or for a verified retry, which should not happen) takes the
   same path with its own alert, which names Profile → Delete my account and the 10-minute window; the app does not
   reopen the delete screen itself. In both, the queued rows stay (the outbox is never cleared): on the next sign-in
   `confirmPendingDeletion` finds the account and the `reauth` marker, clears the marker at once and sends them. The
   sign-out is an ordinary one, so `SyncProvider`'s cleanup runs: the companion chat kept on the phone
   (`chat_messages`), the agent's notes cache, today's pressure row, the debriefs marked done, the export file and a
   care summary's PDF go,
   and the push token is unregistered; the mirror rows the server already holds go too and come back with the next
   pull. Kept: the unsent outbox rows with their mirror rows, and the cached profile while something is queued. The
   recent-sign-in alert says the conversation on this phone is cleared.
5. **Network or unknown**: the server may have finished, so the marker stays `deleting`, nothing is forgotten, and the
   screen shows the message.

While any marker is there, `SyncProvider`'s cycle sends and pulls nothing: it runs `confirmPendingDeletion` instead
(launch, sign-in, resume, reconnect), which only verifies. `gone` finishes step 2; `exists` past
`DELETION_SETTLE_MS` (10 minutes after the marker) clears it and runs the outbox again; anything else waits. A marker
time that can't be trusted is stamped anew, so the window starts over. On every sign-out and account change,
`AuthProvider` runs `forgetInterruptedDeletions`, which forgets every other account still marked `deleting`; a sign-in
lifts the refusal for that account (`allowUserKeys`), since a session proves it still exists.

The refusal (`kvSet` stores nothing for a key with a refused id as a segment) lives in memory for the process, enough
since a deleted account can't sign in again; `pullAll` checks it too, so a pull that lands after the purge writes
nothing back. Every kv key an account owns carries its id as a segment, so at launch `SyncProvider` also runs
`sweepOrphanKeys`: the keys of every account but the signed-in one with nothing queued go, owner read as the key's
first UUID-shaped segment (device-wide keys have none; a key from before ids were added, such as
`redflag.long.<episodeId>`, goes the same way). The export file lives only in the cache directory: replaced by the
next export, removed at every sign-out and at deletion, and its name and content are never logged or put in a route.
The care summary's PDF lives there too and goes at the same two moments, and earlier: on an iPhone when the share
sheet closes, on Android when the summary is opened again or the next one is made
([Care log](#care-log-srccare-srcappcare-logtsx)).
The chat stays on the phone and is not in the export.

## Auth (`src/auth/`)

- `AuthProvider.tsx`: the session status, user id, email and the profile. Starts from the stored
  session and cached profile, listens to Supabase auth events, reads the profile, and is the only
  writer of the profile cache. `useAuth()` exposes `refreshProfile` and `patchProfile`.
- `currentUser.ts`: `currentUserId()`, the account `AuthProvider` last reported, for work that settles after its screen
  has gone (a late companion answer checks it is still for the signed-in user). It is seeded from the stored session
  when the provider mounts, so a cold start does not read null until the first auth event.
- `gate.ts`: `nextRoute`, the pure gate, re-consent and the choice of what to follow included.
- `authService.ts` re-exports the whole auth surface; `emailAuth.ts` (sign up, sign in, code confirm,
  resend, reset, sign out, and `signOutLocally` for after a deletion) has no native imports so the integration tests can load it;
  `socialAuth.ts` (Apple and Google ID-token sign-in, with `nonce.ts`) is the native part. The four calls hosted Auth
  guards with a captcha, `signUpWithEmail`, `signInWithEmail`, `resendSignUpCode` and `requestPasswordReset`, first get a
  token from their `captcha` parameter (`requestCaptcha` unless a test passes its own) and answer `auth.error.captcha`
  without sending anything when the check fails. Confirming a code, the new password after a reset, sign-out and the
  ID-token sign-in ask for none ([The bot check](architecture.md#the-bot-check)).
- `captcha.ts`: the app's side of the bot check, with no React and no native import, so `emailAuth.ts` still loads under
  plain Node. `captchaSiteKey()` is the only reader of `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (public, not a secret); unset or
  blank, the check is off, as on the local stack. `requestCaptcha()` answers `{ ok: true, token }` with a fresh token from
  the mounted host (`setCaptchaHost`), `{ ok: true, token: undefined }` when the check is off, and `{ ok: false }` with a
  site key and no host, or a host that throws: a guarded call never goes out without its token. `captchaOption(token)` is
  the `captchaToken` option, or nothing at all when the check is off, so the request is the one sent before the check
  existed.
- `captchaPage.ts`: the HTML page the check's WebView shows, Cloudflare's Turnstile widget and nothing else. The widget is
  rendered explicitly with `appearance: 'interaction-only'` (out of sight unless Cloudflare asks for a tap) and with no
  retry and no refresh, so one request gets one answer; the site key, theme and language are embedded as JSON with `<`
  escaped. The page reports `token`, `interactive`, `passive` or `failed` (error, expired, timeout, unsupported, or the
  script not loading) through `postMessage` and receives nothing the person typed. `parseCaptchaMessage` accepts only
  those shapes, with a token of at most 2048 characters, and `captchaNavigationAllowed` lets the page load only itself,
  blank frames and `https://challenges.cloudflare.com/`.
- `CaptchaHost.tsx`: mounted once in the root layout. With a site key it registers itself as the host, and a
  `react-native-webview` exists only while a call waits, a new page for every check since a token is spent by the call
  that carries it. Until Cloudflare asks for a tap it is invisible, takes no touch and is hidden from the screen reader;
  then a card shows the widget under "One quick check", with Cancel. The check fails on Cancel, on Android's back button
  while the card shows, on a page that reports a failure or fails to load, after 30 seconds (`CAPTCHA_TIMEOUT_MS`) with
  nothing on screen (while the card shows, Turnstile's own timeout ends it), and when the host unmounts; a second check
  while one waits fails at once, since the buttons that ask are disabled while they wait. The page's base URL is the
  policy site's (`POLICY_BASE_URL`), so the widget runs on the hostname `aabv21.github.io`, which the Turnstile widget
  must list. A top-frame navigation goes through `captchaNavigationAllowed`; Cloudflare's own inner frames load freely.
- `reverify.ts`: confirming it's the user before a deletion, on a second client (`createVerifyClient`):
  `canVerifyInPlace`, `verifyPassword`, `sendVerifyCode` and `verifyCode`, each answering a session only for the same
  user id ([Account deletion on the phone](#account-deletion-on-the-phone)). `verifyPassword` and `sendVerifyCode` get a
  captcha token first, like the calls in `emailAuth.ts`; `verifyCode` needs none.
- `errors.ts` maps Supabase auth errors to message keys, `auth.error.captcha` for the server's `captcha_failed` included
  (a token spent, expired, or missing from a build without the check); `validation.ts` checks input before a
  request; `useSignOut.ts` signs out even when offline; `SocialButtons.tsx` is the provider buttons: Google
  only when the build has its client ids, Apple only on iPhone.

## Profile (`src/profile/`)

- `profileRepository.ts`: reads and updates the profile (snake_case to `Profile`, with a theme or
  language newer than the build read as Automatic or the phone's language) and calls the two consent
  RPCs with this build's version and the caller's locale (`acceptTerms(locale)`, `setAiConsent(enabled, locale)`); it never touches the cache itself. It also defines the cache format, `readCachedProfileSync`
  and `writeCachedProfile` (key `profile.<userId>`), which only `AuthProvider` calls. Calls return a
  `RequestResult`. The profile carries `following`, `followingChosenAt` (set by the server at the first choice, null
  until the choice screen is answered) and `familyHistory` (the family answers by a condition's `familyKey`, each
  `yes`, `no` or `unsure`); `following` and `familyHistory` are editable through `updateProfile`. A profile cached
  before the choice and the family question existed reads as not chosen and not answered, and a family answer this
  build cannot read is left out rather than refusing the profile.
- `useProfileChange.ts`: applies a preference at once, saves it, and puts it back on failure; an older
  answer never undoes a newer value.
- `useTimezoneSync.ts`: keeps the profile's time zone on the phone's; a zone the server refuses (`22023`, not an IANA name) is not sent again until the device zone changes.
- `useLanguageSync.ts`: keeps `profile.language` on the language the phone shows, on mount and on resume, with one save
  in flight at a time; on a device with no stored language preference it first adopts the profile's language, once
  ([Design decisions](architecture.md#design-decisions)).
- `useFollowing.ts`: `useFollowing()` gives what the account follows and `save(selected, also?)`, the one writer of
  `following` on the phone. `nextFollowing` keeps the selected ids in the registry's order and every id this build does
  not know as it was, so a newer build's choice survives. `save` writes through `updateProfile` (`also` carries what
  must change in the same write, the approximate area), then patches `following` and the server's `followingChosenAt`
  into the profile; it resolves false, with `failed` set, when nothing was saved.
- `ConditionChoices.tsx`: one checkbox row per id in `CONDITION_IDS`, with the condition's name and what following it
  gives (`condition.name.<id>`, `condition.about.<id>`; the Maestro ids `follow-<id>`). The choice screen and Profile
  share it, and the caller decides whether a tap stands.
- `FollowSetting.tsx`: Profile's "What I follow". At least one condition stays on (`profile.follow.one`). Adding one, or
  turning off one that brings no reminders, warnings or AI, saves at once. Turning off a condition with the cabinet,
  the signals or the companion first shows what stops, and is blocked while an attack of that condition is open
  (`profile.follow.blocked`). Confirming withdraws the AI consent first (`setAiConsent(false, …)`, only when the AI is
  on), then makes one write that removes the condition and, when it had the signals, erases the approximate area; the
  reminders go when the root layout unmounts `ReminderSync`. A failed withdrawal changes nothing
  (`profile.follow.off.failed`), and a failed write leaves the condition on, with the AI already off when it was
  withdrawn (`profile.follow.off.partial`). The records are kept. The confirmation (`profile-follow-off`) reports its
  offset inside the component through the optional `onConfirmShown` once it is laid out, and Profile adds the
  section's own offset to scroll it into view.
- `AreaSetting.tsx`: the approximate area again, in Profile's notification section and only with the signals
  followed. "Use my area now" reads one coarse fix (`captureCoarseLocation`) and saves it; "Erase my area" writes none
  without asking for the location. The area is never read back, so the notice says what was just done, and with no
  permission or no fix nothing is written. It is the only way to give the area after setup, and so after a condition
  that used it was turned off and on.
- `FamilyHistory.tsx`: Profile's "About me". One optional question per followed condition that has a `familyKey`
  (`family.q.<key>`), answered yes, no or "I don't know" and saved through Profile's own `useProfileChange`, with
  "Clear my answer" once answered. It renders nothing when no followed condition asks, and Profile then shows no
  "About me" section. No calculation, card or warning
  reads the answers, and they are never sent to the companion
  ([`architecture.md`](architecture.md#habits-and-the-evidence-page)).
- `tabs.ts`: `visibleTabs(profile, pack)`, the tabs for the AI answer and the pack in view: the AI off drops
  Companion, then `tabsFor` drops each tab whose module the condition leaves out.
- `NotificationSettings.tsx`: Profile → Notifications. While the permission isn't granted, "Allow notifications"
  (`registerPush`; once only Settings can change it, the button opens Settings) and, after a refusal, `notif.denied`;
  once granted, `notif.unavailable` when this build gets no token and `notif.verifying` while a claim is in progress. Then the hours (two time fields, start and end; on iOS the spinner saves when it closes, with Done, the field again or
  leaving the screen, not on every turn of the wheel;
  equal times show `notif.hours.empty`, since that window sends nothing), the daily cap (0, 1 or 2: the only way to
  turn the signal pushes off) and the lock-screen detail switch, each saved through `useProfileChange`.

## Push (`src/push/`)

The phone's side of the signal pushes; the server's tables and functions are in [`database.md`](database.md#push-tokens)
and [`api.md`](api.md#push-claim).

- `pushStore.ts`: kv `push.<userId>` = `{ token }` (the token this phone registered for the account), and the
  device-wide `push.deviceSecret` (256 random bits, made once, which proves the phone to the server),
  `push.pendingUnregister` (`{ token, userId }` entries a sign-out still has to unregister; an older build's bare token,
  with no account, is dropped) and `push.pendingClaim` (one reclaim in flight, with its nonce and last start time).
  The device-wide keys are not `<name>.<id>`, so forgetting an account keeps them. It also holds the last registration's
  outcome in memory for Profile.
- `signalChannel.ts`: the Android channel `signals` ([`native-config.md`](native-config.md#permissions)).
- `pushRegistration.ts`: `registerPush` creates the channel, asks only while the system still can, gets the Expo push
  token for the EAS project and calls `register_push_token` with the device secret. It answers `saved`, `denied`,
  `unavailable` (no project id, or no FCM/APNs on this build), `verifying` (another account holds the token, so a
  `push-claim` started, or one is already pending for this account and token) or `failed`, and never throws.
  Registrations and claim resumes run one at a time, so onboarding's "Allow" and Today's syncs can't both start a claim.
  `forgetPushToken` deletes the row with the live session; sign-out runs it first, waiting at most 2 s
  (`FORGET_PUSH_WAIT_MS` in `src/auth/useSignOut.ts`), so a shared phone stops getting the account's pushes at once.
  `forgetPushTokenLater` (the sign-out cleanup, the fallback) moves the account's token to the pending list, and
  `flushPendingUnregister` sends each entry to `push-unregister` with its account and the device secret, keeping the
  ones that fail. `resumePushClaim` asks for a new code only 10 minutes after the last start (`CLAIM_RESTART_MS`), and
  always with the claim's own nonce, since the server may keep the earlier start; `confirmPushClaim` confirms a code only
  with that nonce.
- `PushSync.tsx`: mounted for an onboarded user who follows something with the signals; flushes the pending list, then registers when the permission is already
  granted (it never asks).
- `PushClaimSync.tsx`: resumes a pending claim and confirms it when its data-only code push arrives (foreground only).
- `PushTapSync.tsx`: a tap on a push opens Today when `data.url` is `/today`, and nothing otherwise.

The onboarding notifications step calls `registerPush` after a granted "Allow notifications", and the sign-out cleanup in
`SyncProvider` calls `forgetPushTokenLater` then `flushPendingUnregister`.

## Languages (`src/i18n/`)

`en.ts` is the source catalog; `es.ts` and `pt.ts` must have the same keys. `resolveLocale` takes the
first supported primary language (`pt-PT` counts as `pt`) and falls back to `en`. `I18nProvider` keeps
the stored language preference (`system`, `en`, `es` or `pt`, kv `locale-preference`, device-wide), and
`hasStoredPreference()` says whether this device has one yet; `deviceLocale()` is the phone's language as resolved; `useI18n()` gives `t(key, params)` and
`tp(key, count, params)`. `translate.ts` holds the catalogs and the lookup. `plural.ts` picks a counted
message's `.one`, `.many` or `.other` form by CLDR's rules for the three languages (written out, as
Hermes has no `Intl.PluralRules`), falling back to `.other`, and fills `{n}` with the count.
`format.ts` gives `formatClock` (12-hour in English, 24-hour otherwise), `formatDuration` ("5 h 20 min",
"3 d 2 h") and `parseClock` for typed times.

## Shared UI (`src/ui/`)

- `theme.ts`: the Day, Dark and Dim tokens (colours, type, space, radii) and the tones derived from
  them; `resolveTheme.ts`: preference, phone scheme and crisis mode to a theme; `ThemeProvider.tsx` and
  `themeContext.ts` provide it (`useTheme`, `useTones`); `color.ts` and `contrast.ts` are the colour
  maths and WCAG contrast the theme and contrast tests use (every pair a component paints is pinned in
  `__tests__/contrast.test.ts`; a disabled control's label is the `disabledInk` tone, a step lighter in Dim).
- `useAnnouncement.ts`: speaks a message on iOS when it appears, since VoiceOver has no live regions (TalkBack reads
  the live region); `Notice` (unless `announce={false}`, for a standing status already there when its screen opens) and `TextField`'s error use it, and `AlertText.tsx` is the inline error that does both
  ([`audits/accessibility.md`](audits/accessibility.md)).
- `motion.ts`: motion tokens per theme and reduce-motion setting, `useMotion()`, easings and springs,
  `entrance(motion, dy, delay)` (a rise, or the reduced fade) and `crossFade(motion)` (a value changing in place);
  `usePressFeedback.ts`: press feedback; `useAccessibilityFlag.ts`: reduce motion and reduce transparency.
- Keyboard: Android draws edge to edge, so the window no longer shrinks for the keyboard. `react-native-keyboard-controller`'s
  `KeyboardProvider` wraps the root layout; `Screen` scrolls with its `KeyboardAwareScrollView`, which keeps a focused field
  above the keyboard, and so does crisis mode's form. A screen whose field sits outside a scroll (the companion's composer,
  account deletion's dock) uses its `KeyboardAvoidingView` with `behavior="padding"` on both platforms.
- Components: `Screen` (a scrolling one lays a theme-coloured band under the transparent status bar, so content
  never scrolls under the clock), `DockedScreen` (a scrolling screen with its actions docked at the bottom, outside the
  scroll, so they stay in the thumb zone at every text size; Today and the onboarding steps use it; `scrollRef` lets
  a screen scroll to one of its parts), `Button`,
  `TextField`, `TextLink` (`role="link"` when it opens a web page), `Notice` (`info`, `warning` or `danger`), `ChoiceGroup`, `SwitchRow`, `CheckRow`, `CodeBoxes`, `BackButton`, `TabBar`
  (the floating Liquid Glass bar; its labels grow to 1.5× and shrink to fit one line, and `useTabBarInset()` reads its measured height) and `TabScene` (a tab's entrance when it gains focus). Components read
  colours only from `useTheme()` and durations only from `useMotion()`. `Button` and `SwitchRow` pass an optional
  `testID` through for the Maestro flows, and a `ChoiceGroup` choice can carry one.
- `useSheetMotion.ts`: the motion of a bottom sheet that draws its own scrim (the check-in and History's filters):
  a spring slide in Day, a fade with an 8 pt rise in Dim, a cross-fade with reduced motion.
- `Button`, `TextLink`, `CheckRow`, `CodeBoxes` and `BackButton` take an optional `testID`: a stable English id
  for the Maestro flows, never copy ([`testing.md`](testing.md#end-to-end-flows-maestro)).

## Library (`src/lib/`)

- `supabase.ts`: the one client, with a SQLite-backed session store, a request timeout, and
  foreground-only token refresh; `readStoredSession` and `clearPersistedAuth` read and clear it.
- `kv.ts`: the only caller of the on-device key-value store, with `kvKeys()` and the post-deletion guard
  (`refuseUserKeys`, `allowUserKeys`, `kvUserRefused`); `storedSession.ts` parses the persisted
  session; `guards.ts` re-exports the functions' `isRecord` and `UUID`; `fetchWithTimeout.ts`; `requestResult.ts` (the
  `network`, `invalid` and `unknown` kinds); `functionResponse.ts` (an Edge Function's error answer read by its shape,
  since the phone's expo/fetch response is never `instanceof Response`);
  `useOnResume.ts` (a retry hook for foreground and network return, told which it is); `useOncePerFocus.ts` (a press
  that opens another screen runs once until this screen is focused again, so a double tap never pushes twice, used by
  Today's dock and the check-in card); `localDate.ts` (the phone's
  calendar day, a check-in's `local_date`, and `deviceTimeZone()`, the one place the app reads the device's zone); `database.types.ts` is generated by `pnpm db:types`: do not edit it.

### Local store, outbox and sync (`src/lib/local/`, `src/lib/outbox/`, `src/lib/sync/`)

Health data is local-first: a screen writes the phone's copy and queues the RPC call in one SQLite
transaction, shows the change at once, and the outbox sends it when it can.

- `local/db.ts`: `localDb()` opens `nimbo.db` on first use and migrates it by `PRAGMA user_version`, now 5: version 1
  (`SCHEMA_V1`) creates the mirror tables `episodes`, `medications`, `doses` and `checkins`, with the server's columns
  (arrays as JSON text, booleans as 0 or 1), each row with its `user_id` and a `dirty` flag, and the `outbox`; version 2
  (`SCHEMA_V2`) adds the debrief columns (`episodes.helped`, `did_not_help` as JSON text defaulting to `'[]'`,
  `debriefed_at`, and `doses.helped` as 0, 1 or null) and the `chat_messages` table; version 3 adds
  `chat_messages.input` (`text` or `voice`, `text` for older rows); version 4 (`SCHEMA_V4`) creates the mirror table
  `habit_days`, one row per local date as `checkins`; version 5 (`SCHEMA_V5`) creates `carer_checks`, the caregiver's
  weekly check, one row per week under its Monday as `local_date`, each answer 0 to 2. `DATE_KEY_PREFIX` names the
  mirror tables keyed by `(user_id, local_date)` with the prefix of their outbox record key (`checkin:`, `habit:`,
  `carer:`), and `isDateKeyed` tells them apart, so the purge, the outbox and the pull treat them alike. Every step a phone is missing runs in
  one transaction, so a version 1 phone keeps its rows and its unsent outbox. A shipped step is frozen; a change is a new one.
  `notifyChanged(tables)` tells readers a committed write changed those tables. `purgeUser(userId)`
  deletes a user's mirror rows except those still waiting to be sent (dirty, or with an unsent or failed
  operation), which survive until that user signs back in and sends them, and deletes all of their chat rows whatever is
  queued; it returns whether nothing of theirs is left queued. `forgetUserRows(userId)` deletes every row of the user,
  dirty or queued included, after an account deletion. `purgeOtherUsers` runs it at launch for everyone but the
  signed-in user, chat-only users included, and returns them, so `SyncProvider` drops their cached notes and finished
  debriefs as a sign-out does.
- `local/useLocalQuery.ts`: `useLocalQuery(tables, read)` re-reads only when one of `tables` changes (or
  `read` is a new function). Every read filters by the user id, so two accounts on one phone never see
  each other's rows.
- `outbox/outbox.ts`: `enqueue(userId, kind, args)` is called inside the mirror write's transaction. It
  queues the call for one of the ten tracking RPCs (`log_episode`, `update_episode`, `end_episode`,
  `delete_episode`, `save_medication`, `log_dose`, `delete_dose`, `set_dose_helped`, `save_checkin`, `save_habit_day`)
  or for `save_carer_check`, and marks the row
  dirty (`set_dose_helped` marks the dose). The chat is never queued. The
  row stays dirty while any operation with its record key (the `p_id`, `checkin:<local_date>`, `habit:<local_date>` or `carer:<local_date>`) is unsent,
  failed ones included. `listOutbox(userId)` returns that user's operations in order, and `resetFailed(userId)`
  puts them all back in line, due now, with fresh attempts. `clearOutbox(userId)` drops them all and marks their rows
  clean, only for a deleted account.
- The twelfth kind, `complete_onboarding` (args `{}`, record key `profile:onboarding`, no mirror row), finishes
  onboarding. It is queued rather than called so that a user who left setup unfinished can still reach Today, and
  crisis mode, offline: `completeOnboarding(userId)` queues it and returns the stamp the screen shows through
  `patchProfile`, and the gate opens Today at once. The RPC is idempotent (`coalesce`), so a replay is harmless.
  Until it is sent the server still reads null, so `AuthProvider` keeps the phone's stamp on a fetched profile
  when `queuedAt(userId, 'complete_onboarding')` found the call unsent or failed as the read began (the outbox may send it
  while the read is out) or still does as it resolves.
- `outbox/runOutbox.ts`: `runOutbox(userId, deps)` sends one operation at a time, in order. The attempt is
  claimed (`attempts + 1` and the next backoff, `min(5 s · 2^(n − 1), 10 min)` over every send so far)
  before the send, so a kill mid-send still counts. A send with no answer (offline, a timeout) gives
  the attempt back and only lengthens the wait, so time offline never fails an operation. A retryable
  failure stops the pass, so nothing overtakes it. A permanent one, or the 8th answered attempt,
  marks the operation failed and the pass goes on. An operation is never sent
  while the session belongs to another account (`deps.sessionUserId()`). Concurrent calls share one pass
  (`SyncProvider` runs one more cycle for anything queued meanwhile), and `pauseOutbox` / `resumeOutbox` hold a user's queue. `outbox.ts`'s `wakeOffline(userId)` makes an
  operation that waits only because its sends got no answer (`no_responses > 0`) due now, keeping its
  answered attempts; `resetFailed` is the banner's "Try again". Each create RPC is idempotent on its id, so a
  call replayed after a lost response never duplicates a row. `rpcSender(client)` is the real `send`.
- `outbox/errors.ts`: `classifyRpcError`. No response (status 0, flagged `noResponse`) and 401 are retryable. The codes
  `22023`, `23514`, `23502`, `22P02`, `22001`, `22003`, `P0002` and `42501` are permanent, checked before
  the status because PostgREST answers `P0002` with a 500. Any other error is retried.
- `sync/pull.ts`: `pullAll(userId)` reads every row of the user, table by table (`episodes`, `medications`, `doses`,
  `checkins`, `habit_days`, `carer_checks`), with an explicit column
  list (`PULL_COLUMNS`, the debrief columns included), paged at the API's 1000-row limit. It then writes them in one transaction, skipping dirty rows
  and rows with an unsent operation (so a local delete is not undone), deleting clean rows the server
  no longer has, and never touching another user's rows.
- `sync/SyncProvider.tsx`: mounted inside `AuthProvider`. It runs a cycle, push then pull, on sign-in,
  on resume, on reconnect (after `wakeOffline`) and after every `enqueue`. Cycles never overlap, and a
  request made during one runs one more. A timer wakes it when the head of the queue's backoff ends. On
  sign-out or an account switch it pauses the previous user's outbox and, once that and any running
  cycle have settled, purges their rows and, when nothing of theirs is left queued, their cached
  profile (`removeCachedProfile`); at launch it purges every other user's, and sweeps the kv keys of every account
  with nothing queued (`sweepOrphanKeys`). Its cleanup also forgets the user's cached notes, the care log's copy and "last looked" mark, the daily sheets' copy and the medication list's and its answers' (kv `carelog.<userId>`,
  `carelog.seen.<userId>`, `careday.<userId>`, `caremeds.<userId>` and `caredoses.<userId>`, all through `removeCachedCareLog`), finished debriefs, today's pressure row (kv
  `signals.<userId>`), push token and any export file. While a deletion is marked it only verifies the
  account ([Account deletion on the phone](#account-deletion-on-the-phone)).
  `useSyncState()` gives `pending`, `failed`, `syncing`, `retry()` and `outboxFor(userId)` (the deletion's pause, clear
  and resume).
- `sync/SyncNotice.tsx`: the sync banner. It shows nothing while synced. After 600 ms of pending work it
  shows one muted line ("Saved on this phone, syncing · 2 records to upload"). With failures it shows a
  notice that asks for a tap on Try again (a failed operation is only sent again from there). Each state cross-fades at the theme's `base` duration.

## Condition pack and what is followed (`src/condition/`)

How conditions, packs and modules fit together, and how to add one, is in
[`architecture.md`](architecture.md#conditions-and-modules). This folder is the phone's side of it.

- `index.ts` re-exports `supabase/functions/_shared/condition/`: the registry (`conditions`, `CONDITION_IDS`, `packFor`,
  `followedPack`, `followedPacks`,
  `composePacks`, `NOTHING_FOLLOWED`, `FOLLOWED_BEFORE_CHOICE`, `RED_FLAG_KEYS`, `UnknownConditionError`, `hasModules`,
  `requireModules`,
  `packsWith`, `MODULE_NEEDS`), the pack
  types (`ConditionPack`, each module's settings type, `PackWith`, `RecordSign`, `RecordSignKey`), `matchRedFlags`,
  `matchRedFlagsAnyLocale`, `matchRecordSigns`, `normalizeText`, `emergencyNumber`, the dose-day maths `doseDaysForMonth`, `localDateIn` and `daysLeftInMonth`,
  `overuseStatus`, `catalogKeys` and `crisisPlan`. App code imports it from here, never from `supabase/` directly.
  `crisisPlan(episodes, doses)` is pure: per relief key, the debriefed attacks it
  helped in out of those it was tried in (in `helped` or `didNotHelp`); per medication, its doses that helped out of those
  answered; only entries that helped at least once, ordered by ratio, then by how often they helped, then by key, each with
  the attacks behind it (`episodeIds`) as evidence.
- `FollowedProvider.tsx`: `FollowedProvider`, mounted by the root layout between `ThemeProvider` and the gated stack,
  puts `followedPack(profile.following)` in view, or `NOTHING_FOLLOWED` signed out or with nothing this build knows,
  together with `followedPacks(profile.following)`, the followed packs one by one (the same list for the same ids, so
  a refetched profile does not change it). It
  is the phone's one way from an account to a pack.
- `SharedProvider.tsx`: `SharedProvider`, for the one screen that shows another person's record. It takes the
  `following` that record carries and puts that person's pack and followed packs in view around its children
  (`NOTHING_FOLLOWED` with nothing this build knows), keyed on the ids so a refreshed record with the same choice
  keeps the same list. With `FollowedProvider` and `index.ts` it is the phone's seam: no other file under `src/` may
  read the registry.
- `ConditionProvider.tsx`: `ConditionProvider`, which takes the pack as a prop (a test passes a fixture) and, optionally,
  the `followed` packs it is made of (left out, the pack stands alone), and the hooks:
  `useCondition()` returns the pack in view and throws outside a provider, `useModule(name)` that module's settings,
  or `null` when nothing followed declares it, and `useFollowed()` each followed condition's own pack, in the
  registry's order.
- `modules.ts`: the module manifest, `MANIFEST`, one row per module with its tabs, its routes (a root screen's name, its
  first path segment), its Today sections and its setup steps, and the functions that read it: `tabsFor(pack, tabs)`,
  `routeAllowed(pack, firstSegment)`, `sectionsFor(pack, sections)` and `setupSteps(pack)`, which keeps `SETUP_ORDER`. Each drops what belongs to a module the pack
  leaves out; a tab, route or section that no row lists is shell and always stays (Today, Profile, urgent care, the
  account and setup screens, and the trusted contacts' `contacts` and `shared`).

Stores, repositories and pure helpers never read the provider: the screen or hook that calls them passes the pack or
the module's settings down (the episode store's writes, `applyDraft`, `filterEpisodes` and the history labels take
`EpisodeSettings`). What reads the pack in view, and what it shows without the module:

| Reader | Module | Without it |
|---|---|---|
| `visibleTabs` (`src/profile/tabs.ts`) | `episodes`, `companion` | No History tab; no Companion tab |
| The root layout's screen helper (`routeAllowed`) | `episodes`, `cabinet`, `checkin`, `companion`, `habits`, `carelog`, `strain` | `crisis`, `episode/…`, `cabinet/…`, `checkin`, `memory`, `evidence`, `care-log`, `care-medications`, `care-summary`, `carer-check` and `support` render a replace to the landing route, which lands on Today |
| The root layout (`src/app/_layout.tsx`) | `cabinet`, `signals` | Without `cabinet`: no `ReminderSync`, so no reminder is scheduled and any left are cancelled. Without `signals`: no `PushSync`, so no push token is registered |
| `todaySections` (`src/today/todaySections.ts`) | `signals`, `overuse`, `checkin`, `habits`, `carelog`, `strain` | No signals, medication or check-in section; no habits entry or week; no care log card; no weekly check, accompany or support card |
| `(tabs)/today.tsx` | `episodes`, `companion`, `habits` | Without `episodes`: no status line, Start an attack, attack card, "is it over?" question or companion note. Without `companion`: no AI-off or paused card, no Reply on the note, and a debrief row opens the episode editor. Without `habits`: no habits entry or week. Following several, the status line, the note and the AI cards follow the selected condition (`useTodayView`) |
| `CareLogCard` (`src/care/`), `care-log.tsx`, `care-medications.tsx`, `care-summary.tsx` | `carelog` | No card and none of the three pages; each renders nothing without it |
| `carer-check.tsx`, `support.tsx` | `strain` | No page; each renders nothing without it (the guard keeps both out of reach first) |
| `app/contacts.tsx`, `InviteForm` (`src/contacts/`) | `carelog` | No choice of what a contact can do, in the invitation or on a contact's row, and no line saying a grant is on an earlier text; every invitation is for a viewer |
| `(tabs)/companion.tsx` | the `crisis` route | No attack button (the tab itself shows only with the companion, which needs every module) |
| `(tabs)/profile.tsx` | the `cabinet` route, `companion`, `checkin`, `signals` or `cabinet` | No medicine cabinet row; no AI section (its title and switch) and no "What I know about you" row; no period switch; no notification settings with neither the signals nor the cabinet |
| `(tabs)/profile.tsx`, `FamilyHistory` (`src/profile/`), `evidence.tsx` | each followed pack's `familyKey` (`useFollowed`) | No "About me" section when no followed condition asks, and no question for one that asks none; the evidence page's family part stays last |
| `useLongAttackWatch` (`src/episodes/`) | `episodes` | No watch, so no long-attack urgent care |
| `useTodaySignals` (`src/signals/`) | `signals` and every module it reads | No rows, and no pressure row fetched |
| `useMedicationMonth` (`src/today/MedicationSummary.tsx`) | `overuse` with `cabinet` | An empty month |
| The cabinet list (`src/app/cabinet/index.tsx`) | `cabinet`, then `overuse` | Without `cabinet` nothing; without `overuse` the medications with no day count, overuse notice or limits line |
| `InsightCards` (`src/insights/`) | `insights`, `episodes`, `checkin` | Nothing |
| `crisis.tsx`, `episode/[id].tsx`, `episode/[id]/edit.tsx`, `(tabs)/history.tsx`, `cabinet/[id].tsx`, `DebriefCard` | the module whose settings they read | Nothing, or no chips in the debrief; the guard and the tab list keep the screens out of reach first |
| `crisis.tsx`, `useTellMe` (`src/crisis/TellMe.tsx`) | `companion` | No "Tell me" in the dock, no promise of tomorrow's debrief on the ended view, no line about logging without the AI |
| `welcome/triggers.tsx` | `episodes` | The step is not asked (`setupSteps`); opened anyway, it has no trigger chips |
| `SharedSections` (`src/contacts/`), under `SharedProvider` | `episodes`, `cabinet`, `checkin`, `habits`, `carelog`, of what the record's owner follows | No attacks, medications, check-ins, habits, daily sheets, care record medications or moments section, whatever the server sent; with none of them, one line saying there is nothing to show |
| `CareArea` (`src/contacts/`), under `SharedProvider` | `carelog`, of what the record's owner follows, with its `recordSigns` | No urgent-help row, no "Write down a difficult moment", no "Fill the daily sheet", no "Note the medications" and no form |

The rest of the readers use only the pack's core (`redFlags`), so the safety path works for every condition:
`useRedFlagCheck` (`src/redflags/`), `urgent-care.tsx`, the composer's check of a dictated transcript
(`src/companion/Composer.tsx`), the excerpt urgent care shows for a red-flag answer from the `companion` function
(`src/companion/useCompanion.ts`) and the writer's own check on a moment's note, which `src/app/shared.tsx` takes from
`useRedFlagCheck` outside `SharedProvider`, so it is the viewer's flags and not the record owner's.

## Companion (`src/companion/`)

- `contract.ts`: re-exports `supabase/functions/_shared/companion/contract.ts`, the vocabulary the companion function and
  the app share: `MODES`, `GUARD_KEYS`, `INTENTS`, the drafts (`EpisodeDraft`, `DoseDraft`, `CheckinDraft`), `Evidence`,
  `Guard` and `ReplacedReason`; the request the app sends (`CompanionRequest`, at most `MAX_TURNS` turns of
  `TURN_MAX_CHARS`, `TOTAL_MAX_CHARS` in all, checked by `parseCompanionRequest`), the 200 body (`CompanionResponse`,
  checked by `isCompanionResponse`) and `QuotaKind`; the error bodies are listed in [`api.md`](api.md#companion). `reply` is null when a red
  flag stopped the request or the guard replaced the reply; `guard: 'degraded'` means no model screened the reply.
- `chatStore.ts`: the chat on this phone only (`chat_messages`), never queued or synced, and removed by the sign-out purge.
  `appendMessage(userId, message)` stores a message in one statement, and the table's `chat_messages_keep` trigger keeps the user's last `CHAT_KEEP` (200); `updateMessage` changes a
  message's `status` or `payload` (drafts, evidence, the guard result and the record ids made on Confirm); `useChat`
  reads the last 200, oldest first (`readChat` and `readMessage` read the same without a hook, inside a transaction too).
  Assistant lines the app writes itself are stored as a `template` key with empty text, so they follow the UI language.
  Each message stores its `input` (`text` or `voice`, a column since local schema version 3); an answer carries its
  question's, so Retry after a restart still sends a dictated message as voice and its drafts are saved with the voice
  source. Its writes open no transaction of their own, so a store transaction can include them.
- `companionClient.ts`: `historyForRequest(chat)` sends back only answered turns (never a red-flag, unsent or replaced
  exchange, nor a template line), the newest 12 within 4,000 characters, each cut to 500, starting with a user turn.
  `askCompanion(request)` calls the `companion` function (45 s deadline from `fetchWithTimeout`) and never throws: a body
  that fails `isCompanionResponse` is `unknown` unless it holds a non-empty `redFlags` list of strings (a newer server's
  draft, intent or flag key): that answer is kept as a red flag, with the keys this version knows (`unchecked`), and
  urgent care opens even with none known. The body carries `timeZone: deviceTimeZone()`, so the server's "today", tool
  times and drafts follow the phone rather than a stale profile zone. 429 is `over_quota` with the `quota` and `limit` its body names, 403
  `consent_required` when its body names it and `ai_off` otherwise, any 5xx or a relay error `unavailable`, another 4xx `unknown`, and a failed or aborted fetch `network`.
- `useCompanion.ts`: `useCompanion(mode, { episodeId? })` runs a conversation. `send(text, input)` returns the stored
  message's id (null for a red flag or empty text) and runs
  `useRedFlagCheck` first, whatever else is going on: a hit stores the message as `red_flag` and sends nothing. One
  request is in flight app-wide, so a message sent meanwhile, or while the companion quota is used up, is stored as
  `unsent` with Retry rather than dropped. Otherwise the message is stored as `sent` and asked with the device's day
  (`companionDay()`) and the UI locale. A server red flag opens urgent care with the same excerpt a phone hit shows
  (`excerptOf`) and stores the `redflag_after` line; a replaced reply is stored with empty text, its reason and any
  drafts, and the question is marked `replaced` too so neither goes back to the model. A failure marks the message
  `unsent` with Retry, which resends a dictated message as voice (as text once dictation is used up today, since the
  words are already text) and is disabled over the quota; `unavailable` shows the down state until the app returns to the
  foreground or the network comes back (`useOnResume`), `ai_off` refetches the profile (the tab then disappears),
  `consent_required` shows the `outdated` state (an update note with the manual forms, Retry disabled) until the same resume, and a
  429 stores the limit under kv `companion.quota.<kind>.<userId>.<day>`: `companion` closes the input for the day
  (`overQuotaToday`), `dictation` only turns the mic off (`dictationOver`). A message left `sent` by a killed app shows
  as unsent on the next mount, and an answer that arrives once another account is signed in (`currentUserId()` from
  `src/auth/currentUser.ts`) or after a sign-out purged the chat is dropped, urgent care included. `confirm(messageId, ref)` makes the record id (and the
  dose ids) on the first tap, with the `voice` source when the message was dictated (`chat` otherwise), and, in one `withTransactionSync`, stamps `payload.confirmed[ref]` and runs `applyDraft`, so a
  second tap, a remount or a kill can never leave the stamp without its records or the reverse; a store `RangeError`
  rolls both back and returns `'invalid'`. `replaceDraft` saves the Edit sheet's changes to an unconfirmed draft.
- `applyDraft.ts`: the only path from a draft to records, inside the caller's transaction. A new attack is
  `logEpisodeTx` with the record id, then what helped or did not, then `logDoseTx` per dose;
  a change to an attack adds the named tags to those already logged (a draft never erases) and moves the start, sets the
  end and the intensity in one `updateEpisodeTx` patch (so the pair is checked together), then merges what helped. What
  helped is stamped as debriefed (`saveDebriefTx`) only when the attack has ended or the draft ends it; on an attack
  still open only the lists are patched, so the day-after debrief is still asked. A dose is `logDoseTx` with the record
  id, refused with a `RangeError` (so `draft.error`) when its attack is no longer on the phone; a check-in is
  `saveCheckinTx` with only the answers said.
- `debrief.ts`: the day-after debrief's rules, pure. `debriefDue(episodes, now, timeZone, skipped)` picks the attack that
  ended last on a local day before today (yesterday's only from `DEBRIEF_FROM_HOUR`, 05:00, so "Good morning" holds)
  and at most `DEBRIEF_MAX_AGE_DAYS` (3) ago, not debriefed and not marked done on this phone. `debriefChips(step, …)` gives each question's chips: what
  helped offers the attack's reliefs, then its medications (one chip per medication, keyed by its id, labelled with its
  name), then the pack's other reliefs; what did not help offers the same less the first answer; the third question
  offers the pack's triggers. `debriefGreetingKey` greets "yesterday" or names the date.
- `debriefDone.ts`: the attacks whose debrief was finished on this phone, as one JSON list of ids (the last 20) under
  kv `debrief.done.<userId>`: `markDebriefDone`, `readDebriefsDone`, and `removeDebriefsDone`, which the sign-out
  cleanup in `SyncProvider` calls next to the cached notes.
- `DebriefCard.tsx`: the debrief in the chat, after the newest message. Each question shows "Question n of 3", its chips
  (plus "Nothing" on the first two) and Skip and Send; the answer then shows as the user's bubble and the next question
  rises in. The greeting's duration and date come from the attack. After the third answer (or its skip) one
  `saveDebrief` writes the reliefs, the added triggers, the stamp, and each dose of a picked medication as helped (first
  question) or not (second); skipping all three still stamps the attack with empty answers. The attack is then marked
  done (`markDebriefDone`), so a stamp the server refused cannot bring the question back; a kv failure there is caught
  and the debrief still ends. Send turns into a check and "Done" for a second, then the
  card leaves and the `debrief_done` line goes into the chat (also if the tab is left during that second). A store
  refusal shows `boundary.error` and keeps the last question to try again.
- `safeFacts.ts`: the facts a replaced dose answer may still show: the latest acute dose of the 24 h before the reply
  whose medication has an interval, with that interval in hours.
- The tab (`src/app/(tabs)/companion.tsx`) has Today's start (or return to) an attack in its top bar, a due debrief
  (`DebriefCard`; the route param `debrief=<episode id>`, from Today's debrief row, makes that attack due even before
  05:00, as the signal fires on the local date; while it asks its questions, typed words go in `debrief` mode with the attack's id, after the same
  red-flag check; during its saved confirmation they go in `chat` mode),
  and its parts: `MessageList` (an inverted `FlatList` with day dividers; new
  items rise in and nothing else moves, and the typing line mounts only after 300 ms), `EvidenceChips` and
  `EvidenceSheet` (the attacks behind a number from the local mirror, an insight's included (an insight resting on no attack gets no chip), each opening `/episode/<id>`, or the doses behind
  an overuse count, an overuse signal's included; a signal's chip reads its medicine days against the limit, or
  `evidence.attack_nights` for short sleep), `DraftCard` (the draft field by field, "You didn't say" for a missing core field, the cabinet's dose
  text with its attribution, and `draft.error` when Confirm was refused), `DraftEditor` (a sheet that edits the draft,
  never a record), `Composer` (grows with its text, 500 characters, with the hold-to-dictate mic: a transcript fills the
  field and waits for Send, which then spends a dictation unit and a companion unit; a transcript holding a red flag is
  sent at once, so urgent care opens and nothing reaches the companion; with `dictationOver` only the mic is disabled,
  with `voice.quota` as its hint and as a visible line under the row; a dictation problem shows above the field) and `CompanionStates` (the suggestions, and the
  offline, unavailable and over-quota notes with the manual dose and check-in). A replaced reply renders the safe
  template for its reason, and a degraded one carries the urgent-care footer.

## Agent notes (`src/memory/`, `src/app/memory.tsx`)

The companion's notes about how the user likes things (`agent_notes`), the agent's only long-term memory. Only the
`companion` function writes them, so the phone reads them online and has no outbox for them.

- `agentNotesRepository.ts`: `fetchAgentNotes()` reads `id,text,created_at` newest first (row-level security scopes it to
  the signed-in user) and `deleteAgentNote(id)` calls `delete_agent_note`; both return a `RequestResult` and never touch
  the cache. The cache is kv `memory.<userId>` (`readCachedNotes`, `writeCachedNotes`); only the sign-out cleanup in
  `SyncProvider` calls `removeCachedNotes`, whatever the outbox holds, since the notes are the user's words about
  themselves.
- `useAgentNotes.ts`: `useAgentNotes(userId)` shows the cached copy at once and reads the server's on every focus and
  resume; a live list is written back to the cache. A delete removes the note at once and puts it back in place, with
  `deleteFailed`, if the RPC fails; deletes are possible only while this visit's read succeeded (`live`). Callers key it
  by account, and an answer that settles once another account is signed in (`currentUserId()`) is dropped, never shown
  or cached.
- `src/app/memory.tsx`: the lede and the notes, each with a 48 pt delete button (labelled `memory.delete`, the note
  as its hint), or `memory.empty`; offline, the cached list with deletes disabled under the network notice; and the
  `memory.only` line. Profile's row (`profile.memory` with the plural `profile.memory.count`) shows with the AI on or
  off, for a condition that declares the companion, and opens it through `useOncePerFocus`.

## Voice (`src/voice/`)

Dictation and spoken replies, copied from the Dressing Room demo's pattern and changed to press-and-hold.

- `dictation.ts`: `useDictation(onHeard)` over `expo-speech-recognition`, with `start` (press in), `finish` (release:
  the recognizer's final segments, joined, go to `onHeard`) and `cancel` (aborted; `onHeard` never runs). One
  module-level session owns the recognizer, and an aborted session's late `end` is counted and ignored. The microphone
  permission is asked on the first press. iOS always recognizes on the device (`requiresOnDeviceRecognition: true`);
  Android uses the phone's default recognizer, offline when `getSupportedLocales` lists the language as installed (else
  the audio goes to Google's recognizer). `dictationAvailable()` is false with no recognizer, or on iOS without
  on-device recognition, and then no mic shows anywhere.
  Recognition is `continuous`, so a pause never ends it before the finger lifts. `recognitionLanguage(locale, tags)`
  picks the device's own regional variant of the app language (`es-CO`), else `en-US`, `es-MX` or `pt-BR`. A refused
  permission is `denied`, a recognizer error `failed`, and a session that heard nothing, or a tap released before the
  recognizer started, `noMatch` (`voice.denied`, `voice.failed`, `voice.no_match`).
- `HoldToTalk.tsx`: the held mic, on the responder system: press in starts, release finishes, and a slide up of 48 pt
  (`CANCEL_DISTANCE`) or a lost touch cancels. `size` `crisis` is the 56 pt dock button with its hint under the label,
  and while held it reads `crisis.listening.held` with `crisis.listening.cancel` above it; `regular` is the 48 pt mic in
  the Companion input row. A screen reader's activate starts it, and a second one finishes. Nothing renders on a phone
  with no recognizer.
- `speech.ts`: `pickVoice(voices, locale)` prefers `en-US`, Latin American Spanish (`es-MX`, `es-US`, `es-419`) and
  `pt-BR`, an enhanced voice first; `useSpeaker(text, { autoPlay })` reads one utterance at a time app-wide and stops on
  blur or unmount; `autoPlay` never speaks while a mic listens (`setMicListening`), and dictation calls `stopSpeaking`
  so the recognizer never hears the app. `ListenButton.tsx` is the `crisis.read_aloud` toggle, hidden when the phone has
  no voice in the app language; `size` `crisis` makes it 56 pt.

## Red flags (`src/redflags/`, `src/app/urgent-care.tsx`)

A pack lists its red flags (`redFlags`). Migraine's are seven: `thunderclap`, `weakness`, `fever_stiff_neck`,
`head_injury`, `pregnancy`, `long_aura` and `long_attack`; brain health's are two, `stroke` and `sudden_confusion`;
the care record's is one, `own_crisis`, and caring for someone's is one, `carer_crisis`; someone who follows all four
has all eleven in view. The care log's record
signs (`recordSigns`, matched by `matchRecordSigns`) are not red flags: they are read only on a shared record
([Trusted contacts](#trusted-contacts-srccontacts-srcappcontactstsx-srcappsharedtsx)). Each has the message key of its "why"
line, a yes/no question for a model screen, and whole-phrase keywords per language; `long_attack` has
none, because it is raised from an open episode's length. A flag can also list `allOf` term groups
that raise it only together: `fever_stiff_neck` needs a fever term and a neck-stiffness or
severe-headache term, because either alone is common in an ordinary attack. `matchRedFlags(text, locale, pack)`
normalizes the text and each keyword the same way (lower case, accents folded, anything but letters
and digits as one space) and returns the hits in pack order. `matchRedFlagsAnyLocale(text, pack)` does
the same over the en, es and pt lists at once (an `allOf` group counts with a phrase from any language). The fixtures in `calibration/` are the messages it must
catch, and the ordinary attack descriptions (and, for brain health, the ordinary habit talk) it must not, under each
locale and under the union.

- `src/redflags/useRedFlagCheck.ts`: `useRedFlagCheck()` gives `(text, source) => boolean`. It matches all
  three languages whatever the app's language, since people write in the language they think in and a
  miss costs more than a rare false hit. On a hit it opens urgent care with the sentence that hit (160
  characters at most); `excerptOf` is exported so a red flag the companion function finds shows the same excerpt.
- `src/redflags/urgentCare.ts`: `showUrgentCare(request)` keeps the request in memory and pushes
  `/urgent-care`, so no health text travels in a route param; `currentUrgentCare()` reads it back and
  `clearUrgentCare()` drops it. `showUrgentInfo()` opens the same screen to read, with no request, and
  `urgentInfoRequested()` says so while no request is waiting, since a hit always wins. The screen reads it once and clears it when it unmounts, and
  `AuthProvider` clears it on sign-out and on an account switch, so a message never outlives the
  screen or the session.
- `src/redflags/EmergencyCall.tsx`: the call button (`CallButton`, danger fill, 56 pt), `dial` and `phoneRegion`, and
  `EmergencyCallRow`: the region's number from the pack's emergency table, or the local-emergency line and a button
  that opens the dialer. Urgent care docks the button; the boundary screen shows the row during a terms re-consent.
- `src/app/urgent-care.tsx`: what was found (or the 72-hour line for a duration hit), the why lines,
  "ask someone to stay with you", then one filled 56 pt call button (`tel:<number>`) with the region
  under it. A region with no number gets "call your local emergency number" and a button that opens
  the dialer empty. A duration hit also offers "It already ended: fix the time" (the episode editor).
  "I'm safe, continue" fades out and goes back. It fades in over 150 ms in every theme, with a warning
  haptic; the call button never pulses. Opened to read through `showUrgentInfo` (the habits week's "When to get urgent
  help"), it informs: the title is `redflag.info.title`, the red flags of the pack in view that have a phrase are
  listed with their why lines under `redflag.info.intro` (`long_attack`, raised only by an attack's length, is left
  out), the company line gives way to `redflag.info.selfharm`, the call button is the same, the last
  button reads Close, and there is no "what was found" block and no haptic. Opened by neither, as a deep link does, it
  is still the alarm with the call.

`emergencyNumber(region)` takes the phone's region (`getLocales()[0].regionCode`) and returns the
medical emergency number, or `null`; the numbers, their official sources and the regions left out are in
[`architecture.md`](architecture.md#red-flags-and-urgent-care).

## Medicine cabinet and overuse guard (`src/cabinet/`, `src/app/cabinet/`)

Medications and doses live in the local mirrors and reach the server through the outbox.

- `medicationStore.ts`: `saveMedication(userId, id, fields)` upserts the mirror row and queues `save_medication` in one
  transaction (the form's interval in hours is stored as whole minutes, the name trimmed). An empty name, or one over
  `NAME_MAX_LENGTH` (80), or a dose over `DOSE_MAX_LENGTH` (120) is a `RangeError` before anything is written, as the
  server would refuse it for good; the form uses the same limits. `useMedications` hides archived ones unless
  asked; `useMedication` reads one.
- `doseStore.ts`: `logDose` makes the id on the phone unless one is given (a confirmed draft brings its own; an id already
  on the phone is a no-op), so a retried send cannot log twice, leaves `p_episode_id` out for a dose with no episode, and
  refuses with a `RangeError` a time before 2000 or more than 5 minutes ahead, the same `checkedTime` (`src/lib/local/clientTime.ts`) the episode store uses.
  `setDoseHelped(userId, doseId, helped)` queues `set_dose_helped`, leaving `p_helped` out for null; a dose that is not the
  user's is a no-op. Both have `…Tx` twins (`logDoseTx`, `setDoseHelpedTx`); `deleteDose` removes the row and queues `delete_dose`; `useDoses` filters by episode or medication.
- `doseDays.ts`: re-exports the pack's dose-day maths, so the companion counts overuse as Today does. `doseDaysForMonth` lists the distinct local dates with an acute dose per class in the calendar month of a
  date, read in a given time zone, so 23:59 on 30 November is November. Archived medications count; preventive ones do not.
  `daysLeftInMonth` is the whole days after today.
- `OveruseNotice.tsx`: `mostUrgent` picks one notice (a limit over a warning, a class over the combined count) and the
  component shows it; its action opens `/history?filter=doses`.
- The guard itself is `overuseStatus` in the condition pack: the per-class ICHD-3 limits of 8.2.1 to 8.2.5 plus the combined
  limit of 8.2.6 ([`architecture.md`](architecture.md#medication-overuse-guard)).
- `src/app/cabinet/index.tsx` lists acute and preventive medications with each class's days; `[id].tsx` adds (`new`) or
  edits one and archives it after a confirmation. Profile has a row that opens the cabinet.

## Attacks and crisis mode (`src/episodes/`, `src/crisis/`, `src/app/crisis.tsx`)

- `episodes/episodeStore.ts`: every writer the companion composes has a `…Tx` twin (`updateEpisodeTx`, `endEpisodeTx`,
  `logEpisodeTx`, `saveDebriefTx`) that validates, then writes, inside a transaction the caller opened; the public name is
  that twin in its own transaction, because expo-sqlite's `withTransactionSync` does not nest. `startEpisode(userId, now?)` writes the mirror row and queues `log_episode` in one
  synchronous transaction before it returns, with the id made on the phone, so a kill after the tap loses nothing and a
  replayed send cannot log twice; an open attack is returned instead of a second one. `updateEpisode` patches only the
  keys given, the start included (people log late). It and `endEpisode` refuse, with a `RangeError` before anything is
  written or queued, a time later than now plus 5 minutes (the server stores one up to a day ahead as now, for a phone
  clock running fast) or before 2000, an end before the start, or notes over `NOTES_MAX_LENGTH` (2,000, the server's
  limit, which would refuse the whole patch for good), an intensity outside 0–10, or a key outside the pack or repeated.
  The patch also takes the debrief: `helped`, `didNotHelp` and `debriefed` (`true` stamps `debriefedAt` once, as the server
  does, and `false` clears it). `logEpisode(userId, id, input)` logs a whole attack told to the companion with an id made
  beforehand (an id already on the phone is a no-op); an open attack while another is open is a `RangeError`.
  `readEpisode(userId, id)` reads one attack without a hook, inside a transaction too.
  `saveDebrief(userId, episodeId, answers)` writes the reliefs, adds the answered triggers to those logged, sets
  `debriefed` and whether each dose helped, all in one transaction. `deleteEpisode`
  unlinks the attack's doses as the server's `on delete set null` does. `useEpisodes` (newest first), `useEpisode`,
  `useOpenEpisode`, and `readOpenEpisode` for code outside a render.
- `episodes/useLongAttackWatch.ts`: on mount and on every resume, an attack open for the pack's `statusHours` (72)
  opens urgent care with `long_attack`, then sets kv `redflag.long.<userId>.<episodeId>`, so it opens once per attack. It waits
  while another urgent-care screen is up and while the landing route `/` is still redirecting.
- `crisis/countdown.ts`: pure. `nextDoseAt` from the latest dose and the interval the user entered, `minutesLeft`
  (a part minute counts, never below 0), and `resolveDoseTime`, which places a typed clock time on today's date in a
  time zone, or yesterday's when it is later than now ("23:50" typed at 00:10).
- `crisis/useMinuteClock.ts`: the time, refreshed on each minute boundary and on resume; nothing ticks per second.
- `crisis/IntensityScale.tsx` (eleven 56 pt steps, unset until the first tap, a selection haptic per step),
  `crisis/HeadMap.tsx` (front and back views of the pack's pain areas, each region a 48 pt or larger checkbox, sides
  named from the user's point of view), `crisis/DoseButton.tsx` (one per acute medication: log now with a success
  haptic, then "Taken at", the countdown from that medication's latest dose in any attack, and Change or Cancel on a
  dose just logged) and `crisis/EndAttack.tsx` (the "It's over" sheet and the summary after it).
- `app/crisis.tsx` forces Dim on mount and releases it when it closes, keeps the screen awake (`expo-keep-awake`), and
  wraps its own subtree in Dim so it stays Dim while the app below turns back. Closing (Hide, or Close after the end)
  fades the layer out over `slow` when the screen below is Day and `base` otherwise. Hide leaves the attack open.
  Android's back button (`BackHandler`) runs the same close, after first closing the head map or the end question;
  the fade's end leaves once (a ref guards it), with `router.back()`, or `router.replace('/today')` when there is
  nothing to go back to.
  Confirming an end never throws: a refused time, the default "now" included, shows the sheet's inline error. With the
  AI off, a line under the symptoms says everything is logged with taps, "Tell me" is absent, and the ended view leaves
  out `crisis.ended.debrief`. For a condition without the companion module, "Tell me" and the debrief line are absent
  with the AI on too, and the line about logging with taps is absent as well: there is no AI to mention.
- `crisis/TellMe.tsx`: "Tell me", the held mic in the dock beside "It's over" (`useTellMe`, `TellMePanel` under the
  timer, `TellMeDock`). A transcript goes through `useRedFlagCheck` first: a hit opens urgent care once and nothing is
  sent or saved. Then, when the companion can answer, it is sent in `crisis` mode as `voice` with the attack's id, and
  the reply shows with `ListenButton`; the reply's first unconfirmed draft takes the screen and the dock (Edit and
  Confirm, through `DraftEditor` and `useCompanion`'s `confirm`) until it is confirmed or put aside ("Not now", or
  Android's back), and stays in the Companion tab unconfirmed. Offline, unavailable, over either quota, or refused on
  the way, the transcript is appended to the attack's notes through `updateEpisode` instead (`appendToNotes`: the notes,
  a newline, then the transcript, cut to `NOTES_MAX_LENGTH` and never through an emoji). The line says what happened:
  `crisis.tell.saved_note`, `crisis.tell.saved_cut` when only the start fit, `crisis.tell.notes_full` with no room
  (nothing written), `crisis.tell.gone` when the attack is no longer on the phone, or `error.generic` for any other
  store refusal. A message refused on the way is then marked `noted` in the chat, so the Companion tab shows
  `companion.in_notes` and no Retry. While held, the line under "Listening" is `crisis.listening.release` on the
  companion's path and `crisis.listening.release_notes` on the notes path. "Read aloud" and "Not now" are 56 pt.
  "Tell me" shows only for a condition with the companion module, with the AI on and with `dictationAvailable()`;
  otherwise "It's over" has the whole dock.
- `crisis/WhatHelped.tsx`: "What helped before", the top three `crisisPlan` entries from the phone's debriefed attacks
  and doses (archived medications left out), with "Helped n of m times". A relief's "Doing it now" toggles the key in
  the attack's `reliefs`; a medication's action is its `DoseButton`, with the Maestro ids `dose-helped-log` and
  `dose-helped-change` (`inPlan`) so it never shares `dose-log` with the Doses section. Hidden when the plan is empty; it is code over
  local data, so it shows with the AI off and offline.

## Daily check-in and preventive reminders (`src/checkin/`, `src/cabinet/reminders.ts`, `src/app/checkin.tsx`)

- `checkin/checkinStore.ts`: `saveCheckin(userId, localDate, fields)` merges only the keys given into the day's mirror row
  and queues one `save_checkin` with those keys, in one transaction (`saveCheckinTx` is the same inside a caller's). A date the server would refuse (before 2000, more than
  a day past the UTC date, not a real day) is a `RangeError` before anything is written (`checkedDate`, which the habit store
  shares). `useCheckin`, `isCheckinDone` (sleep
  band and stress both set) and `useCheckinDates` (local dates with a check-in, inclusive) feed Today and History;
  `useCheckins(userId, from, to)` (the rows, oldest first, inclusive) feeds the insights.
- `checkin/CheckinCard.tsx`: Today's two questions. The sleep tap saves nothing; the second answer, in either order, saves
  both with a success haptic and the card turns into the done line, with Change (reopens the questions with the saved answers
  marked) and More details (opens `/checkin`); `headingRef` gives Today its heading for a screen reader's focus.
  `checkin/Chip.tsx` is the 48 pt answer chip. The habits entry reuses the card's `Question` and the `Chip`, both of
  which pass an optional `testID` through; the chip also takes `spoken`, what a screen reader says in place of its
  label when the same answers repeat on several rows.
- `app/checkin.tsx`: the full check-in (sleep, its quality, stress, five optional facts, and the period question only when
  `profile.trackPeriod`). It is a transparent modal that draws its own scrim and bottom sheet with a grip: in Day the sheet
  slides up on a spring, in Dim and reduced motion it fades (Dim with an 8 pt rise). Tapping the scrim closes it. Save sends
  only the fields changed since it opened; the button cross-fades to Done with a check (settling from 0.9 in Day), held for
  a second, then the sheet closes.
- `cabinet/reminders.ts`: `syncReminders` cancels every reminder of the app and schedules again: a `DAILY` trigger for a
  daily medication, `DATE` triggers for the next three monthly or quarterly doses (`nextOccurrences`; a monthly anchor on the
  31st falls on the last day of a shorter month, and the wall clock is read in the device zone). The title is "Nimbo", the body
  the neutral line, or the medication's name only with the lock-screen detail on; `data` is empty. The Android channel is
  default importance with private lock-screen visibility. With no permission nothing is scheduled. `askNotificationPermission`
  asks only when the system still can; saving a schedule in the cabinet asks.
- `cabinet/ReminderSync.tsx` (mounted with Today's tree in `_layout.tsx`, only while something followed has the cabinet) syncs on mount, on each resume, and on any change to
  the medications, the lock-screen setting or the language, and when `askNotificationPermission` finds the permission
  granted (the first schedule is saved before the answer); unmounting, as a sign-out or the cabinet no longer being followed does, cancels everything, and
  `clearReminders` also dismisses the delivered ones (identifiers starting `preventive-reminder:`) from the tray. The root
  layout also cancels them at any launch whose gate target is not Today, for a sign-out made while the app was closed,
  and on Today whenever nothing followed has the cabinet.
  `cabinet/nextPreventive.ts` gives the preventive dose still due today, for Today's medication card.

## Onboarding and Today (`src/onboarding/`, `src/today/`, `src/app/(tabs)/today.tsx`)

- `onboarding/introSeen.ts`: the device-wide `intro.seen` flag the gate reads. `onboarding/coarseLocation.ts`: `toCoarse`
  rounds to one decimal (about 11 km) and `captureCoarseLocation` asks for the foreground permission and reads the lowest
  accuracy fix, null when denied or unreadable; the area is written through `updateProfile` and never read back.
  `onboarding/OnboardingStep.tsx` is the frame the intro and the setup steps share (progress bars, Skip, title, docked actions).
- `today/todaySections.ts`: the section order. The priority sets the base (`fewer` and `triggers`: signals, check-in,
  medication; `overuse`: medication first; `logging` and none: signals, medication, check-in), a pending check-in moves up
  first, and medication above `ok` moves above everything. The habits entry, its week, the care log's card and
  caring for someone's three cards (`habits`, `week`, `carelog`, `strain`, `accompany`, `support`) close every order. The new order snaps, with no layout animation. Last,
  `sectionsFor` keeps only the sections of the modules the pack it is given declares: signals with `signals`,
  medication with `overuse`, the check-in with `checkin`, the habits entry and the week with `habits`, the care log's
  card with `carelog`, the weekly check, the accompany card and the support card with `strain`.
- `today/useTodayView.ts`: `useTodayView(userId, attackOpen)` gives `view`, the pack whose cards Today shows, with the
  followed packs, the selected id and `select`. Following one condition, or none this build knows, the view is the pack
  in view and nothing is selected. Following several, it is the condition last selected on this phone (kv
  `today.view.<userId>`), the first followed when that one is no longer followed, and the condition with attacks while
  one is open.
- `today/StatusLine.tsx`: the status sentence (first day, an attack in progress with its running time, or no attack with when
  the last one ended), the open attack's card, and from 12 hours the "is it over?" question (`Not yet` waits for the next
  12-hour multiple, kept per attack in kv `today.over.<userId>.<episodeId>`). `today/MedicationSummary.tsx`: the month's dose days per class against its limit,
  the most urgent overuse notice and the next preventive dose due today.
- `(tabs)/today.tsx` puts them together with the sync line, the companion note, the AI-off card and the signals
  section ([Signals on Today](#signals-on-today)), and docks Start an attack (or Back to the attack) above the tab bar;
  starting writes the attack before opening crisis mode. The date follows a minute clock, so it
  turns over at midnight and on every return to the app. The status line, the dock, the attack's cards and the
  companion note belong to the episodes module: a condition without it gets none of them, and nothing in their place.
  The AI-off card and the note's Reply belong to the companion module, and the screen counts the AI as off without it,
  so a debrief row opens the episode editor. The habits entry and the week
  ([Habits and the evidence page](#habits-and-the-evidence-page-srchabits-srcappevidencetsx)) belong to the habits
  module, the care log's card (`CareLogCard`, [Care log](#care-log-srccare-srcappcare-logtsx)) to the `carelog`
  module, and the weekly check, accompany and support cards
  ([Caring for someone](#caring-for-someone-srcstrain-srcappcarer-checktsx-srcappsupporttsx)) to the `strain` module; the week card picks the day the entry opens on (a picked day that is no longer open to correct, after the
  date turned, falls back to today), and the entry asks about alcohol only when nothing followed
  has the check-in, which asks it already. Following several conditions, a segmented selector (`today.view.label`, the
  Maestro ids `today-view-<id>`) shows one condition's sections: the status line and the companion note show with the
  condition that has attacks, the AI cards with the one that has the companion. The sync line, the signals, an open
  attack's card and question and the dock stay whatever is selected, and while an attack is open the selector is not
  shown. A signal's action works under either selection: the no-check-in row opens `/checkin` when the check-in card
  is not on screen, and the debrief row opens the Companion tab when the AI is on for anything followed. Onboarded with nothing this build knows followed, Today says to update Nimbo (`today.update`).

## Signals on Today

`src/signals/`, the phone's side of the signals (the rules and the monitor: [`architecture.md`](architecture.md#signals-and-the-monitor)).

- `index.ts` re-exports `supabase/functions/_shared/signals.ts` (`computeSignals`, `todayRows`, `withStoredPressure`,
  `signalFromRow`, `freshPressureFromRow`, the `Signal` type), so Today, the companion and the monitor rank the same rows.
- `signalRepository.ts`: `fetchTodayPressure(userId, days)` reads the newest stored `pressure` row for any of `days`
  (the device zone's date and the profile zone's, which the monitor dates rows in; named columns with
  `computed_at`, the user's token) and keeps it in kv `signals.<userId>` under the device's date. Rows come back as
  stored; `freshPressure(row, now)` reads one as a signal while it is under `maxForecastAgeHours` old
  (`freshPressureFromRow`). A failed read answers the kept row for that date, an answer that settles after the account
  changed is not kept, and of concurrent reads for the same days only the newest reply is answered and kept.
  `readCachedPressure` gives the kept row at once; `removeCachedSignals` is for the sign-out cleanup only.
- `useTodaySignals.ts`: `useTodaySignals(userId, now, profileZone)` runs `computeSignals` over `useRecords` (no forecast,
  the device zone), merges the stored pressure row with `withStoredPressure` (a row from neither date, a stale one, or
  one during an open attack, is left out) and cuts to `todayRows`. It reads the pressure row on focus and on resume, and
  re-reads its age on every `now`, so Today's minute clock drops a row whose forecast went stale on a screen left open.
  `empty` is `new` while the user has fewer than 3 check-ins and no attack, `none` when nothing fires, null with rows.
- `signalText.ts`: every word of a row, pure: title, reason, detail, source, the action (`debrief`, `crisis`, `checkin`
  or `cabinet`) and whether it carries the weather credit (pressure only). A short night names the check-in's band
  ("You slept under 5 h") and the average of the nights before an attack in hours with the locale's separator ("5.1 h",
  "5,1 h") over a count of nights ("over 6 nights", "over 1 night"), never minutes; the pressure reason says "you marked weather" only when `weather` is a chosen trigger, else
  "you tagged weather on some of your attacks"; times are on the device zone's clock.
- `companionNote.ts`: `companionNote` picks the note (an open attack, then the top row, then a brand-new user, else
  none) and `noteText` its words and the short night's count line. `CompanionNoteCard.tsx` renders it with "this morning"
  before 12:00 and "just now" after, and Reply (opens the Companion tab) only with the AI on and the companion module
  declared.
- `SignalsSection.tsx` and `SignalRow.tsx`: "Signals today" with up to three rows, or `today.signals.empty` (new) or
  `today.signals.none`. A row is a button (`accessibilityState.expanded`, read as its title and reason) that opens onto
  the detail, the source, the pressure row's "Weather data by Open-Meteo.com" link and the action button. In Day and
  Dark the chevron turns (`fast`), the detail drops in from −8 pt 40 ms after the tap and the rows below glide on a
  spring at `base`; in Dim the chevron cross-fades between two icons, the detail drops from −4 pt and the rows below
  snap; with reduced motion everything cross-fades at 150 ms. On the first render in an app session the rows rise in
  40 ms apart (60 ms in Dim, all at once with reduced motion); after that they snap.
- Today's actions: the debrief row opens `/companion?debrief=<id>` with the AI on, else `/episode/<id>`; a long
  attack returns to crisis mode; no check-in lately scrolls to the check-in card and moves the screen reader's focus to
  its heading; medication days open `/cabinet`.

## Habits and the evidence page (`src/habits/`, `src/app/evidence.tsx`)

Brain health's one module, `habits`; what it is and the rules its words keep are in
[`architecture.md`](architecture.md#habits-and-the-evidence-page). Habit days live in the local mirror and reach the
server through the outbox.

- `habitStore.ts`: `saveHabitDay(userId, localDate, fields)` merges only the keys given into the day's mirror row and
  queues one `save_habit_day` with those keys, in one transaction; with no key, the day is saved as answered with
  nothing done. A date the server would refuse (`checkedDate`), or minutes that are not a whole number from 0 to 1440,
  is a `RangeError` before anything is written. `useHabitDays(userId, from, to)` reads the user's days in the range,
  oldest first.
- `week.ts`: pure, on date strings. `mondayOf` and `addDays`, and `weekOf(days, today, settings, alcoholDates)`, which
  gives the week `today` is in and the `settings.pastWeeks` before it, each a `WeekSummary`: the seven days from
  Monday (the minutes as the total counts them, null with no entry, and whether the day is still to come), the days
  answered, the minutes with a vigorous day counted `vigorousFactor` times, `atLeast` when a day was logged at the last choice, and
  the days with people, with reading or learning, with alcohol and with tobacco. `alcoholDates` are days another
  module recorded alcohol for, counted once per day with or without a habit entry. `anySmoked` says whether any week
  shown has a day with tobacco. `firstEditableDate(today)` is the Monday of the week before `today`'s, the first day
  the week card opens.
- `useHabitWeeks.ts`: `useHabitWeeks(userId, today, settings)` reads the habit days and the check-ins of those weeks
  and passes the check-ins' alcohol days to `weekOf`.
- `HabitsCard.tsx`: the day's entry on Today. The minutes are one chip per `minuteChoices` value (`habits-minutes-<n>`,
  the last reading "n+ min"), then "It was intense" and the marks (alcohol left out when `askAlcohol` is false). Save
  (`habits-save`) sends only what was changed in this visit, so a day saved with nothing picked is an answered day
  with nothing done, shows
  `habits-saved` with a success haptic and an announcement, and shows `habits.error` when the store refuses. For a
  day other than today the heading names the day and "Back to today" (`habits-back-today`) returns.
- `WeekCard.tsx`: "Your week". A This week / Last week switch (`habits-week-this`, `habits-week-last`), a strip of
  seven day buttons (`habits-week-day-<0–6>`, each read aloud with its minutes, disabled for a day still to come) that
  open the day in the entry above and announce it to a screen reader, the total against `weeklyMinutes` (`habits-week-total`, "At least" for a floor, or
  that nothing is logged yet), the counts, the earlier weeks' totals, the guideline line, and two rows:
  "What the evidence says" (`habits-evidence`, opens `/evidence`) and "When to get urgent help" (`habits-urgent`,
  `showUrgentInfo`). A double tap on either opens its screen once.
- `evidence.ts`: what the evidence page says, as data: `EVIDENCE_INTRO`, `EVIDENCE_GROUPS` (the lines under `strong`,
  `conditional` and `against`) and `EVIDENCE_FAMILY`, each line a message key with the sources it comes from
  (`EvidenceSource`, shown through `evidence.source.<source>`).
- `app/evidence.tsx`: the page. It renders each line with its source line under it, the groups under their strength
  headings, the family part as a card, and the closing line. The family part comes first only when the answer to the
  family question of the followed condition that has the habits is yes; nothing else on the page changes.

## History and the episode screens (`src/history/`, `src/app/(tabs)/history.tsx`, `src/app/episode/`)

- `history/monthGrid.ts` is the calendar's grid: weeks of seven cells, Monday first, `null` outside the month (the month is
  0-based, as `Date`'s). A month can take six rows, as November 2026 does (30 November is a Monday).
- `history/filterEpisodes.ts` is the filter and the search, pure. The query is matched, accents and case folded with the
  pack's `normalizeText`, against the notes and the translated labels of the pain areas, symptoms and triggers, so "cafe"
  finds "Cafeína" in Spanish. The intensity, trigger, doses (linked by `episodeId`) and period (counted back from now)
  filters keep the order they are given.
- `history/HistoryCalendar.tsx` shows one month: an attack day carries its highest intensity as a number (the day's label
  says it too, so colour is never the only signal), a check-in day a dot, today a ring and later days are dimmed. The next
  month is disabled at the current one. Tapping an attack day lists its attacks below. The summary counts the attacks and the
  days with a dose in the month, each in its own plural form.
- `history/HistoryList.tsx` is a FlashList (`@shopify/flash-list` 2) of month headings and rows, newest first, under the
  search field and the Filters button. Items are keyed by attack id and month, and `getItemType` gives each kind (`month`,
  `episode`) its own recycled cells; FlashList measures each item, so neither kind needs a size estimate. Its
  `maintainVisibleContentPosition` is disabled, so a newly logged attack shows at the top rather than above the view.
  Rows have no entrance (a recycled cell cannot promise one plays once) and there is no layout animation.
  `history/EpisodeRow.tsx` is the row (date, times and intensity, main tags).
- `history/FilterSheet.tsx` edits a copy of the filter and names how many attacks it leaves on its Apply button. It draws its
  own scrim and bottom sheet inside a transparent `Modal` (no native sheet) with `ui/useSheetMotion.ts`, which
  `app/checkin.tsx` shares: the sheet slides in Day and Dark, and fades in Dim and with reduced motion. Only triggers the
  user has logged are offered.
- The History tab switches between Calendar, List and Patterns (`history-view-insights`, the insights below). `?filter=doses`
  (the overuse notice's action) opens the list with doses and the last 30 days. Patterns recomputes when a record changes
  or the hour turns.

## Insights (`src/insights/`)

- `index.ts` re-exports `supabase/functions/_shared/insights.ts` (`computeInsights`, `insightNeeds`, `INSIGHT_KINDS`) and
  `_shared/records.ts` (`Records`, `RecordInputs`, `parseRecordInputs`, `trackingSinceOf`), so the phone and the companion's
  `get_insights` count with the same code.
- `useRecords.ts`: `useRecords(userId)` turns the local mirror into `RecordInputs`, cut to the window `record_inputs` gives
  the server (366 days, open attacks kept), archived medications included, with the profile's known triggers and onboarding
  time. Its zone is the device's (`deviceTimeZone()`), or UTC when the runtime does not know it (`usableZone`), since the
  insights' date maths throws on an unknown zone; it is read on every render, so Patterns follows a trip. `hasLocation` is false: the phone never reads its saved area back.
- `insightText.ts` chooses every word of a card, pure, so it is tested without rendering: `cardLines(insights, ctx)` gives a
  kind's title, labelled bars, rows to read aloud, the pattern sentence (only when `pattern` is true), the caution under
  triggers and sleep, and the basis line (one insight is `cardLines([insight], ctx)`); `needLine(need, t)`
  says what a kind still needs (with the plural helper, the noun following its own count). Months come from `Intl`, hours from the pack's buckets, averages in the locale's decimal
  separator, counts through the plural helper; never a percentage.
- `InsightCards.tsx` renders the kinds in `INSIGHT_KINDS` order, each as its counts (months, parts of the day and weekdays
  as labelled columns, the rest as labelled meters) or as `NeedCard.tsx` (its title and what it needs, no number of its
  own), with `insight.need.hint` once under the needs, or `insight.empty` when there is neither (a guard: real records
  always give the monthly card or its need). The streak's large figure is hidden from screen readers, as its sentence says
  the number; column labels may take two lines. Sections present on mount snap in; one that appears later rises
  once (`LayoutAnimationConfig skipEntering`), with no looping motion.
- `app/episode/[id].tsx` shows every field of an attack, its doses and Edit and Delete (an `Alert` first), with the
  debrief's rows: "Helped, from your debrief" and "Didn't help", each with the reliefs and then the medications whose
  doses were marked. `app/episode/[id]/edit.tsx` edits the times (`history/DateTimeField.tsx`: the native picker
  inline on iOS, the date then the time dialogs on Android), the intensity (`crisis/IntensityScale.tsx`), the four chip lists,
  what helped and what did not (the pack's reliefs; a relief picked in one list leaves the other) and the notes. With the
  AI off these two lists are the debrief: a change to either is saved whole, with `debriefed: true`, in the same patch as
  the other edits, so the screen's `RangeError` handling covers it. An end before the start shows an error and disables Save; a time the store refuses (`RangeError`) is shown
  inline, never thrown from the press. Save sends only the fields that changed. When the notes changed, Save confirms for a
  second, goes back, and then runs the red-flag check on the saved notes; it still runs if the screen is left during that
  second. Urgent care's "It already ended" and crisis mode's "Fill in now" open this editor.

## Trusted contacts (`src/contacts/`, `src/app/contacts.tsx`, `src/app/shared.tsx`)

Sharing one's own record with someone one chooses, and reading (and, as a writer, adding to) a record shared with
oneself; the model and its reasons are in [`architecture.md`](architecture.md#trusted-contacts) and the functions in
[`database.md`](database.md#trusted-contacts). Everything here is online only: no file of the module imports a
store, the outbox, the local database or the kv store, and nothing of another person is written to the phone.

- `contactsRepository.ts`: the calls, each returning a `RequestResult` and none throwing. `fetchContacts()` selects the
  owner's rows by the eight columns the screen needs (`id`, `owner_label`, `status`, `code_expires_at`, `accepted_at`,
  `last_viewed_at`, `role`, `owner_consent_version`, all within the column grant) and keeps live contacts and
  invitations that have not expired, newest first; ended ones are history only the export shows. Each `Contact` carries
  its `role`, `current`, whether the grant is on this build's share text, and `covers`, which parts the grant's own
  text covers (`moments`, `daily`, from `SHARE_PARTS`): a grant keeps what its text named, so one from before the
  daily sheet is not `current` and still covers the moments. `inviteContact(label, sharedName, role,
  locale)` calls `invite_contact` with `SHARE_VERSION` and the role and answers the `Invitation` (`id`, `code`,
  `expiresAt`), or `limit` for `P0003` (five contacts and invitations at once) and `daily` for `P0004` (ten invitations
  in 24 hours), each with its own words on the form. `acceptInvite(code, locale)` calls `accept_invite` with
  `SHARE_MEMBER_VERSION` and the code as typed, and answers `accepted`, `refused` or `locked`. `endContact(id)` ends a
  grant from either side. `fetchSharedWithMe()` lists the records shared with the user (`id`, `sharedName`, `since`).
  `fetchSharedRecord(id)` calls `shared_record`: `null` means the access is gone, and an answer of another shape is a
  failure (`unknown`), never half a record. Only `src/app/shared.tsx` calls it. `setContactRole(id, role, locale)`
  calls `set_contact_role` with `SHARE_VERSION`, and `acceptWriting(id, locale)` calls `accept_writing` with
  `SHARE_MEMBER_VERSION`. `logMoment(grantId, moment)` sends one `MomentDraft` (its id made on the phone, the rest in
  the server's snake_case keys) and answers `saved`, `refused` or `limit`; anything else is `unknown`, and nothing is
  queued. `removeMoment(momentId)` answers whether a moment was removed. `saveCareDay(grantId, change)` sends one
  `CareDayChange`, a day and only the answers that changed (an answer left out stays as it is in the record, and null
  clears one), under the server's key names, and answers a `DailyOutcome`: `saved`, `refused`, `limit` or `closed`,
  the day being past the days a writer can still change; anything else is `unknown`, and nothing is queued.
  `removeSharedCareDay(grantId, localDate)` calls `remove_care_day` with the grant and answers whether a sheet was
  removed. `saveSharedCareMedication(grantId, entry)` sends one `CareMedicationDraft` (`id`, made on the phone,
  `name`, `doseText`, `sinceMonth` and, only from the two controls that move an entry off the list or back,
  `retired`: a save without it leaves the entry where it is), under the server's key names (`medicationBody`, which the
  owner's own save shares), through `save_care_medication` with the grant, and answers a `ListOutcome`: `saved`,
  `refused`, `limit` or `full`, the list already holding its entries not retired. `logCareDose(grantId, dose)` sets
  the answer for one medicine, day and part of the day through `log_care_dose` and answers a `DailyOutcome`, `closed`
  being a day or an entry that can no longer be noted. `removeSharedCareDose(grantId, key)` calls `remove_care_dose`
  with the grant and a `DoseKey` (`medicationId`, `localDate`, `dayPart`) and answers whether an answer was removed.
  Anything else any of the three hears is `unknown`, and nothing is queued. `LABEL_MAX` is 40, the longest label and
  shared name the server takes.
- `sharedRecord.ts`: `SharedRecord` and `parseSharedRecord`, strict: it keeps only the listed fields of each part
  (an attack is `localDate`, `minutes` and `intensity`; a medication `name` and `doseDaysThisMonth`; a moment its ten
  keys; a day's sheet its seven; a list entry its five; an answer about a medicine its four), a null part stays null (the owner follows nothing it belongs to, or the grant's text does not cover it), and
  one field of another shape, in the record or in any row, drops the whole answer. `role` must be `viewer` or `writer`
  and `writing` and `dailyWriting` each `no`, `consent` or `yes`. `SharedCareDay` is a day's sheet (`localDate`,
  `sleep`, `ate`, `drank`, `pain`, `fell`, `hitHead`, null for an answer nobody gave), and `parseCareDay` reads one
  for the shared record and the owner's own sheets alike: every key must be there, and a blow to the head without a
  fall is refused. `SharedCareMedication` is an entry of the care record's medication list (`id`, `name`, `doseText`,
  `sinceMonth` as `YYYY-MM`, `retiredOn`, the last three null when there is none) and `SharedCareDose` an answer
  (`medicationId`, `localDate`, `dayPart`, `status`); `parseCareMedication` and `parseCareDose` read one for the
  shared record and the owner's own list alike, and `SharedRecord.careMedications` and `.careDoses` are null like
  `careDays`. `parseMoment` reads the fields every moment has, for the shared record and the
  owner's care log alike: an id, a day that exists, one to three kinds, a distress of 1 to 3, the optional answers and a
  note of at most `NOTE_MAX` (280); an extra key is dropped, not refused. A date must be a day that exists, since
  formatting an impossible one would throw while the screen renders, and a count must be a number that is not
  negative.
- `format.ts`: `formatCode` writes the 8 characters as two groups (`K7QM-2XRD`), easier to read aloud, and
  `formatDay` a calendar day without its year: a `YYYY-MM-DD` date, as every date of a shared record is, is read at
  noon so no zone moves it, and an instant of the user's own (an invitation's expiry, a last look) in the phone's
  zone. Asked for the year, it adds it, as for a retirement from another year. `formatMonth` writes a `YYYY-MM` month
  with its year ("Mar 2024").
- `InviteForm.tsx`: what the contact will see, line by line (for a medication, its name and how many days this month
  it was taken, the difficult moments of the care record, its daily sheet, and its medication list with the dose
  written there and whether each was given), and what they
  never will (triggers, the time zone and the dose written in the medicine cabinet among them), that only what is followed is shared, that access can be removed at any time and that this is no legal
  document; then what the user calls the contact (`contacts-label`, seen only by the user), how the contact will see the
  user (`contacts-shared-name`, the same for every contact), while the user follows the care record what the contact
  can do (`RoleChoice`, its label shown as text above the group: `contacts-role-viewer`, the default, or `contacts-role-writer`, with what writing means), and
  the consent box (`contacts-consent`), whose words for a writer say that another person will write about the user's
  health; changing the choice clears the box. "Create code" (`contacts-create-code`) stays
  disabled until both names and the box are there, and first runs the red-flag check on the two names: a hit opens
  urgent care and creates nothing. The code (`contacts-code`) is then shown once, selectable and read letter by letter
  to a screen reader, with the day it expires; Done (`contacts-code-done`) puts it away for good. At the limit the
  form says so (`contacts.limit`), and any other failure shows `contacts.error`; neither shows a code.
- `RoleSetting.tsx`: `RoleChoice`, shared with the invitation, and `RoleSetting`, a contact's own setting: the role, the
  three lines on what they will see of the care record (the moments, the daily sheet, the medication list), and the consent box (`contacts-role-consent`) that keeps Save (`contacts-role-save`)
  off until it is ticked. Saving calls `setContactRole`, which also confirms this build's share text for that contact,
  so it is how a grant made under an earlier text gains the care log or the daily sheet ("Review what they can see"). A
  failure says so and keeps the setting open.
- `AcceptForm.tsx`: the code field (`contacts-code-field`, capitals, no autocorrect), what it means to read another
  person's health data, that they can remove the access, that they see when the user last looked and the days they
  looked, and the consent box
  (`contacts-accept-consent`). Accept (`contacts-accept`) needs the box and 8 letters or digits; a refused or locked
  code says why on the field and the form stays.
- `SharedSections.tsx`: the sections of a shared record, each rendered only when what the owner follows declares its
  module (`useModule` under `SharedProvider`): attacks of the last 90 days (the owner's day from `localDate`, the
  length from `minutes` or "in progress", and the intensity when there is one), medications with their dose days this
  month, check-ins of the last 14 days (sleep and stress, or "not answered"), the habits week
  (`shared-habits-total`), counted with `weekOf` over the owner's `today` and settings, alcohol and tobacco left out
  since they are not shared, the daily sheets of the last 90 days when the grant's text covers them (`shared-day`, a
  `DayRow` with the answers, no author and no delete), under "Medications" the care record's list (`shared-medications`, a
  read-only `MedicationList`) and what was noted for each medicine in the last 90 days (`shared-dose`, `DoseRows` with no author and no
  delete, or one line when nothing was noted), both for every grant whose text covers the daily part, and the difficult moments of the last 90 days (`shared-moment`), with what repeats
  (`PatternBlock`, `shared-pattern`) and each moment's author as "You" or "Someone else with access"; only the reader's
  own has Delete (`shared-moment-remove`, then `shared-moment-remove-confirm`), which removes it by its id and reads
  the record again. An empty part says so in words.
- `CareArea.tsx`: the care record's part of a shared record, rendered under `SharedProvider` so its settings are the
  owner's, and nothing when the owner does not follow the care record. A row (`shared-urgent`) opens the record's
  urgent help; for a grant whose `writing` is not `no`, "Write down a difficult moment" (`shared-write`) opens the
  consent to write while `writing` is `consent`, then the form. For a grant whose text covers the daily part and
  whose `dailyWriting` is not `no`, "Fill the daily sheet" (`shared-sheet`) opens the same consent while
  `dailyWriting` is `consent`, then `DaySheetForm`. Under the same rule "Note the medications" (`shared-meds`) opens
  that consent while `dailyWriting` is `consent`, then `DayMedications`, whose "Edit the list" opens the record's
  list as an editable `MedicationList` (`shared-list`) that saves through `saveSharedCareMedication`, runs the
  viewer's own red-flag check on what is typed, has no Delete, and goes back to the day with "Back to the day"
  (`med-list-close`). Either way the screen returns to its top (`onSwap`), since the one that opens can be shorter than
  the one it replaces. A save the server would not take reads the record again, since the list on screen may show what
  the record no longer holds. For any grant, a viewer's included, whose record carries the moments, the daily
  sheets, the list and its answers (none of the four null), "Summary for the visit" (`shared-summary`) opens the
  care summary in place: `careSummary` over the record in memory with the record's `today`, drawn by `SummaryPage`
  (`shared-summary-page`) under the name the owner shares, with the period chips and "Close the summary"
  (`summary-close`), and nothing to share, save or print. One form is open at a time, the summary counting as one.
  A grant from before the daily sheet
  (`careDays` null) shows one line instead (`shared-daily-ask`): the person can also share the daily sheet and the
  medications, from their trusted contacts. Only a moment or a new list entry being typed counts as open for
  `src/app/shared.tsx`: the sheet form, the day's medications and an entry being edited show the record, so they
  close with it when a read fails, and after one the list renders its form alone (`formOnly`).
- `WritingConsent.tsx`: what writing in another person's record means (it goes into their record, they and the people
  they trust read it, only what was seen and no names of other people, that the daily sheet and the medication list
  are shared work another person with access can correct, either can delete it), its box
  (`shared-writing-consent`) and Continue (`shared-writing-accept`), which calls `acceptWriting` and then reads the
  record again. A failure says so and shows no form.
- `MomentForm.tsx`: the moment, in component state only: the day (the owner's today, `moment-day-today`, yesterday,
  `moment-day-yesterday`, and the five days before, counted from the record's `today`), the part of the day
  (`moment-part-<key>`), up to three kinds (`moment-kind-<key>`), how much it affected them (`moment-distress-<n>`),
  and optionally what came before (`moment-before-<key>`), what helped (`moment-helped-<key>`), how long
  (`moment-length-<key>`) and the note (`moment-note`, at most `noteMax`). Save (`moment-save`) waits for a part of the
  day, a kind and how much. It says above its questions what writing in another person's record means (`moment.intro`, the words of the two
  consents), every time. It runs the writer's own red-flag check on the note first (a hit opens their urgent care and
  never holds the note back: their signs are first-person phrases, and a note about someone else can hold one of their
  words), then the record's signs (`matchRecordSigns`: a hit opens the record's urgent help, and the save
  goes on), then one `logMoment` call under the form's own id, made once, so a second tap in flight sends nothing and a
  retry after a failure sends the same moment. `refused` says the access changed (`moment-refused`), `limit` that the
  day's moments are spent, and offline that nothing was saved; each keeps what was typed. Cancel and leaving the screen
  drop it.
- `DaySheetForm.tsx`: a day's sheet, in component state only: the day (the owner's today, `sheet-day-today`,
  yesterday, `sheet-day-yesterday`, and the five days before, `sheet-day-<n>`, as many as the pack's `sheet.editDays`,
  counted from the record's `today`), how they slept (`sheet-sleep-<key>`), whether they ate (`sheet-ate-<key>`) and
  drank (`sheet-drank-<key>`), signs of pain (`sheet-pain-yes`, `sheet-pain-no`), a fall (`sheet-fell-yes`,
  `sheet-fell-no`) and, only after a yes to the fall, a blow to the head (`sheet-head-yes`, `sheet-head-no`). It
  opens with the answers the chosen day already has, a tap on the chosen answer takes it back, and choosing another
  day drops what was tapped. Save (`sheet-save`) waits for a change and sends only the answers that differ from the
  record, through one `saveCareDay` call; a second tap in flight sends nothing. A yes to the blow to the head opens
  the record's urgent help at once, and the save goes on. `refused` says the access changed, `limit` that the day's
  saves are spent, `closed` that the day can no longer be changed here (`sheet-closed`, and the record is read
  again), and offline that nothing was saved. A day that has a sheet also offers Delete (`sheet-remove`, then
  `sheet-remove-confirm`), which calls `removeSharedCareDay`. There is no free text, so no red-flag check runs.
- `DayMedications.tsx`: whether each medicine on the list was given, in component state only: the day (the owner's
  today, `med-day-today`, and the six days before, `med-day-<n>`, as many as the pack's `sheet.editDays`, counted from
  the record's `today`; the chosen day is kept as a date, so it stays the same day when the owner's day turns), the
  part of the day (`med-part-<key>`), and then, for each entry not retired (`med-row`, its name and dose text), the
  three answers (`med-dose-<key>`, each named to a screen reader with its medicine through the chip's `spoken`, since
  the same three repeat on every row) and what that day already has for it (`med-noted`). A tap is the save: one
  `logCareDose` call for that medicine, day and part, then the record is read again. The tapped answer shows as chosen
  at once and until that read, and a tap that fails takes its mark back. One medicine's answer on its way does not
  hold back a tap for another, while a second tap for the same one sends nothing. A chosen day the owner's calendar
  has left behind is not swapped for today: the part of the day is asked again, so no tap goes to a day the writer
  did not pick. A tap on the answer already chosen asks first (`med-dose-remove-confirm`) and then calls
  `removeSharedCareDose`. `closed` says the day or the medicine can no longer be noted (`med-closed`) and reads the
  record again, which takes a retired or deleted entry's row away; `refused` says the access changed, `limit` that the
  day's saves are spent, and offline that nothing was saved. One fixed line says Nimbo keeps what is noted, gives no
  schedule and does not say what to give. "Edit the list" (`med-list-open`) opens the list and Close
  (`med-day-close`) leaves. There is no free text here, so no red-flag check runs.
- `RecordUrgentHelp.tsx`: the record's urgent help: the four signs' lines (`care.sign.*`), the viewer's emergency call
  (`EmergencyCallRow`, `shared-urgent-call`) and a line to call the number where the person is, if that is another
  country.
- `app/contacts.tsx`: two parts, read together on every focus and after each change, with only the newest read shown.
  "Who can see my record": a card per contact (`contacts-row-<status>`) with the label and either "code not used yet"
  with its expiry or "can see your record" (or, for a writer, "can see your record and write down difficult moments")
  with when they last looked (`contacts-viewed`, or `contacts-not-viewed` while they have not), a remove or cancel
  button that asks first (`contacts-end-<status>`, then `contacts-end-confirm`), and "Invite someone"
  (`contacts-invite`). While the user follows the care record, each card also has "Change what they can do"
  (`contacts-role-open`), which opens `RoleSetting`, and a grant on an earlier text says so and offers "Review what they
  can see" instead. "Shared with me": a row per record (`contacts-shared-open`) that opens `/shared` with the
  grant's id through `useOncePerFocus`, and "I have a code" (`contacts-have-code`). One form is open at a time. A
  failed read shows `contacts.offline` with Try again and lists nothing from memory.
- `app/shared.tsx`: the record under the name its owner chose (`shared-title`), marked read-only, or "You can write"
  when `writing` is not `no`. An id that is not a UUID reads as no access and calls nothing. It reads on every focus,
  when the app comes back from the background or the network returns (`useOnResume`) and on Refresh
  (`shared-refresh`), keeps the answer in component state, and shows only the newest read: a null answer shows
  `shared.gone` and nothing of the record, with any open form, and a failed read takes the earlier answer off the
  screen too, a sheet form, the day's medications, a list entry being edited and an open summary with it, while a moment or a new list entry being written stays, with Try again under `shared.offline` for a network failure and `shared.failed` for any other,
  such as an answer this build cannot read. It takes the viewer's own red-flag check from `useRedFlagCheck` outside
  `SharedProvider` and hands it to `CareArea`. "Stop seeing this record" (`shared-leave`) asks first, ends the grant and
  goes back.

## Care log (`src/care/`, `src/app/care-log.tsx`)

The person's side of the care record: the daily sheets their contacts filled, the medication list they and their
contacts keep with what was noted for each medicine, the difficult moments contacts wrote,
what repeats in those and the summary of all three for a visit ([`architecture.md`](architecture.md#the-care-log), [`database.md`](database.md#the-care-log),
[the daily sheet](database.md#the-daily-sheet), [the medications](database.md#the-care-records-medications)). All
are the person's own data, read online, with no local mirror
and no outbox; a contact never reaches this module's repositories or hooks.

- `index.ts` re-exports `momentPatterns` and its types from `supabase/functions/_shared/carePatterns.ts`, and
  `careSummary` and its types from `supabase/functions/_shared/careSummary.ts`, as `src/insights/` does for the
  insights.
- `careLogRepository.ts`: `fetchCareLog(since)` selects the owner's moments from `since` (the window's first day, which
  the caller computes) by eleven named columns, all within the column grant and never `author_contact_id`, newest first, and parses
  each with `parseMoment`; a row of another shape fails the read. It never caches, since only the hook knows whose
  answer it is. `readCachedCareLog`, `writeCachedCareLog` and `removeCachedCareLog` keep the last live list per account
  under kv `carelog.<userId>`, and `readCareLogSeen` and `writeCareLogSeen` the newest moment the owner looked at under
  `carelog.seen.<userId>`; only the sign-out cleanup in `SyncProvider` calls `removeCachedCareLog`, which removes both,
  the daily sheets' copy and the medication list's with its answers'.
- `careDailyRepository.ts`: the owner's own daily sheets. `fetchCareDays(since)` selects them from `since` by eight
  named columns, all within the column grant and never `author_contact_id`, newest first, and parses each with
  `parseCareDay` into an `OwnCareDay`, a `SharedCareDay` plus `authorLabel`, what the owner called the contact who
  saved it last; a row of another shape fails the read. `removeCareDay(localDate)` calls `remove_care_day` without a
  grant, online, and answers whether a sheet was removed. `readCachedCareDays`, `writeCachedCareDays` and
  `removeCachedCareDays` keep the last live list per account under kv `careday.<userId>`; only `removeCachedCareLog`
  calls the last. A row comes from the server under its column names and from the copy under the phone's, and the
  column wins when it is there at all: a null it carries (a sheet with no answer about the head) is an answer, not a
  missing field. The same file holds the owner's medication list and its answers. `fetchCareMedications()` selects
  every entry by six named columns, never `author_contact_id`, by name, the retired ones included, into
  `OwnCareMedication` (a `SharedCareMedication` plus `authorLabel`, null when the owner saved it).
  `fetchCareDoses(since)` selects the answers from `since` by five named columns, newest first, into `OwnCareDose`
  (a `SharedCareDose` plus `authorLabel`); it reads page by page, asking for 1,000 rows a page (the API's cap on one
  answer) in an order that names every column of the key, until an empty page. The next page starts after the rows
  received, so a server that gives fewer is still read whole, and a row met twice, because someone wrote between two
  pages, is kept once. A row of another shape or a failed page fails the whole read. `saveCareMedication(entry)` calls `save_care_medication`
  without a grant and answers a `ListOutcome`, `removeCareMedication(id)` calls `remove_care_medication`, and
  `removeCareDose(key)` calls `remove_care_dose` without a grant; all three are online calls, with no outbox.
  `readCachedCareMedications`, `writeCachedCareMedications`, `readCachedCareDoses` and `writeCachedCareDoses` keep
  the last live read per account under kv `caremeds.<userId>` and `caredoses.<userId>`, and
  `removeCachedCareMedications` removes both; only `removeCachedCareLog` calls it.
- `useCareLog.ts`: `useCareLog(userId, today, windowDays)` shows the copies on this phone at once, then reads the
  moments, the daily sheets (`days`, from the same first day) and the contacts on every focus and resume. It counts
  the contacts who can write moments now (`writers`: active writers whose grant covers the moments, so one on the
  text from before the daily sheet still counts) and those who can also fill the daily sheet (`dailyWriters`: their
  grant covers the daily part), each null when it could not ask. `live` is true only when both reads succeeded, and
  `reading` while a read is on its way, when what is shown, live or not, is from before it; an
  answer that settles after the account changed is dropped, and a live answer is written back to the copies.
- `useCareMedications.ts`: `useCareMedications(userId, today, windowDays)` does the same for the list and its
  answers: the copies on this phone at once, then both reads on every focus and resume, the answers from the window's
  first day (`firstDay`, which `useCareLog.ts` exports). `live` is true only when both reads succeeded and `reading`
  while a read is on its way, a failed read
  keeps the copy on screen and gives `readError`, an answer that settles after the account changed or after a newer
  read was asked for is dropped, and only a live read is written back to the copies.
- `CareLogCard.tsx`: Today's card (`today-carelog`, under `today.carelog.title`): how many moments in the last 90 days,
  how many since the owner last looked, "No one can write in your care record yet" with "Choose who can write" (to
  `/contacts`) when no contact can, and the row that opens `/care-log`. One more line is about the daily sheet: when
  someone writes moments and no grant covers the daily part, "No one can fill the daily sheet yet" with "Review what
  they can see" (`today-carelog-sheet-nobody`, to `/contacts`); otherwise, on a live read, whether today's sheet is
  written (`today-carelog-sheet`). Offline it says neither. Without the `carelog` module it renders nothing.
- `PatternBlock.tsx`: "What repeats": `momentPatterns` over the moments shown, the line that patterns show after five,
  or "Nothing has come up three times yet", then each line ("Evening: 9 of 20", `<testID>-<group>-<key>`) and the
  footer, worded for the person (`own`) or for a contact. `careLabel` turns a catalog key into words and leaves out a key
  this build does not know rather than show it raw.
- `MomentRow.tsx`: one moment: its day, part of the day, kinds and how much it affected the person, what came before,
  what helped, how long, the note, who wrote it, and an optional Delete (`RemoveAsk`).
- `DayRow.tsx`: one day's sheet: its day, the answers that were given (sleep, eating and drinking on one line, signs
  of pain and the fall with its blow to the head on another), who saved it last when the caller passes `author`,
  which only the owner's screen does, and an optional Delete. The shared record reuses it without either.
- `MedicationList.tsx`: the care record's medication list, one component for the person's own list, a writer's
  editable one and a read-only one: the entries on the list by name (`<testID>-entry`: the name, the dose text,
  "since" its month), then the retired ones under "Retired" with the day each was retired, with its year when that is
  not the current one. Given `authors`, which only the person's own screen passes, each entry also shows the label of
  the contact who saved it last. It reads and saves through
  its props and imports no repository. Given `edit` (`ListEditing`: `checkText`, `onSave` and, for the person only,
  `onRemove`), each entry on the list has Edit (`med-edit`) and Retire (`med-retire`), each retired one "Put back on
  the list" (`med-restore`), and, with `onRemove`, Delete (`med-remove`, then `med-remove-confirm`, a `RemoveAsk` that
  says everything noted for the entry goes too). Add (`med-add`) opens the form: the name (`med-name`, required, at
  most `medications.nameMax`), the dose as the prescription says (`med-dose-text`, optional, at most `doseTextMax`),
  the month and the year it is taken since (`med-since-month`, `med-since-year`, both or neither, from 1900 and not
  after the owner's current month) and, when an entry is being edited, a line saying to retire it and add a new one
  when the dose changed. Save (`med-save`) makes the name and the dose text one line each (a tab or a line break
  pasted in becomes a space), runs `checkText` over them and sends the name, the dose text and the month under an id
  made once (`expo-crypto`), so a retry after a failure is the same entry. The form's save says nothing about
  `retired`: only Retire and "Put back on the list" send it, so a form opened before someone retired the entry does
  not put it back. `full` says the list holds its 30 (`med-full`), and `refused`, `limit`, offline and any other
  failure each say so in the list's own words (`care.med.refused`, `care.med.offline`, `care.med.error`) and keep
  what was typed. An entry being edited that is gone at the next read closes its form, since saving it would bring it
  back with nothing noted for it. `onTyping` tells a contact's
  screen that a new entry is being typed, and `formOnly` renders that form with nothing of the record around it.
- `DoseRow.tsx`: `DoseRow`, one answer on one line (the day, the part of the day, the medicine's name and the
  answer), with who noted it last when the caller passes `author`, which only the owner's screen does, and an optional
  Delete. `doseLines` orders the answers as a screen lists them, the newest day first, then by the part of the day,
  then by name, and leaves out one whose entry is not in the list read with it. `DoseRows` draws thirty and thirty more
  at each tap of "Show more" (`<testID>-more`), so a screen never draws the whole window at once. The shared record
  reuses it with no author and no Delete.
- `RemoveAsk.tsx`: the Delete on an entry of a care record, shared by `MomentRow`, `DayRow`, `DoseRow`,
  `MedicationList` and the sheet form: it asks first, says so when nothing was removed and leaves the row to the next
  read. `RemoveControl` is its two `testID`s and the call.
- `summaryText.ts`: `summaryText(summary, settings, t, locale)`, one pure function that turns a `CareSummary` into
  the lines both the screen and the PDF show (`SummaryText`): the period ("Nov 11 to Dec 10, 2026"), who wrote it and
  that it is not a diagnosis, for the moments and for the daily sheet a title with the total and either their lines
  or the one line of a part with nothing, for the medications the three answers as columns and one row per entry
  (its name, dose text, "since" its month and the day it was retired, then its three counts), and the day it was
  made. A catalog key becomes words through `careLabel`.
- `SummaryPage.tsx`: the summary on screen, for the person's route and for the shared record: the title its caller
  gives, the period, the line on who wrote it, a chip per period of the pack's `summary.periods`
  (`summary-period-30`, `summary-period-90`) that hands the choice back through `onPeriod`, the three parts
  (`summary-moments-total`, `summary-days-written`, a `summary-med-row` per entry with its counts in words) and the
  day it was made; a part with nothing shows its one line (`summary-empty-moments`, `summary-empty-sheet`,
  `summary-empty-medications`). It draws an answer already computed and imports no repository, file, sharing or
  print code.
- `summaryHtml.ts`: `summaryHtml(summary, settings, t, locale)`, the same lines as one HTML document for the PDF, in
  the language of `t`. Every word goes through `escape`, which first drops the marks that turn the reading order
  around (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069), so a name cannot print the dose beside it
  backwards, and then escapes `&`, `<`, `>` and both quotes, so markup typed into a
  medicine's name or dose text is text on the page. The elements are a fixed set (`html`, `head`, `meta`, `title`,
  `style`, `body`, `h1`, `h2`, `p`, `div`), the only attributes are `lang`, `charset`, the viewport's and `class`,
  and there is no script, no link and nothing to load. The style is in the document: black on white, sizes in
  points, no percentage anywhere in the string, a 36-point `@page` margin, and the medication rows in a CSS grid
  whose name column can shrink below its longest word and wraps (`overflow-wrap: anywhere`), so the three counts stay
  on the page; a list too long for one page runs onto the next and nothing is clipped. The page carries no name of
  the person and no author.
- `summaryFile.ts`, for the person's route alone: `shareSummary(html, to, region, title)` answers `shared`,
  `unavailable` (the phone cannot share, and no file is made) or `failed`. It removes any earlier summary, prints the
  HTML to a PDF with `expo-print` at the paper of the region and 36-point margins, moves the printer's file (never a
  copy) to `nimbo-summary-<to>.pdf` in the cache directory, `to` being the period's last day and refused unless it is
  a date, and opens the share sheet with `expo-sharing` (`application/pdf`, `com.adobe.pdf` on iOS). A print or a
  share that fails runs `removeSummaries` at once, which also takes what the printer left in its own folder. After
  a share, an iPhone's sheet answers when it closes, so the file is removed then (`Platform.OS === 'ios'`); on
  Android the sheet answers when an app is chosen, and that app may read the file after, so there it stays until the
  summary is opened again, the next file is made, sign-out or deletion
  ([`architecture.md`](architecture.md#the-care-log)). `paperFor(region)` is
  Letter (612 by 792 points) for the fifteen regions in `LETTER_REGIONS` and A4 (595 by 842) for any other and for
  none.
- `app/care-log.tsx`: "Care record" (`care-log-back` to leave). Once the moments are there, from a live read or from the copy, "Summary for the visit"
  (`care-summary-open`) opens `/care-summary`. Then the daily sheets, under "Daily sheet": each
  one (`care-log-day`) with the label the person gave whoever saved it last and, while the list is live, Delete
  (`care-log-day-remove`, then `care-log-day-remove-confirm`), which calls `removeCareDay` and reads the record
  again; with none it says so. Then "Medications" (`useCareMedications`): "List" (`care-meds-open`), which opens
  `/care-medications`, and what was noted in the last 90 days (`care-log-dose`, `DoseRows`), each with the label the
  person gave whoever noted it last and, while the list is live, Delete (`care-log-dose-remove`, then
  `care-log-dose-remove-confirm`), which calls `removeCareDose` and reads the list again; with nothing noted it says
  so. Then "Difficult moments": the count (`care-log-count`), the pattern block
  (`care-log-pattern-<group>-<key>`) and each moment (`care-log-moment`) with the label the person gave its author and
  Delete (`care-log-remove`, then `care-log-remove-confirm`), which removes it and reads the record again. Looking at a live
  list marks its newest moment as seen. Offline it shows the copies with a notice and no Delete; with no copy and no
  connection it says it could not load, with Try again.
- `app/care-medications.tsx`: "Medication list" (`care-meds-back` to leave), for a signed-in account that follows the
  care record, and nothing otherwise. It shows `MedicationList` (`care-meds`) over `useCareMedications`, with the
  label of the contact who saved each entry last (`authors`). While the
  read is live the person adds, edits, retires, puts back and deletes: a save calls `saveCareMedication` after their
  own red-flag check (`useRedFlagCheck`) on the name and the dose text, a delete calls `removeCareMedication`, and
  each reads the list again. Offline it shows the copy on this phone with a notice and every control off; with no
  copy and no connection it says it could not load, with Try again.
- `app/care-summary.tsx`: "Care summary" (`care-summary-back` to leave), for a signed-in account that follows the
  care record, and nothing otherwise. It reads through `useCareLog` and `useCareMedications` over the care record's
  window, counts with `careSummary` for the chosen period (30 days at first) on the phone's today, and shows
  `SummaryPage` (`care-summary`); choosing 90 days counts again from what was already read. On opening it removes
  the file an earlier visit left (`removeSummaries`). While the period holds something, "Share as a PDF"
  (`summary-share`) builds the HTML of the page that is shown and calls `shareSummary` with the phone's region
  (`getLocales()`); a second tap while the file is being made does nothing, and a failure or a phone that cannot
  share says so. Share works only while every read of this visit succeeded and none is on its way: with any of them on the copy on this phone
  the page shows under the care log's offline notice, Share is off and one line says why (`summary-offline`), and
  while a read is in flight (`reading`), as when the app comes back to the foreground days later and the page still
  shows the earlier read under a later date, Share is off until the read lands, with no line. With
  no copy and no connection it says it could not load, with Try again. If the account signed out or was deleted
  while the file was being made, the file is removed again, since the cleanup ran before it was there.

## Caring for someone (`src/strain/`, `src/app/carer-check.tsx`, `src/app/support.tsx`)

The side of the one who accompanies a person ([`architecture.md`](architecture.md#caring-for-someone),
[`database.md`](database.md#caring-for-someone)). The weekly check is the user's own data, local first like a habit
day; the record they help with is someone else's and is only read online.

- `carerCheckStore.ts`: `saveCarerCheck(userId, check)` writes the week's mirror row under its Monday and queues one
  `save_carer_check` with the four answers under their column names, in one transaction, so a check answered offline
  is sent later; answering the same week again replaces the row. A day that is not a Monday or an answer outside 0 to 2
  is a `RangeError` that writes and queues nothing. `useCarerCheck(userId, weekStart)` reads that week's check for the
  user, null when it is not answered, and follows a save. An answer is its place in the pack's list (`Answer`: 0 no, 1
  sometimes, 2 often).
- `CarerCheckCard.tsx`: Today's card (`today-strain`, "How are you, this week", "4 questions. Only you see them."):
  "Answer" until this week's Monday has a check, then "Answered this week. You can change it."; a check from an earlier
  week does not count.
- `AccompanyCard.tsx`: "The record you help with": reads `fetchSharedWithMe` on every focus, keeps the answer in
  component state and shows only the newest read; each record is a row (`today-accompany-open`) that opens
  `/shared?id=<grant id>`, and with none, or offline, a line says so and "I have a code" (`today-accompany`) opens
  `/contacts`. It imports no store and writes nothing.
- `SupportCard.tsx`: "People who can help" (`today-support`), which opens `/support`.
- `app/carer-check.tsx`: "How are you, this week" (`strain-back` to leave): the intro ("About you, not the person you
  look after. Only you see your answers."), then each of the pack's questions shown above its three answers
  (`strain-q-<question>-<answer>`); a question or answer this build has no words for is not asked. The week is the
  phone's today's Monday; a week already answered opens with its answers, so changing one keeps the rest. Save
  (`strain-save`) waits for all four; then `strain-done` shows one plain line, a button to the support page and "I need
  help now" (`strain-help-now`), which is also on the questions before anything is answered and calls
  `showUrgentInfo`. No number, score or band appears.
- `app/support.tsx`: "People who can help" (`support-back` to leave): the intro, the international directory under its
  own name (`support.source.directory`) with "Open the directory" (`support-directory`, `Linking.openURL` on the
  pack's `directoryUrl`), a crisis line (`support-crisis`, dialled with `dial`) only when the phone's region
  (`phoneRegion`) is in the pack's `crisisLines`, and "I need help now" (`strain-help-now`). No association is named.

## Premium (`src/premium/`)

`usePremium()` asks `has_premium` for the signed-in user and keeps the last answer in the kv store under `premium.<userId>`, so an
offline launch shows the last answer; another user's cache is never read. `PremiumGate` renders its children for a premium user and a
quiet invitation (`premium.title`, `premium.body`, no price) for everyone else, and nothing while a first answer is out with no cache. The hook caches the last answer per user and refreshes only on mount or a user change; the server check is the authority. No feature is gated yet.

## Test helpers (`src/test/`)

`authMock.ts` stands in for `AuthProvider` in screen suites, `syncMock.ts` for `SyncProvider` and `pushClientsMock.ts` for
`src/push/pushRegistration.ts` in suites that render the root layout, and `reanimatedMock.ts` replaces Reanimated under Jest. `sqliteNode.ts` is
expo-sqlite's synchronous API over `node:sqlite`, and `localDbTest.ts` empties the local store and
inserts mirror rows ([`testing.md`](testing.md)). `datetimepickerMock.ts` stands in for the native date-time picker (a view that
keeps its props, so a test can call `onValueChange`), `episodeSeed.ts` makes attacks through the episode store, and
`dictation.ts` drives the mocked speech recognizer (its events, a heard transcript, a press that settles).
`fileSystemMock.ts` and `printMock.ts` stand in for `expo-file-system` and `expo-print` ([`testing.md`](testing.md#app)).
`conditionFixture.ts` re-exports the fixture packs `checkinOnly` and `episodesAndCabinet` for
`<ConditionProvider pack={…}>`, and exports `migraine` (the migraine pack narrowed to every module it declares),
`migraineEpisodes` (its episode settings), `brainHealth` (the brain health pack narrowed to `habits`), `careRecord`
(the care record pack narrowed to `carelog`) and `caregiving` (caring for someone's pack narrowed to `strain`) for the
helpers and store calls that take a pack or a module's settings.
`renderFollowed.tsx` is Testing Library with migraine in view, for a suite that renders below the provider
([`testing.md`](testing.md#the-condition-seam)).
