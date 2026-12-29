/** @jest-environment node */
// The database's closed value lists against the TypeScript ones they mirror (docs/audits/database.md); the catalogs'
// keys are pinned by catalog-sql.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { conditions, packFor, requireModules } from '../../supabase/functions/_shared/condition/index.ts';
import { DAILY_LIMITS } from '../../supabase/functions/_shared/quota.ts';
import { SHARE_PARTS } from '../../src/account/consent.ts';
import { Constants } from '../../src/lib/database.types.ts';

const pack = requireModules(packFor('migraine'), 'cabinet', 'signals');

const MIGRATIONS_DIR = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const sorted = (values: readonly string[]): string[] => [...values].sort();

test('the medication_class enum is the condition pack’s medication classes', () => {
  expect(sorted(Constants.public.Enums.medication_class)).toEqual(sorted(pack.modules.cabinet.medicationClasses));
});

test('the quota_kind enum is the kinds DAILY_LIMITS counts', () => {
  expect(sorted(Constants.public.Enums.quota_kind)).toEqual(sorted(Object.keys(DAILY_LIMITS)));
});

// Inline (`kind text not null check (kind in (…))`) or added later (`add constraint … check (kind in (…))`); a form this
// pattern misses still fails database_audit.test.sql 19-20, which read the live constraint.
test('the signals kind check lists every signal kind the pack ranks', () => {
  const checks = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .flatMap((name) => readFileSync(`${MIGRATIONS_DIR}${name}`, 'utf8').match(/check \(kind in \(([^)]*)\)\)/g) ?? [])
    .filter((check) => check.includes("'quiet_tracker'"));
  const kinds = [...(checks.at(-1) ?? '').matchAll(/'([a-z_]+)'/g)].map((match) => match[1] ?? '');

  expect(sorted(kinds)).toEqual(sorted(pack.modules.signals.priority));
});

// The newest migration that sets `profiles_following_check` holds the ids a profile may follow.
test('profiles.following accepts exactly the registered conditions, and no more ids than there are', () => {
  const checks = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .flatMap((name) => readFileSync(`${MIGRATIONS_DIR}${name}`, 'utf8').match(/profiles_following_check check \(following <@ array\[([^\]]*)\]::text\[\] and pg_catalog\.cardinality\(following\) <= (\d+)\)/g) ?? []);
  const check = checks.at(-1) ?? '';
  const ids = [...(check.match(/array\[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((match) => match[1] ?? '');
  expect(sorted(ids)).toEqual(sorted(Object.keys(conditions)));
  expect(Number(check.match(/<= (\d+)\)$/)?.[1])).toBe(Object.keys(conditions).length);
});

// The newest migration that sets `profiles_family_history_check` holds the family questions a profile may answer.
test('profiles.family_history accepts exactly the family questions of the registered conditions', () => {
  const checks = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .flatMap((name) => readFileSync(`${MIGRATIONS_DIR}${name}`, 'utf8').match(/family_history - array\[([^\]]*)\]::text\[\] = '\{\}'::jsonb/g) ?? []);
  const keys = [...(checks.at(-1) ?? '').matchAll(/'([a-z_]+)'/g)].map((match) => match[1] ?? '');
  expect(sorted(keys)).toEqual(sorted(Object.values(conditions).flatMap((pack) => (pack.familyKey === null ? [] : [pack.familyKey]))));
});

// `accept_invite` counts wrong invitation codes in SQL; its limit and the lock that makes the count hold are pinned here.
test('accept_invite locks the caller before it counts, and refuses at the limit DAILY_LIMITS names', () => {
  const sql = readFileSync(`${MIGRATIONS_DIR}20261211120100_trusted_contacts.sql`, 'utf8');
  const body = /create function public\.accept_invite[\s\S]*?\n\$\$;/.exec(sql)?.[0] ?? '';
  const lock = body.indexOf('from public.profiles where user_id = v_user for update');
  const read = body.indexOf("kind = 'invite_code'), 0) >= ");
  expect(lock).toBeGreaterThan(0);
  expect(read).toBeGreaterThan(lock);
  expect(Number(/kind = 'invite_code'\), 0\) >= (\d+)/.exec(body)?.[1])).toBe(DAILY_LIMITS.invite_code);
  expect(Number(/consume_quota\(v_user, 'invite_code', (\d+), v_day\)/.exec(body)?.[1])).toBe(DAILY_LIMITS.invite_code);
});

// Which part of a shared record goes with which condition: the server's copy against the registry's modules.
test('private.shares_part sends each part with the condition that declares its module', () => {
  // The daily sheet's migration re-creates it with the daily part.
  const sql = readFileSync(`${MIGRATIONS_DIR}20261227120100_care_daily.sql`, 'utf8');
  const body = /create or replace function private\.shares_part[\s\S]*?\n\$\$;/.exec(sql)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then '(\w+)' = any/g)].map((match) => [match[1] ?? '', match[2] ?? '']));
  const declares = (has: (pack: (typeof conditions)[string]) => boolean): string | undefined => Object.values(conditions).find(has)?.id;
  const expected = {
    episodes: declares((pack) => pack.modules.episodes !== undefined),
    medications: declares((pack) => pack.modules.cabinet !== undefined),
    checkins: declares((pack) => pack.modules.checkin !== undefined),
    habitDays: declares((pack) => pack.modules.habits !== undefined),
    moments: declares((pack) => pack.modules.carelog !== undefined),
    daily: declares((pack) => pack.modules.carelog !== undefined),
  };
  expect(inSql).toEqual(expected);
});

const CARE_SQL = readFileSync(`${MIGRATIONS_DIR}20261212120100_care_log.sql`, 'utf8');

// The care log's catalogs are checked in SQL when a contact writes; the server's copy against the pack's.
const DAILY_SQL = readFileSync(`${MIGRATIONS_DIR}20261227120100_care_daily.sql`, 'utf8');

const MEDS_SQL = readFileSync(`${MIGRATIONS_DIR}20261228120000_care_medications.sql`, 'utf8');

test("care_keys lists the care record's eight catalogs, key for key and in order", () => {
  const { carelog } = requireModules(packFor('care_record'), 'carelog').modules;
  const body = /create or replace function public\.care_keys[\s\S]*?\n\$\$;/.exec(MEDS_SQL)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then array\[([^\]]*)\]/g)].map((match) => [match[1] ?? '', [...(match[2] ?? '').matchAll(/'(\w+)'/g)].map((key) => key[1] ?? '')]));
  const keys = (items: readonly { key: string }[]): string[] => items.map((item) => item.key);
  expect(inSql).toEqual({
    kinds: keys(carelog.kinds), before: keys(carelog.before), helped: keys(carelog.helped), day_parts: keys(carelog.dayParts), lengths: keys(carelog.lengths),
    sleep: keys(carelog.sheet.sleep), intake: keys(carelog.sheet.intake), dose_status: keys(carelog.medications.doseStatus),
  });
});

// The two functions that write the medication list hold the caller's row while they count, and their numbers are the pack's.
test("save_care_medication and log_care_dose lock the caller before they count, with the pack's lengths, list size, editing days and window", () => {
  const { carelog } = requireModules(packFor('care_record'), 'carelog').modules;
  const bodies = new Map([...MEDS_SQL.matchAll(/create function public\.(\w+)\([\s\S]*?\n\$\$;/g)].map((match) => [match[1] ?? '', match[0]]));
  const bodyOf = (name: string): string => bodies.get(name) ?? '';
  const save = bodyOf('save_care_medication');
  const log = bodyOf('log_care_dose');
  for (const body of [save, log]) {
    const lock = body.indexOf('from public.profiles where user_id = v_user for update');
    expect(lock).toBeGreaterThan(0);
    expect(body.indexOf("consume_quota(v_user, 'care_entry'")).toBeGreaterThan(lock);
    expect(body.indexOf('for share')).toBeGreaterThan(lock);
    expect(Number(/consume_quota\(v_user, 'care_entry', (\d+), v_day\)/.exec(body)?.[1])).toBe(DAILY_LIMITS.care_entry);
  }
  expect(Number(/char_length\(v_name\) not between 1 and (\d+)/.exec(save)?.[1])).toBe(carelog.medications.nameMax);
  expect(Number(/char_length\(v_dose\) not between 1 and (\d+)/.exec(save)?.[1])).toBe(carelog.medications.doseTextMax);
  expect(Number(/m\.retired_on is null\) >= (\d+)/.exec(save)?.[1])).toBe(carelog.medications.listMax);
  expect(Number(/m\.user_id = v_owner\) >= (\d+)/.exec(save)?.[1])).toBe(carelog.medications.keptMax);
  expect(Number(/char_length\(name\) between 1 and (\d+)/.exec(MEDS_SQL)?.[1])).toBe(carelog.medications.nameMax);
  expect(Number(/char_length\(dose_text\) between 1 and (\d+)/.exec(MEDS_SQL)?.[1])).toBe(carelog.medications.doseTextMax);
  // Two people adding to one list: the lock comes before the look and the count, or both pass a list with one place left.
  const listLock = save.indexOf("pg_advisory_xact_lock(pg_catalog.hashtextextended('care_meds:'");
  expect(listLock).toBeGreaterThan(0);
  expect(save.indexOf('from public.care_medications m where m.id = v_entry')).toBeGreaterThan(listLock);
  // An entry retired or deleted while a writer has the day open: the dose reads it under a lock that waits for that change.
  expect(/from public\.care_medications m\s+where m\.id = v_entry and m\.user_id = v_owner\s+for share/.test(log)).toBe(true);
  expect(Number(/v_date <= v_today - (\d+)/.exec(log)?.[1])).toBe(carelog.sheet.editDays);
  expect(Number(/p_local_date <= v_today - (\d+)/.exec(bodyOf('remove_care_dose'))?.[1])).toBe(carelog.sheet.editDays);
  const shared = /create or replace function private\.shared_record_all[\s\S]*?\n\$\$;/.exec(MEDS_SQL)?.[0] ?? '';
  expect(Number(/s\.local_date > v_today - (\d+)/.exec(shared)?.[1])).toBe(carelog.windowDays);
  expect(Number(/d\.local_date > v_today - (\d+)/.exec(shared)?.[1])).toBe(carelog.windowDays);
});

// Which share text brought which part: the phone's copy against the database's, whose `else` is the first text.
test('private.part_since names the text each part came with, as SHARE_PARTS does', () => {
  const body = /create or replace function private\.part_since[\s\S]*?\n\$\$;/.exec(DAILY_SQL)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then '(\d{4}-\d{2}-\d{2})'/g)].map((match) => [match[1] ?? '', match[2] ?? '']));
  expect(inSql).toEqual(SHARE_PARTS);
});

// `save_care_day` holds the writer's row while it counts, and its numbers are the pack's.
test("save_care_day locks the writer before it counts, with the pack's editing days and window and the limit DAILY_LIMITS names", () => {
  const { carelog } = requireModules(packFor('care_record'), 'carelog').modules;
  const body = /create function public\.save_care_day[\s\S]*?\n\$\$;/.exec(DAILY_SQL)?.[0] ?? '';
  const lock = body.indexOf('from public.profiles where user_id = v_user for update');
  expect(lock).toBeGreaterThan(0);
  expect(body.indexOf("consume_quota(v_user, 'care_entry'")).toBeGreaterThan(lock);
  expect(body.indexOf('for share')).toBeGreaterThan(lock);
  expect(Number(/consume_quota\(v_user, 'care_entry', (\d+), v_day\)/.exec(body)?.[1])).toBe(DAILY_LIMITS.care_entry);
  expect(Number(/v_date <= v_today - (\d+)/.exec(body)?.[1])).toBe(carelog.sheet.editDays);
  // Two writers on one new day: the lock comes before the read the merge is made from, or the second save erases the first.
  const sheetLock = body.indexOf("pg_advisory_xact_lock(pg_catalog.hashtextextended('care_day:'");
  expect(sheetLock).toBeGreaterThan(0);
  expect(body.indexOf('from public.care_days d where d.user_id = v_owner and d.local_date = v_date')).toBeGreaterThan(sheetLock);
  const remove = /create function public\.remove_care_day[\s\S]*?\n\$\$;/.exec(DAILY_SQL)?.[0] ?? '';
  expect(Number(/p_local_date <= v_today - (\d+)/.exec(remove)?.[1])).toBe(carelog.sheet.editDays);
  // A removal waits for a save in flight on the same day, on both of its paths, so a sheet removed is not written back.
  const locks = [...remove.matchAll(/pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('care_day:'/g)].map((match) => match.index);
  const deletes = [...remove.matchAll(/delete from public\.care_days/g)].map((match) => match.index);
  expect([locks.length, deletes.length]).toEqual([2, 2]);
  expect((locks[0] ?? Infinity) < (deletes[0] ?? -1) && (locks[1] ?? Infinity) < (deletes[1] ?? -1) && (locks[1] ?? -1) > (deletes[0] ?? Infinity)).toBe(true);
  const shared = /create or replace function private\.shared_record_all[\s\S]*?\n\$\$;/.exec(DAILY_SQL)?.[0] ?? '';
  expect(Number(/d\.local_date > v_today - (\d+)/.exec(shared)?.[1])).toBe(carelog.windowDays);
});

// `log_moment` holds the writer's row while it looks for the moment and counts it, and its numbers are the pack's.
test("log_moment locks the writer before it looks or counts, with the pack's window and note length and the limit DAILY_LIMITS names", () => {
  const { carelog } = requireModules(packFor('care_record'), 'carelog').modules;
  const body = /create function public\.log_moment[\s\S]*?\n\$\$;/.exec(CARE_SQL)?.[0] ?? '';
  const lock = body.indexOf('from public.profiles where user_id = v_user for update');
  expect(lock).toBeGreaterThan(0);
  expect(body.indexOf('from public.care_moments m where m.id = v_moment_id')).toBeGreaterThan(lock);
  expect(body.indexOf("consume_quota(v_user, 'care_moment'")).toBeGreaterThan(lock);
  expect(Number(/consume_quota\(v_user, 'care_moment', (\d+), v_day\)/.exec(body)?.[1])).toBe(DAILY_LIMITS.care_moment);
  expect(Number(/v_date <= v_today - (\d+)/.exec(body)?.[1])).toBe(carelog.windowDays);
  expect(Number(/char_length\(v_note\) > (\d+)/.exec(body)?.[1])).toBe(carelog.noteMax);
  // The grant is read under a lock a revocation waits on, before anything is written.
  expect(body.indexOf('for share')).toBeGreaterThan(lock);
  const shared = /create or replace function public\.shared_record[\s\S]*?\n\$\$;/.exec(CARE_SQL)?.[0] ?? '';
  expect(Number(/m\.local_date > v_today - (\d+)/.exec(shared)?.[1])).toBe(carelog.windowDays);
});

// The weekly check's answers are columns: the RPC's key list against the pack's questions.
test("save_carer_check takes exactly the weekly check's questions", () => {
  const { strain } = requireModules(packFor('caregiving'), 'strain').modules;
  const sql = readFileSync(`${MIGRATIONS_DIR}20261213120000_caregiving.sql`, 'utf8');
  const keys = /private\.check_keys\(p_fields, array\[([^\]]*)\]\)/.exec(sql)?.[1] ?? '';
  expect([...keys.matchAll(/'(\w+)'/g)].map((match) => match[1])).toEqual([...strain.questions]);
  // An answer is its place in the pack's list, and the table refuses any other.
  expect(sql.match(/between 0 and (\d+)\)/g)?.map((bound) => Number(/(\d+)\)$/.exec(bound)?.[1]))).toEqual(strain.questions.map(() => strain.answers.length - 1));
});
