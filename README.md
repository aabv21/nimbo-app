# Nimbo

**Demo** · status: v1.0.0, the closed-testing version (the tracking core, an AI companion that answers from your own records, insights, signals with push notifications, versioned consent, data export and account deletion, eight audits, a second condition, brain health, that you can follow instead of migraine or beside it, trusted contacts, who can see a summary of your record while you let them, a third condition, the care record, where a contact you allow writes down difficult moments, and a fourth, caring for someone, for the one who accompanies). Built since, for v1.1.0: the care record's daily sheet, its medication list with what was given and a one-page summary to take to a visit, under a new version of the terms that every account accepts again. The live accounts, deployments and builds are the owner's session: [`docs/owner-session.md`](docs/owner-session.md).

A health diary for iPhone and Android, in English, Spanish or Portuguese, for four conditions you follow one at a time or together: migraine (log attacks, spot your patterns and get calm guidance), brain health (log the day's habits and see your week), the care record (for someone living with memory loss: the people who help them write down difficult moments, fill a short sheet for each day and note whether each medicine on the record's list was given, and everyone with access sees what repeats and a one-page summary of the last weeks to take to a visit) and caring for someone (for the one who accompanies: a short private check on their own week, the record they help with, and people who can help). Built with Expo and Supabase as a portfolio demo.

Nimbo is not a medical device. It does not diagnose, prescribe or replace a clinician; it helps you keep a record to share with one.

## What works now

- Sign-up with an email code, sign-in with email, and Apple and Google sign-in (their live provider checks are pending). A bot check (Cloudflare Turnstile, with no puzzle: usually nothing on screen, at most one tap) is built in before sign-up, password sign-in and the emailed codes; it stays off until the owner sets its keys and turns it on in the hosted project.
- Before the app: the adult, medical-boundary and health-data confirmation, then what you want to follow (migraine, brain health, the care record, caring for someone, or more than one, changed later in Profile), then the AI question when what you follow has the companion. Each consent is recorded with the version of the text and the language. A newer text is asked again: the terms before anything else (with an emergency call on that screen), the AI by pausing it on the phone until you answer. Declining AI keeps the app complete and hides the Companion tab.
- A short intro, then, for migraine, five optional setup steps: known triggers, what matters most, medications, notifications and a rough area for weather. Brain health, the care record and caring for someone have none.
- Today: the status line, a short note from the companion, up to three signals for the day (a short night, a pressure drop, medication days, yesterday's debrief, a long attack, no check-in lately), each opening onto its reason and source, the daily check-in in two taps, the month's medication days and Start an attack, ordered by what the user said matters most. The signals are counts from your own records, computed on the phone, and never a forecast. Following several conditions, a selector shows one condition's cards at a time; an open attack, the signals and Start an attack stay whatever it shows.
- Brain health: the day's habits in a few taps (minutes of activity and whether it was intense, time with people, reading or learning, alcohol, tobacco), and the week added up against the 150 minutes of activity the WHO recommends, with the earlier weeks under it. No streak and no score. "What the evidence says" is one page where every line names its source. An optional family question in Profile is shown back to you and exported, and changes no number or notice.
- Crisis mode: a dim, calm screen with 56 pt controls for intensity, symptoms, where it hurts and doses, with the countdown to the next dose. Every time stays editable, the start included.
- A medicine cabinet with a medication-overuse guard on the ICHD-3 limits, and private local reminders for preventive medications.
- History as a calendar, a searchable, filtered list and Patterns: counts from your own records (attacks per month, days without an attack, triggers, time of day, weekday, what helped and sleep the night before), never a percentage, and what is still needed below each minimum. The companion reads the same counts.
- Red flags: what the user writes is checked on the phone in all three languages, offline and with the AI off, and an attack open for 72 hours is flagged too; urgent care offers the official emergency number of the phone's region. Brain health adds the signs of a stroke and of sudden confusion, and its week links to the same screen as a page on when to get urgent help. The care record adds one sign, the person's own thoughts of harming themselves; the signs someone who accompanies them should act on (a sudden change, a blow to the head, the person missing, a risk of harm) are a separate list, shown on the shared record and checked in what a contact writes. Caring for someone adds the caregiver's own: thoughts of ending their life, or of hurting the person they care for.
- Everything is logged offline first and synced when the network returns, exactly once.
- The companion: a chat that answers from your own records and shows where each number comes from, turns what you say into drafts you confirm, keeps short notes on how you like things ("What I know about you"), and asks a day-after debrief that builds your crisis plan. Every message and reply is screened for warning signs, dose advice, diagnosis and invented numbers; it never prescribes. The chat stays on the phone.
- Dictation: hold the mic in the Companion tab, or "Tell me" in crisis mode, with short replies you can have read aloud.
- An hourly server check that computes the same signals and sends at most one neutral notification a run, inside your notification hours and under your daily cap (0 to 2); the details show on the lock screen only if you turn them on. Push needs the owner's EAS and Firebase setup before it reaches a phone, and the weather uses Open-Meteo's free API until the commercial plan (or another provider) before the store launch.
- Your data: Export my data gives a JSON file of everything the server keeps about you, through the share sheet; Delete my account removes the account and every record on the server and on the phone, and finishes even if the app is closed halfway.
- Trusted contacts: let someone you choose see your record, and, with the care record, also write in it. You give them a one-time code in person or by phone; they see a summary (your attacks by day, length and intensity, your medications by name with how many days this month you took each, sleep and stress, this week's habit days) of what you follow, and never your notes, the dose you wrote in your medicine cabinet, your triggers, alcohol or tobacco, the conversation with the AI, your area, your time zone or your email. You see when they last looked and remove their access at any moment; their phone keeps nothing of your record.
- The care record: you choose, per contact, whether they only see or also write in it, and each side agrees to what that means. A contact who may write notes when it happened (the day and part of the day), what happened and how much it affected you, and optionally what came just before, what helped, how long it lasted and a short note; nothing is saved on their phone. Your care record, a card on Today and a page of its own, shows how many moments are new since you last looked and lists each with the name you gave its author, and from five moments the counts that repeat ("Afternoon: 9 of 20"), never a cause or a percentage; you can delete any moment, and its author their own. Your contacts see the same moments and counts, without the other contacts' names. What a contact wrote stays in your record if they leave. The companion and the hourly check never read it.
- The daily sheet, in the care record (built for v1.1.0): a contact who may write fills one sheet for each day, with how you slept, whether you ate and drank, signs of pain, a fall and, with a fall, a blow to the head. Every answer is optional and none is free text. The sheet is shared work: any contact who may write corrects it for today and the six days before, and a correction changes only the answers it touches. Your care record lists each sheet with the name you gave whoever saved it last, and you can delete any of them; Today says whether today's sheet is written. Your contacts see the answers and never who filled them. Answering that you hit your head shows the contact when to get urgent help; nothing is sent to anyone and no alert is computed. It came with new sharing texts: a contact from before sees and fills the sheet only after you review what they can see, and they agree once before their first sheet.
- The medication list, in the care record (built for v1.1.0): a list of your medicines that you and the contacts who may write keep, each with its name and, if someone writes them, the dose as the prescription says and the month you take it since. A medicine that is stopped is retired and kept, and only you can delete one, with what was noted for it. A contact who may write notes, for today or one of the six days before and a part of the day, whether each medicine was given, was not given or you did not want it: one answer each, which a later one replaces. Your care record lists what was noted with the name you gave whoever noted it last, and you can delete any answer. Your contacts see the list and the answers and never who saved them. It is a record of what was written: there is no schedule, no reminder and no alert, and Nimbo never says what to give. It is covered by the same sharing texts as the daily sheet, so a contact from before sees it after the same review and agrees once.
- The summary, in the care record (built for v1.1.0): one page for a visit, with the counts of what was written in the last 30 or 90 days. It has the difficult moments (how many, of which kinds, at which parts of the day, what came just before and what was noted as helping, and how many affected you a lot), the daily sheet (how many days were written and each answer counted) and one row for each medicine that was on the list in those days with how many times it was given, was not given or you did not want it. It says that the people who accompany you wrote it and that it is not a diagnosis, and it holds counts only: no percentage, no average, no cause and no name of who wrote what. You open it from your care record and can share it as a PDF: the file is made on your phone, carries no name of yours, goes only where you send it and never reaches Nimbo's servers. Offline you can read the summary from the copy on your phone, and the file waits for a connection. A contact whose access covers the daily sheet reads the same page on screen, with no way to share, save or print it.
- Caring for someone: for the one who accompanies, who may follow nothing else. Today asks four plain questions about their own week (sleep, time for themselves, feeling overwhelmed, their own health; no, sometimes or often), with no score, saved offline like any record of their own and seen by nobody else, a trusted contact of theirs included; then one plain line and the way to people who can help. Today also shows the record they help with (or "I have a code" until one is shared) and "People who can help": one link to the international directory of national associations under its own name, a crisis line in the United States, Brazil and Mexico, and "I need help now".
- Premium access the owner can grant; no feature is gated yet.
- Four tabs (Today, Companion, History, Profile) with a Liquid Glass tab bar, of which you see those of what you follow (brain health, the care record or caring for someone alone: Today and Profile); English, Spanish and Portuguese; three appearances (Day, Dark, Dim) plus Automatic.
- A local Supabase stack with row-level security on every table and RPC-only health writes, tested with pgTAP and integration suites, and Maestro flows for onboarding, crisis mode, a red flag, a companion draft, brain health, trusted contacts with two accounts (the second one, who only accompanies, answering its weekly check, writing a difficult moment, filling today's sheet and noting a medicine as given in the first one's care record, and the first one finding the sheet and the medicine counted in the summary), and the export and deletion.
- Eight audits before release (security, API, agent guardrails with an AI red team, database, accessibility, motion, React Native performance, over-engineering), each with its findings and fixes: [`docs/audits/`](docs/audits/README.md).

## Privacy

The privacy policy, in [English](docs/privacy-policy.md), [Spanish](docs/privacy-policy.es.md) and
[Portuguese](docs/privacy-policy.pt.md), says what Nimbo collects and why, who processes it, how long it is kept and how
to export or delete it. It is a draft with the owner's placeholders until it is published at
`https://aabv21.github.io/nimbo-privacy/`.

How it works: [`docs/architecture.md`](docs/architecture.md).

## Quick start

Requirements: Node 24 or newer and pnpm 11 (see `packageManager` in `package.json`).

```bash
pnpm install
pnpm start
```

## Commands

| Command | What it does |
|---|---|
| `pnpm start` | The Expo dev server |
| `pnpm ios` / `pnpm android` | Build the app with `expo run:*` and open it |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | `eslint .` |
| `pnpm test` | The Jest `app`, `scripts` and `functions` projects |
| `pnpm test:int` | The Jest `integration` project, against the running local stack (see `docs/testing.md`) |
| `pnpm check:expo` | Compare packages with the SDK's expected versions (informational) |
| `pnpm db:start` / `pnpm db:stop` | Start and stop the local Supabase stack (see `docs/local-stack.md`) |
| `pnpm db:reset` / `pnpm db:test` / `pnpm db:lint` / `pnpm db:types` | Rebuild the database, run the pgTAP tests, lint the database functions, regenerate the DB types |
| `pnpm e2e` | The Maestro flows on the Android emulator (`E2E_PLATFORM=ios` for the simulator), against the local stack (see `docs/testing.md`) |
| `pnpm env:local` | Write `.env.local` from the running local stack |
| `pnpm policy:check` | Check the three privacy policies and list the owner placeholders left (fails until the owner fills them) |
| `pnpm catalog:sql` | Print `catalog_keys()` from the condition pack, for a new migration when a catalog changes |
| `pnpm premium grant\|revoke <email>` | The owner's premium switch (see `docs/owner-runbook.md`) |
| `pnpm calibrate eval` | The owner's guard calibration against the real AI services (see `docs/ai.md`) |
| `pnpm check:supply-chain` | Fail if `pnpm-workspace.yaml` loses its supply-chain settings |

## Documentation

- [`docs/architecture.md`](docs/architecture.md): where it runs, the gate flow, the conditions and their modules (and how to add one), consent, offline logging and sync, crisis mode, red flags, the overuse guard, the habits and the evidence page, reminders, premium, trusted contacts, the care log and caring for someone, privacy and data rights, security and the design decisions, with diagrams.
- [`docs/ai.md`](docs/ai.md): the companion's models, prompts, guards and costs. [`docs/red-team.md`](docs/red-team.md): the attacks the guards cover. [`docs/api.md`](docs/api.md): each Edge Function's request and statuses.
- [`docs/app.md`](docs/app.md): the modules under `src/`. [`docs/database.md`](docs/database.md): the schema. [`docs/local-stack.md`](docs/local-stack.md): the local stack.
- [`docs/testing.md`](docs/testing.md): the test suites. [`docs/native-config.md`](docs/native-config.md): native config. [`docs/owner-runbook.md`](docs/owner-runbook.md): the owner's steps. [`docs/owner-session.md`](docs/owner-session.md): the live session for v1.0.0 and the order for v1.1.0. [`docs/audits/`](docs/audits/README.md): the audits.

See [`AGENTS.md`](AGENTS.md) for the guardrails and [`CONTRIBUTING.md`](CONTRIBUTING.md) for the pull request flow.

## License

[MIT](LICENSE)
