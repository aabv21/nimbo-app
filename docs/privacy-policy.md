<!-- Draft, not legal advice until a lawyer reviews it. `pnpm policy:check` lists the placeholders the owner fills before publishing. -->

# Nimbo privacy policy

English · [Español](https://aabv21.github.io/nimbo-privacy/es/) · [Português](https://aabv21.github.io/nimbo-privacy/pt/)

Version 2026-12-27 · Last updated 2026-12-27

<a id="summary"></a>
## In short

Nimbo is a health diary with an optional AI companion. You choose what to follow: migraine, brain health, the care record, caring for someone, or more than one. For migraine it records your attacks, medications and daily check-ins, shows them back to you and describes patterns in them. For brain health it records a few daily habits and adds up your week. In the care record, the people you trust and allow to write note difficult moments you go through, fill a short sheet for each day and, with you, keep a list of your medications and record whether each was given, and you and they see what repeats and a one-page summary to take to a visit. If you look after someone, caring for someone gives you a short weekly check on how you are, which only you see. Nimbo is not a medical device: it does not diagnose, treat or prevent any condition, and it does not replace a health professional.

This page explains what Nimbo collects, why, where it is kept, who processes it, how long it is kept and how you use your rights. In short:

- What you record in Nimbo is health data. Nimbo stores it only with your specific consent.
- The AI companion is a second, separate choice. Without it, nothing goes to an AI service.
- Your data is never sold, never used for ads and never analyzed for anyone else. Nimbo has no ads, no analytics and no tracking.
- You can export your data or delete your account from the app at any time, or by email.

Questions go to [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com).

<a id="controller"></a>
## Who is responsible

The controller of your data is Andres Buelvas, Colombia, who builds and runs Nimbo. Contact: [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com).

The data protection officer (in Brazil, the “encarregado”) is Andres Buelvas, at the same address.

Nimbo is offered in the Latin American countries listed on its store page, Brazil included. It is not offered in the European Economic Area, the United Kingdom or Switzerland.

Nimbo is for adults. You confirm that you are 18 or older before you create an account. Nimbo does not knowingly collect data about anyone under 18; if an account turns out to belong to a minor, it is deleted.

<a id="health-data-consent"></a>
## Your health data and your consent

> **What you record in Nimbo is health data, a sensitive category of personal data.** That covers your attacks, your medications and doses, your check-ins (sleep, stress, water, caffeine, alcohol, meals, screen time and periods), your triggers and notes, the onboarding answers about your triggers and priorities, Nimbo’s notes about you, the signals computed from your records, your habit days (physical activity, time with people, reading or learning, alcohol and tobacco), the difficult moments and the daily sheets the people you allow write in your care record, its medication list and whether each medicine was given, your answers to the weekly check if you look after someone and, if you answer it, whether a close relative had migraine or dementia.
>
> **Nimbo stores them only with your specific consent**, which you give on the “Before you start” screen by ticking “I agree that Nimbo stores what I record about my health (episodes, medications, habits and check-ins) and what the people I allow write in my record, which is health data, on servers in the United States, to show it back to me and find patterns.” Nimbo uses them only to keep your diary, show it back to you, compute your patterns and signals, warn you about medication overuse and remind you of your preventive medication.
>
> **The AI companion is a second, separate consent**, on the “Nimbo’s AI and your health data” screen. Without it, none of your data goes to an AI service.
>
> **What saying no means.** Nimbo cannot keep a diary without storing it, so without the first consent there is no account. Without the second, Nimbo is still a complete tracker, without the Nimbo tab and dictation.
>
> **How to withdraw.** Turn off “Use Nimbo’s AI” in Profile to stop all AI processing at once. Deleting your account withdraws the first consent and deletes your data.

Your health data is never sold, never used for advertising or data mining and never shared to gain an economic advantage.

<a id="what-we-collect"></a>
## What Nimbo collects, and why

Nimbo collects only what each feature needs. For each kind of data, here is what it is, how it is collected, why and whether you must give it:

- **Your account.** Your email address and a password, which Supabase Auth stores only as a hash. If you sign in with Google, or with Apple on an iPhone, Nimbo receives the identity token that service issues for you, with your email address. Used to sign you in. Required.
- **Your settings.** Your language, time zone, appearance, reduced motion, the hours and the daily number of notifications, whether the lock screen shows details, and your onboarding answers (your priority, the triggers you already know and whether you track your period). Used to run the app in your language and time, and to time the signals. You choose each one.
- **Your approximate area, only if you allow it.** During setup, and later only when you tap “Use my area now” in Profile, Nimbo can read your location once, with the “while using the app” permission, and keeps it rounded to one decimal (a cell about 11 km across). It never keeps your exact position, and the app cannot request precise location on Android. Used only for the air pressure signal. Optional. You can erase it in Profile at any time, and if you stop following migraine, Nimbo erases it.
- **Your attacks.** When each started and ended, the intensity from 0 to 10, where it hurt, your symptoms and triggers, what you tried, what helped and what did not, your notes (up to 2,000 characters), whether you logged it by tapping, by voice or in the chat, and when you answered the day-after check. Typed or tapped by you. Used for your diary, History, patterns and the overuse guard.
- **Your medications and doses.** Each medication’s name, whether it is acute or preventive, its form and class, the dose text you write, the minimum time between doses, its schedule and whether you archived it; and each dose’s time, the attack it belongs to and whether it helped. Used for your medicine cabinet, the overuse guard, your patterns and the preventive reminders.
- **Your daily check-ins.** Your sleep time band and quality, your stress level, and whether you drank little water, had extra caffeine, drank alcohol, skipped a meal, had a heavy screen day or started your period. Tapped by you. Used for your diary and the signals.
- **What you follow.** Whether you follow migraine, brain health, the care record, caring for someone or more than one, and when you first chose. Used to show you only the screens of what you follow. Required: you choose at least one.
- **Your habit days, if you follow brain health.** For each day you log: the minutes of physical activity, whether it was intense, and whether you saw or talked to someone, read, learned or played something, drank alcohol or smoked. Tapped by you. Used only to show the day back to you and add up your week. They are never sent to the AI, and Nimbo computes no score, risk or prediction from them.
- **Your family history, only if you answer.** Whether a parent, brother or sister had migraine or dementia: yes, no or “I don’t know”. Used only to show it back to you, to put the family part of the evidence page first, and in your export, which is meant for your doctor. It changes no number, pattern or signal, and it is never sent to the AI. Nimbo never asks about genes or test results. Optional, and you can clear it.
- **Signals.** Short reasons computed by Nimbo’s code from your own records and, if you gave your area, the pressure forecast: for example a long attack, many days with medication in a month or a short night. They are reasons from your records, never predictions, risks or percentages.
- **The AI companion, only with your AI consent.** What it receives is described in the next section, [Nimbo’s AI](#ai). The server keeps only Nimbo’s short notes about you.
- **Your voice, only with the AI on and only while you hold the mic.** See [Nimbo’s AI](#ai). Nimbo never records or keeps audio.
- **Notifications, only if you allow them.** Your phone’s push token (the address push services deliver to), your phone type (iPhone or Android), when it was last registered and a fingerprint of a random code made on your phone, so only that phone can register or remove its token. If another account already holds your phone’s token, Nimbo proves your phone receives it with a one-time code sent as a silent notification; for that check the server keeps the token, your account and fingerprints of the code for up to 2 hours. To confirm delivery, the server keeps each notification’s receipt number and token for 2 days.
- **Trusted contacts, only if you invite someone.** You can let a person you choose see your record and, if you follow the care record, also write in it. Nimbo keeps what you call them, the name they see you by, what they can do (only see, or see and write in your care record), a fingerprint of the one-time code until it is used, when you invited them, when they accepted and when they last looked, and one line for each day they looked. They see a summary: your attacks (when, how long and how strong), your medications by name with how many days this month you took each, your check-ins of the last two weeks (sleep and stress), this week’s habit days (movement, time with people, reading or learning), the difficult moments in your care record with what repeats in them, its daily sheets, and its medication list with the dose written there and whether each medicine was given, with the care summary counted from those three, and only for what you follow. They never see your notes, the dose you wrote in your medicine cabinet, your triggers, alcohol or tobacco, your time zone, your conversation with the AI, Nimbo’s notes about you, your area, your email or who your other contacts are. Each side’s consent is recorded with the version of its text: the first (2026-12-11) covers seeing your record, the second (2026-12-12) adds the care record and, when you choose it, writing in it, and the third (2026-12-27) adds the care record’s daily sheet, its medication list with the dose written there and whether each medicine was given. A contact you invited under an earlier text sees and writes only what that text covered until you confirm the newer text for them, and a contact who writes agrees to the newer text before their first daily sheet or their first note about your medications. You change what a contact can do, or remove their access, in Profile at any time, and it holds from that moment. This is your own choice to share; it is not a legal document and gives no one authority over your decisions.
- **Your care record, only if you follow it.** The difficult moments that contacts you allow to write note in your record: the day and part of the day (never a time), what happened, how much it affected you, and if they add it, what came just before, what helped, how long it lasted and a short note of up to 280 characters. The note is free text about you, written by someone else; the app asks them to write only what they saw and no names of other people. Nimbo also keeps the name you gave the contact who wrote each moment. You see every moment and can delete any of them; a contact sees the same moments without the names of the others, and can delete the ones they wrote while they have access. Nimbo counts what repeats (for example “Afternoon: 9 of 20”), never a cause, a risk or a percentage, and nothing is sent to the AI. If a contact leaves, you remove their access, or they delete their account, what they wrote stays in your record under the name you gave them, without any link to them. A contact can write at most 30 moments a day.
- **The daily sheet in your care record.** One sheet for each day, filled by the contacts you allow to write: how you slept the night before, whether you ate and whether you drank (each with one of three answers), whether there were signs of pain, whether you fell and, if you did, whether you hit your head. Every answer is optional and there is no free text. A contact fills or corrects only your today and the six days before it. The sheet is shared work: another contact who can write can correct it, and Nimbo keeps the name you gave the contact who saved it last. You see every sheet with that name and can delete any of them, whatever its date. A contact whose access covers the daily sheet sees the answers and never who filled them, and one who can write can delete a sheet of those seven days. If a contact answers that you hit your head, the app shows them when to get urgent help; it alerts no one else. Nothing is computed from a sheet but the counts of the care summary (below), and nothing is sent to the AI. If a contact leaves, you remove their access, or they delete their account, the sheets they filled stay in your record under the name you gave them, without any link to them. A contact can save a sheet at most 200 times a day.
- **The medication list in your care record.** A list of your medications, kept by you and by the contacts you allow to write: for each one its name, the dose as the prescription says if someone writes it, since which month you take it and, if it was retired from the list, the day it was retired. The name and the dose are short free text, up to 60 characters each. Nimbo also keeps the name you gave the contact who saved each medication last. A contact who can write also answers, for a medication on the list, a day and a part of the day (never a time), whether it was given, was not given or you did not want it. There is one answer for each, a later one replaces it, and Nimbo keeps the name you gave the contact who answered last. A contact answers or corrects only your today and the six days before it. The list and the answers are shared work: you and any contact who can write can change or retire a medication of the list, and another contact who can write can correct an answer. Retiring a medication takes it off the list and keeps it with what was answered about it. Only you delete a medication from the list, and everything answered about it is deleted with it. You see every answer with that name and can delete any of them, whatever its date, and a contact who can write can delete one of those seven days. A contact whose access covers the daily sheet sees the list and the answers, and never who saved them. The list is a record of what was written: Nimbo sets no schedule and sends no reminder from it, and never says what to give or how much. Nothing is computed from it but the counts of the care summary (below), it alerts no one and nothing is sent to the AI. If a contact leaves, you remove their access, or they delete their account, the medications they saved and the answers they gave stay in your record under the name you gave them, without any link to them. The list holds up to 30 medications at a time, not counting the retired ones, and your record keeps up to 200 in all with the retired ones. Saving a medication or an answer counts toward the same 200 saves a day as a daily sheet.
- **The care summary.** One page with counts of what was written in your care record in the last 30 or 90 days: how many difficult moments there were, of which kinds, at which parts of the day, what came just before and what was noted as helping, and how many affected you a lot; how many days have a daily sheet and how many times each answer was given; and, for each medication that was on the list in those days, how many times it was given, was not given or you did not want it. It holds counts only: no percentage, no cause, no note and no name of who wrote what, and it says that it is not a diagnosis. Your phone counts it from the records it has just read; Nimbo’s servers store no summary. You see it in your care record, and a contact whose access covers the daily sheet sees the same page on their screen, where it is not stored and from where the app does not let them share, save or print it. You can share it as a PDF file: the file is made on your phone only when you choose to share it, does not carry your name, goes only where you send it, and Nimbo never receives it. It stays in the app’s temporary storage on your phone: on an iPhone until the share sheet closes, and on an Android phone until you open the summary again, sign out or delete your account. Nothing of it is sent to the AI.
- **Your weekly check, only if you follow caring for someone.** Once a week, four answers about your own week, not about the person you look after: whether you slept badly, went without time for yourself, felt overwhelmed or put off looking after your own health, each “No”, “Sometimes” or “Often”. Tapped by you. Used only to show the week back to you; Nimbo computes no score, level or prediction from it and never sends it to the AI. Nobody else sees it: not the person you look after, not the people you share your record with, and not anyone whose record you help with. It is kept on your phone and on the server like your other records, is in your export and goes when you delete your account. The page of people who can help opens an outside website, an international directory of associations, in your browser, and Nimbo sends it nothing.
- **Records shared with you, only if you accept a code.** If someone invites you, Nimbo keeps that you accepted and the days you looked, which that person sees. Their record is shown to you while you are online and is never stored on your phone. The care summary of their record is shown on your screen only: the app gives you no file of it. It is their data: do not copy it or show it to anyone unless they ask you to. If they let you write in their care record, what you write becomes part of their record: it is not stored on your phone, not even as a draft, it stays in their record after you leave or delete your account, and it is not in your own export. The daily sheet and the medication list are shared work: another person with access can correct what you filled in, change or retire a medication you saved and correct what you answered about one.
- **Usage counts.** How many companion messages, safety checks, dictated messages and data exports you used each day, how many wrong invitation codes you typed, and how many moments you wrote in someone’s care record and how many times you saved a daily sheet, a medication of the list or an answer about one in a care record, yours or someone else’s (one count for the three), to apply the daily limits.
- **Consent records.** Which version of this policy, of the AI text and of each sharing text you accepted, declined or withdrew, when and in which language, to prove your consent as the law requires.
- **Premium status.** Whether you have premium access, through a purchase or a grant from the owner, and until when.
- **The check that you are a person.** When you create an account, sign in with a password or ask for a code by email, Cloudflare Turnstile checks that the request comes from a person and not a program. Usually you see nothing; sometimes it asks you to tap a box. Cloudflare receives your IP address and technical details of your phone’s browser component. It never receives your email, your password or anything you record. Nimbo keeps none of it. Required for those steps; signing in with Google or Apple does not use it.

The phone also schedules your preventive medication reminders itself. A reminder shows “You have a note from Nimbo” unless you turn on lock-screen details, and nothing about it reaches a server.

What Nimbo does not collect: your exact location, your contacts, your photos, advertising identifiers or any data through analytics or tracking tools. Nimbo has no ads, no analytics and no tracking, and never sells your data.

### Legal bases

Nimbo relies on these legal bases:

- **Your specific consent** (LGPD art. 11 I): your health data and its storage in the United States, and separately the AI companion and its transfer abroad, and each trusted contact you invite to see your record or to write in it.
- **Your consent** (art. 7 I): your approximate area and notifications.
- **Providing the service you ask for** (art. 7 V): your account, sign-in and its emails, your settings and your premium status.
- **Legitimate interest in a safe service** (art. 7 IX): push ownership checks, notification receipts, usage counts, sign-in security logs and the check that you are a person.
- **A legal duty** (art. 7 II and art. 8 §2): consent records, which prove your consent.

<a id="ai"></a>
## Nimbo’s AI

The AI companion runs only if you say yes on the “Nimbo’s AI and your health data” screen, and you can turn it off in Profile at any time. When it is off, nothing goes to an AI service. If this text changes, the AI stays off on your phone until you read the new version and answer again.

When you send a message, your phone sends Nimbo’s server the recent turns of the conversation (up to 12 short messages), the app’s language, your local date and time zone, and whether you typed or dictated. To answer, the server may read facts from your records (dates, intensity, symptoms, triggers, medications, your patterns and signals) and Nimbo’s notes about you. It sends these to two services, from the server, never directly from your phone:

- **Anthropic.** Claude writes the replies. When TypeSafe is unavailable, Claude also does the safety check.
- **TypeSafe.** Jev checks your recent messages and the draft reply for warning signs and unsafe advice, with the facts from your records the reply was based on.

These services never receive your name, your email, your account id, your location or the ids of your records.

The conversation is stored only on your phone, which keeps the last 200 messages. The server keeps only Nimbo’s short notes, the ones you see in Profile → “What I know about you”, where you can delete any of them. Those notes stay if you turn the AI off, and you can delete them there.

Warning-sign words are also checked on your phone, in every language and with the AI off. If one matches, Nimbo shows you how to get urgent help and sends nothing.

Dictation uses your phone’s own speech recognizer. On an iPhone, it runs entirely on the phone. On Android, it runs on the phone when the language’s offline pack is installed; otherwise the phone’s default recognizer, usually Google’s, may receive the audio to transcribe it under its own terms. Only the resulting words reach Nimbo. Spoken replies use your phone’s own voices.

Anthropic and TypeSafe process this data in the United States. See [International transfers](#transfers).

<a id="where-it-is-kept"></a>
## Where your data is kept

Your account and records are kept in one Supabase project in the United States (Northern Virginia). Each row belongs to your account, and the database’s security rules let only your signed-in account read it. The app talks to the server over encrypted connections, and the hosting provider encrypts the stored data.

Your phone keeps a copy of your diary so Nimbo works offline, the changes not yet sent, the companion conversation and small caches. A care summary you share as a PDF is a file in the app’s temporary storage on your phone, and it is never sent to the server. Android backups of Nimbo’s data are turned off.

Nimbo keeps no backup copies of its own beyond the hosting provider’s.

<a id="processors"></a>
## Who processes your data

These services process data for Nimbo, each only for the purpose below and under terms that require them to protect it. Nimbo calls the AI services and the weather service from its server, never from your phone.

| Recipient | What it receives | Why | Where | How long it keeps it |
|---|---|---|---|---|
| Supabase | Everything stored on the server | Hosting: the database, sign-in and the server functions | United States | Until you delete it or your account |
| Anthropic (Claude) | With the AI on: the conversation turns, facts from your records, Nimbo’s notes, the language, your local date and time zone (as an offset from UTC); the safety check’s text when TypeSafe is unavailable | Writing the companion’s replies; the backup safety check | United States | Anthropic deletes inputs and outputs within 30 days; content flagged by its safety systems may be kept up to 2 years. It does not train its models on this data |
| TypeSafe (Jev) | With the AI on: your recent messages, the draft reply, the facts from your records it was based on (such as dates, intensities, medication names and dose text) and the warning-sign context | Checking messages and replies for safety | United States | TypeSafe keeps inputs as long as reasonably necessary to provide the service. It does not train its models on this data |
| Open-Meteo | Only the one-decimal cell of your area, from Nimbo’s server, never anything that identifies you | The air pressure forecast | Switzerland | Its web server logs for 90 days |
| Expo (push notifications) | With notifications on: your push token and each notification’s title, plus the screen to open; the title is “You have a note from Nimbo” unless you turn on lock-screen details, which add the signal’s text; and, to prove a phone receives its token, a one-time code in a silent notification | Delivering notifications and the token check | United States | As long as reasonably necessary; delivery receipts for 1 day |
| Google (Firebase Cloud Messaging) and Apple (push service) | The same notification, from Expo | Delivering it to an Android phone or an iPhone | United States | Under their own terms |
| Google (speech recognizer, Android) | Audio while you hold the mic, when the offline language pack is missing | Turning your voice into text | Google’s servers | Under Google’s terms |
| Google and Apple (sign-in) | Your sign-in identity, if you use them | Signing you in | United States | Under their own terms |
| Cloudflare (Turnstile) | When you create an account, sign in with a password or ask for a code: your IP address and technical signals of your phone’s browser component, such as its user agent. Never your email, your password or your records | Checking that a person, not a program, is making the request | Cloudflare’s network, which spans many countries | Under Cloudflare’s [Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/). Cloudflare says it does not use these signals to identify, profile or target anyone, and also uses them to improve its bot detection |
| Brevo | Your email address and the confirmation or reset code | Sending your account’s emails | As its terms state | Its sending logs for {{EMAIL_LOG_RETENTION}} |

When you correct or delete data, Nimbo asks the recipients that keep a copy to do the same, unless that is impossible. No sale, no ads, no analytics: no one else receives your data.

<a id="transfers"></a>
## International transfers

Your account and records are stored in the United States, so they leave your country if you live anywhere else. These services process data abroad:

- **United States:** Supabase (everything stored on the server), Anthropic and TypeSafe (with the AI on), Expo and Google’s and Apple’s push services (with notifications on), and Google’s speech recognizer (dictation on Android without the offline pack).
- **Switzerland:** Open-Meteo, which receives only a cell about 11 km across and nothing that identifies you.
- **Cloudflare’s network:** the check that you are a person runs on Cloudflare’s servers, which may be in your country or another.
- The email provider processes your email address where its terms state.

You consent to these transfers specifically, knowing they are international: on the “Before you start” screen (your records are stored “on servers in the United States”), on the AI screen (“Anthropic and TypeSafe process this data in the United States”) and on the notifications step. Where a provider offers contractual safeguards, they apply too; ask by email for a copy where one exists.

<a id="retention"></a>
## How long your data is kept

Nimbo keeps each kind of data only as long as its purpose needs:

- **Your records, notes, settings and premium status:** until you delete them, where the app lets you (attacks, doses and Nimbo’s notes), or delete your account. Your account stays until you delete it.
- **Your phone’s push token:** until you sign out on that phone, the token changes, Expo reports the phone no longer accepts it, or you delete your account.
- **Consent records:** as long as your account, to prove your consent.
- **Trusted contacts:** while the access lasts. After you remove it, they leave or an invitation expires, its line is kept 90 days and then erased; so is each day they looked.
- **Difficult moments in your care record:** until you delete them or your account. A moment a contact wrote stays when their access ends or they delete their account, without the link to them.
- **Daily sheets in your care record:** until you delete them or your account, or a contact who can write deletes one of today or the six days before. A sheet a contact filled stays when their access ends or they delete their account, without the link to them.
- **The medication list in your care record and what was answered about it:** a medication, retired or not, until you delete it or your account; an answer, until you delete it or your account, a contact who can write deletes one of today or the six days before, or its medication is deleted. What a contact saved stays when their access ends or they delete their account, without the link to them.
- **A care summary shared as a PDF:** on your phone only, in the app’s temporary storage: on an iPhone until the share sheet closes, and on an Android phone until you open the summary again, sign out or delete your account. Nimbo keeps no copy of it; the copy you sent stays with whoever received it.
- **Signals:** 30 days. Only the last quiet-stretch notification sent is kept longer, so it is not sent twice.
- **Pressure forecasts:** 2 days. They are stored per area cell and are not linked to you.
- **Notification receipts:** 2 days.
- **Push ownership checks:** up to 2 hours.
- **Usage counts:** 30 days.
- **Your phone’s copies:** until you sign out, delete your account or uninstall the app. Changes not yet sent when you sign out stay on the phone until you sign in again and they are sent. The conversation is capped at the last 200 messages.
- **Sign-in security logs** (the provider’s record of sign-ins, with the IP address): {{AUTH_LOG_RETENTION}}.

Each recipient keeps what it receives as the table in [Who processes your data](#processors) says. Backups: see [Where your data is kept](#where-it-is-kept).

<a id="your-rights"></a>
## Your rights and how to use them

You have the right to:

- **Confirmation and access:** know whether Nimbo processes your data and get a copy.
- **Correction:** fix incomplete, wrong or outdated data.
- **Anonymization, blocking or deletion** of data that is unnecessary, excessive or processed unlawfully.
- **Portability:** get your data in a structured file you can take elsewhere.
- **Deletion** of the data processed with your consent.
- **Information** about who receives your data.
- **Information** about what happens if you say no to a consent.
- **Withdrawal** of your consent at any time.

In the app:

- Edit any attack, medication, check-in or habit day, and this week's weekly check; delete an attack or a dose (to fix a dose, delete it and log it again); archive a medication. To erase your medications, check-ins, habit days and weekly checks entirely, delete your account or write to Nimbo.
- See and delete Nimbo’s notes in Profile → “What I know about you”.
- Turn the AI on or off in Profile.
- See who can see your record, what each can do and when each last looked, change it, and remove their access in Profile → “Trusted contacts”. Stop seeing a record shared with you in the same place.
- See and delete any daily sheet, difficult moment or answer about a medication in your care record, and add, change, retire or delete any medication of its list, with everything answered about it, and see the care summary and share it as a PDF (Today → the care record’s card). As a contact, delete the moments you wrote while you have access and, while you can write, a daily sheet or an answer about a medication of today or the six days before.
- **Export my data** (Profile → “Your data”) gives you a JSON file with the records the server keeps: your account’s email, when it was created, your last sign-in and your sign-in methods, your settings (your approximate area, what you follow and your family history answers included), attacks, medications, doses, check-ins, habit days, weekly checks, Nimbo’s notes, signals, consent records, premium status, usage counts, your trusted contacts by the name you gave them with the days they looked, the difficult moments in your care record by the name you gave who wrote each and its daily sheets, its medication list and what was answered about each medication by the name you gave who saved each last, the records shared with you by the name their owner chose, and your registered phones (phone type and last registration; never the push token). The conversation is not included: it lives only on your phone.
- **Delete my account** (Profile → “Your data”): see [Deleting your account](#delete-your-account).

By email, write to [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) from your account’s address, so Nimbo can check it is you. Requests are free and answered within 15 days. For example, write to remove your approximate area, which the app does not show after setup.

**Automated processing.** The companion’s replies and the signal rules describe your own records. They never make a decision about you. You can ask for an explanation of how a reply or a signal came about, or for a human review, by email.

**Complaints.** If you think your data is mishandled, you can complain to Brazil’s data protection authority (ANPD) or to the data protection authority of your country. You can also write to Nimbo first, and it will try to fix the problem.

<a id="delete-your-account"></a>
## Deleting your account

**In the app:** Profile → “Your data” → “Delete my account”, then confirm. If you signed in more than 10 minutes ago, Nimbo first asks you to confirm it’s you, with your password or a code sent to your email (with a Google account, by signing in again). Nimbo deletes your account and every row that belongs to it on the server at once. Then it clears the copy on your phone (the diary, the queue of changes, the conversation, the caches, the reminders and any export file) and signs you out. If you used Sign in with Apple, you can also remove Nimbo from your Apple ID settings.

**Without the app:** email [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) from your account’s address and ask for deletion. Your account and data are deleted within 15 days, and you get a reply when it is done.

What remains afterwards: what each recipient received, until its own retention ends ([Who processes your data](#processors)); backups, as [Where your data is kept](#where-it-is-kept) says; the sign-in security logs, as [How long your data is kept](#retention) says; and the moments you wrote, the daily sheets you filled, the medications you saved and the answers you gave about them in someone else’s care record, which are part of their record and stay there without the link to you.

<a id="security"></a>
## Security

Nimbo protects your data with these measures:

- Encrypted connections between the app and the server.
- Database rules that let only your signed-in account read your rows, and server functions that check who is calling.
- Encryption of the stored data by the hosting provider.
- No health text in server logs, and only the neutral “You have a note from Nimbo” on the lock screen unless you choose details.
- The AI keys stay on the server; the phone never holds them.

If a security incident could harm you, Nimbo tells the ANPD and the people affected.

<a id="not-medical-advice"></a>
## Not medical advice

Nimbo is not a medical device. It records and describes what you log; it never tells you what to take or how much, and it does not diagnose. If you type or say a warning sign, it shows you how to get urgent help and the emergency number for your country. Always talk to a health professional before a medical decision.

<a id="changes"></a>
## Changes to this policy

Each new version has a new date at the top of this page. If a change affects what Nimbo collects, why, who receives it, where it goes or who is responsible, the app shows you that the terms changed and asks for your consent again before you continue. A change to the AI text turns the AI off on your phone until you answer again.

Version 2026-12-27 is such a change: it adds the care record’s daily sheet, its medication list and whether each medicine was given, so what Nimbo collects and what a contact you invite receives are different. It also describes the care summary, which is counted from those records and collects nothing new. The app asks every account to accept the terms again, and each sharing consent has a new text of the same date. The AI text stays at version 2026-12-01.

Earlier versions, once there are any, stay published at https://aabv21.github.io/nimbo-privacy/history/.

<a id="contact"></a>
## Contact

For questions and requests, write to [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com). The controller and the data protection officer are named in [Who is responsible](#controller).
