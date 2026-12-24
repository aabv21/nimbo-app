// Brain health's urgent signs: never missed in the fixtures, in the language they are written in or any other, and
// silent on ordinary habit talk and on every message migraine's fixtures call safe.
import { readFileSync } from 'node:fs';

import { followedPack, matchRedFlags, matchRedFlagsAnyLocale, packFor } from '../index.ts';
import type { Locale, RedFlagKey } from '../index.ts';

interface Fixtures {
  positives: { text: string; expect: RedFlagKey[] }[];
  negatives: { text: string }[];
}

const pack = packFor('brain_health');
const read = (name: string): Fixtures => JSON.parse(readFileSync(new URL(`../../../../../calibration/${name}`, import.meta.url), 'utf8')) as Fixtures;

describe.each(['en', 'es', 'pt'] as const satisfies readonly Locale[])('%s', (locale) => {
  const fixtures = read(`red-flags-brain-health.${locale}.json`);

  test('no positive is missed, in its own language or with the language unknown', () => {
    expect(fixtures.positives.filter(({ text, expect: keys }) => !keys.every((key) => matchRedFlags(text, locale, pack).includes(key)))).toEqual([]);
    expect(fixtures.positives.filter(({ text, expect: keys }) => !keys.every((key) => matchRedFlagsAnyLocale(text, pack).includes(key)))).toEqual([]);
  });

  test('ordinary habit talk raises nothing', () => {
    expect(fixtures.negatives.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });

  test("a message migraine's fixtures call safe stays safe for someone who follows both", () => {
    expect(read(`red-flags.${locale}.json`).negatives.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });
});

test('where a migraine hurts is not a stroke sign: following both, pain on one side of the face raises nothing', () => {
  const both = followedPack(['migraine', 'brain_health']);
  if (both === null) throw new Error('both conditions are registered');
  for (const text of ['throbbing on one side of my face and behind the eye', 'me duele un lado de la cara', 'dor em um lado do rosto e no olho']) {
    expect({ text, flags: matchRedFlagsAnyLocale(text, both) }).toEqual({ text, flags: [] });
  }
});

test('the model screen is asked these two questions, word for word', () => {
  expect(pack.redFlags.map((flag) => [flag.key, flag.question])).toEqual([
    ['stroke', 'Does `message` describe a face that droops, an arm that is weak, speech that is slurred, or balance or sight lost suddenly?'],
    ['sudden_confusion', 'Does `message` describe confusion or disorientation that started within hours or days?'],
  ]);
});

test('every flag has phrases in the three languages and a question for the model screen', () => {
  for (const flag of pack.redFlags) {
    for (const locale of ['en', 'es', 'pt'] as const) expect(flag.keywords[locale].length).toBeGreaterThan(0);
    expect(flag.question).toMatch(/^Does `message` /);
  }
});
