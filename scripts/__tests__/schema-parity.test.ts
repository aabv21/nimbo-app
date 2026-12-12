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
  const sql = readFileSync(`${MIGRATIONS_DIR}20261211120100_trusted_contacts.sql`, 'utf8');
  const body = /create function private\.shares_part[\s\S]*?\n\$\$;/.exec(sql)?.[0] ?? '';
  const inSql = Object.fromEntries([...body.matchAll(/when '(\w+)' then '(\w+)' = any/g)].map((match) => [match[1] ?? '', match[2] ?? '']));
  const declares = (has: (pack: (typeof conditions)[string]) => boolean): string | undefined => Object.values(conditions).find(has)?.id;
  const expected = {
    episodes: declares((pack) => pack.modules.episodes !== undefined),
    medications: declares((pack) => pack.modules.cabinet !== undefined),
    checkins: declares((pack) => pack.modules.checkin !== undefined),
    habitDays: declares((pack) => pack.modules.habits !== undefined),
  };
  expect(inSql).toEqual(expected);
});
