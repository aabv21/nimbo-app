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
