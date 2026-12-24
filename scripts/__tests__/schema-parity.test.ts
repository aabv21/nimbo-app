/** @jest-environment node */
// The database's closed value lists against the TypeScript ones they mirror (docs/audits/database.md); the catalogs'
// keys are pinned by catalog-sql.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { conditions, packFor, requireModules } from '../../supabase/functions/_shared/condition/index.ts';
import { DAILY_LIMITS } from '../../supabase/functions/_shared/quota.ts';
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
  // The care log's migration re-creates it with the moments.
  const sql = readFileSync(`${MIGRATIONS_DIR}20261212120100_care_log.sql`, 'utf8');
  const body = /create or replace function private\.shares_part[\s\S]*?\n\$\$;/.exec(sql)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then '(\w+)' = any/g)].map((match) => [match[1] ?? '', match[2] ?? '']));
  const declares = (has: (pack: (typeof conditions)[string]) => boolean): string | undefined => Object.values(conditions).find(has)?.id;
  const expected = {
    episodes: declares((pack) => pack.modules.episodes !== undefined),
    medications: declares((pack) => pack.modules.cabinet !== undefined),
    checkins: declares((pack) => pack.modules.checkin !== undefined),
    habitDays: declares((pack) => pack.modules.habits !== undefined),
    moments: declares((pack) => pack.modules.carelog !== undefined),
  };
  expect(inSql).toEqual(expected);
});

const CARE_SQL = readFileSync(`${MIGRATIONS_DIR}20261212120100_care_log.sql`, 'utf8');

// The care log's catalogs are checked in SQL when a contact writes; the server's copy against the pack's.
test("care_keys lists the care log's five catalogs, key for key and in order", () => {
  const { carelog } = requireModules(packFor('care_record'), 'carelog').modules;
  const body = /create function public\.care_keys[\s\S]*?\n\$\$;/.exec(CARE_SQL)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then array\[([^\]]*)\]/g)].map((match) => [match[1] ?? '', [...(match[2] ?? '').matchAll(/'(\w+)'/g)].map((key) => key[1] ?? '')]));
  const keys = (items: readonly { key: string }[]): string[] => items.map((item) => item.key);
  expect(inSql).toEqual({ kinds: keys(carelog.kinds), before: keys(carelog.before), helped: keys(carelog.helped), day_parts: keys(carelog.dayParts), lengths: keys(carelog.lengths) });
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
