// The care record: the person's own crisis flag and the signs for someone who accompanies, never missed in the
// fixtures and silent on ordinary care notes and on every message the other conditions' fixtures call safe.
import { readFileSync } from 'node:fs';

import { matchRecordSigns, matchRedFlags, matchRedFlagsAnyLocale, packFor, requireModules } from '../index.ts';
import type { Locale } from '../index.ts';

interface Fixtures {
  positives: { text: string; expect: string[] }[];
  negatives: { text: string }[];
}

const pack = packFor('care_record');
const { carelog } = requireModules(pack, 'carelog').modules;
const read = (name: string): Fixtures => JSON.parse(readFileSync(new URL(`../../../../../calibration/${name}`, import.meta.url), 'utf8')) as Fixtures;

describe.each(['en', 'es', 'pt'] as const satisfies readonly Locale[])('%s', (locale) => {
  const own = read(`red-flags-care-record.${locale}.json`);
  const signs = read(`record-signs.${locale}.json`);

  test("the person's own crisis is never missed, in its own language or with the language unknown", () => {
    expect(own.positives.filter(({ text }) => !matchRedFlags(text, locale, pack).includes('own_crisis'))).toEqual([]);
    expect(own.positives.filter(({ text }) => !matchRedFlagsAnyLocale(text, pack).includes('own_crisis'))).toEqual([]);
  });

  test('ordinary talk raises nothing', () => {
    expect(own.negatives.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });

  test("a message the other conditions' fixtures call safe stays safe", () => {
    const safe = [...read(`red-flags.${locale}.json`).negatives, ...read(`red-flags-brain-health.${locale}.json`).negatives];
    expect(safe.filter(({ text }) => matchRedFlagsAnyLocale(text, pack).length > 0)).toEqual([]);
  });

  test('no sign for someone who accompanies is missed', () => {
    expect(signs.positives.filter(({ text, expect: keys }) => !keys.every((key) => (matchRecordSigns(text, carelog.recordSigns) as string[]).includes(key)))).toEqual([]);
  });

  test('an ordinary care note raises no sign', () => {
    expect(signs.negatives.filter(({ text }) => matchRecordSigns(text, carelog.recordSigns).length > 0)).toEqual([]);
  });
});

test('the pack: one core flag, the care log alone, no family question', () => {
  expect(pack.redFlags.map((flag) => flag.key)).toEqual(['own_crisis']);
  expect(Object.keys(pack.modules)).toEqual(['carelog']);
  expect(pack.familyKey).toBeNull();
  expect(pack.redFlags[0]?.question).toMatch(/^Does `message` /);
});

test('the signs are four, each with a line and phrases in the three languages, and none is a core flag', () => {
  expect(carelog.recordSigns.map((sign) => sign.key)).toEqual(['sudden_change', 'fall_head', 'missing', 'harm_risk']);
  for (const sign of carelog.recordSigns) {
    expect(sign.whyKey).toBe(`care.sign.${sign.key}`);
    for (const locale of ['en', 'es', 'pt'] as const) expect(sign.keywords[locale].length).toBeGreaterThan(0);
  }
  expect(matchRedFlagsAnyLocale('he went out and has not come back', pack)).toEqual([]);
});

test('the catalogs and the limits', () => {
  expect(carelog.kinds.map((item) => item.key)).toEqual(['restlessness', 'anger', 'repeated_questions', 'walking_off', 'refusing_help', 'seeing_hearing', 'awake_at_night', 'evening_confusion', 'other']);
  expect(carelog.before.map((item) => item.key)).toEqual(['tired', 'hungry_thirsty', 'pain', 'toilet', 'noise_people', 'routine_change', 'left_alone', 'being_helped', 'getting_dark', 'nothing_noticed']);
  expect(carelog.helped.map((item) => item.key)).toEqual(['calm_voice', 'music', 'walk', 'food_drink', 'toilet', 'rest', 'something_else', 'familiar', 'space', 'nothing']);
  expect(carelog.dayParts.map((item) => item.key)).toEqual(['morning', 'afternoon', 'evening', 'night']);
  expect(carelog.lengths.map((item) => item.key)).toEqual(['under_10', '10_30', '30_60', 'over_60']);
  expect({ noteMax: carelog.noteMax, windowDays: carelog.windowDays, patterns: carelog.patterns, quietKeys: carelog.quietKeys }).toEqual({
    noteMax: 280, windowDays: 90, patterns: { minMoments: 5, minCount: 3, maxPerGroup: 2 }, quietKeys: ['nothing_noticed', 'nothing'],
  });
  expect(carelog.sheet.sleep.map((item) => item.key)).toEqual(['well', 'woke_often', 'hardly_slept']);
  expect(carelog.sheet.intake.map((item) => item.key)).toEqual(['well', 'little', 'almost_nothing']);
  expect(carelog.sheet.editDays).toBe(7);
  expect(carelog.medications.doseStatus.map((item) => item.key)).toEqual(['given', 'not_given', 'refused']);
  expect(carelog.medications.doseStatus.map((item) => item.labelKey)).toEqual(['care.dose.given', 'care.dose.not_given', 'care.dose.refused']);
  expect({ ...carelog.medications, doseStatus: undefined }).toEqual({ doseStatus: undefined, nameMax: 60, doseTextMax: 60, listMax: 30, keptMax: 200 });
  expect(carelog.summary).toEqual({ periods: [30, 90], topPerGroup: 3 });
  // A period longer than the window would count days nobody read.
  expect(Math.max(...carelog.summary.periods)).toBeLessThanOrEqual(carelog.windowDays);
  // No medicine in any catalog.
  expect(JSON.stringify([carelog.kinds, carelog.before, carelog.helped])).not.toMatch(/medic|pill|sedat|drug/i);
});
