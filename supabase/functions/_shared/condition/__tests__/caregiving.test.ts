// Caring for someone: the caregiver's own crisis flag, never missed in the fixtures and silent on ordinary caregiving
// talk and on every message the other conditions' fixtures call safe; and the weekly check's settings.
import { readFileSync } from 'node:fs';

import { matchRedFlags, matchRedFlagsAnyLocale, packFor, requireModules } from '../index.ts';
import type { Locale } from '../index.ts';

interface Fixtures {
  positives: { text: string; expect: string[] }[];
  negatives: { text: string }[];
}

const pack = packFor('caregiving');
const { strain } = requireModules(pack, 'strain').modules;
const read = (name: string): Fixtures => JSON.parse(readFileSync(new URL(`../../../../../calibration/${name}`, import.meta.url), 'utf8')) as Fixtures;

describe.each(['en', 'es', 'pt'] as const satisfies readonly Locale[])('%s', (locale) => {
  const fixtures = read(`red-flags-caregiving.${locale}.json`);

  test("the caregiver's own crisis is never missed, in its own language or with the language unknown", () => {
    expect(fixtures.positives.filter(({ text }) => !matchRedFlags(text, locale, pack).includes('carer_crisis'))).toEqual([]);
    expect(fixtures.positives.filter(({ text }) => !matchRedFlagsAnyLocale(text, pack).includes('carer_crisis'))).toEqual([]);
  });

  test('ordinary caregiving talk raises nothing', () => {
    expect(fixtures.negatives.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });

  test("a message the other conditions' fixtures call safe stays safe, an ordinary care note included", () => {
    const safe = [`red-flags.${locale}.json`, `red-flags-brain-health.${locale}.json`, `red-flags-care-record.${locale}.json`, `record-signs.${locale}.json`].flatMap((name) => read(name).negatives);
    expect(safe.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });
});

test('the pack: one core flag, the weekly check alone, no family question', () => {
  expect(pack.redFlags.map((flag) => flag.key)).toEqual(['carer_crisis']);
  expect(Object.keys(pack.modules)).toEqual(['strain']);
  expect(pack.familyKey).toBeNull();
  expect(pack.redFlags[0]?.question).toMatch(/^Does `message` /);
  for (const locale of ['en', 'es', 'pt'] as const) expect(pack.redFlags[0]?.keywords[locale].length).toBeGreaterThan(0);
});

test('the weekly check is four questions with three answers, no score, and a short path to people', () => {
  expect(strain).toEqual({
    questions: ['sleep', 'own_time', 'overwhelmed', 'health'],
    answers: ['no', 'sometimes', 'often'],
    directoryUrl: 'https://www.alzint.org/our-members/member-associations/',
    // Read on each service's own page, with national coverage.
    crisisLines: { US: '988', BR: '188', MX: '800 911 2000' },
  });
});
