// The care summary: counts of what was written in a period, with no minimum, no percentage and no author.
import { careSummary } from '../careSummary.ts';
import type { SummaryInput } from '../careSummary.ts';
import { requireModules, packFor } from '../condition/index.ts';

const settings = requireModules(packFor('care_record'), 'carelog').modules.carelog;
const today = '2026-12-27';
const month = { today, days: 30 };

type Moment = SummaryInput['moments'][number];
type Day = SummaryInput['days'][number];
type Medication = SummaryInput['medications'][number];
type Dose = SummaryInput['doses'][number];

const moment = (over: Partial<Moment> = {}): Moment => ({ localDate: today, dayPart: 'evening', kinds: ['other'], before: [], helped: [], distress: 1, ...over });
const day = (localDate: string, over: Partial<Day> = {}): Day => ({ localDate, sleep: null, ate: null, drank: null, pain: null, fell: null, hitHead: null, ...over });
const medication = (id: string, name: string, over: Partial<Medication> = {}): Medication => ({ id, name, doseText: null, sinceMonth: null, retiredOn: null, ...over });
const dose = (medicationId: string, localDate: string, status: string, dayPart = 'morning'): Dose => ({ medicationId, localDate, dayPart, status });
const many = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index));
const nothing: SummaryInput = { moments: [], days: [], medications: [], doses: [] };
const summarize = (input: Partial<SummaryInput>, period = month) => careSummary({ ...nothing, ...input }, settings, period);

describe('the period', () => {
  test("thirty days end on the owner's today", () => {
    expect(summarize({})).toMatchObject({ from: '2026-11-28', to: '2026-12-27', days: 30 });
  });

  test('ninety days start on 29 September', () => {
    expect(summarize({}, { today, days: 90 })).toMatchObject({ from: '2026-09-29', to: '2026-12-27', days: 90 });
  });

  test('rows outside it are ignored', () => {
    const summary = summarize({
      moments: [moment({ localDate: '2026-11-27' }), moment({ localDate: '2026-11-28' }), moment({ localDate: '2026-12-28' })],
      days: [day('2026-11-27', { pain: true }), day('2026-11-28', { pain: true }), day('2026-12-28', { pain: true })],
      medications: [medication('a', 'Losartan')],
      doses: [dose('a', '2026-11-27', 'given'), dose('a', '2026-11-28', 'given'), dose('a', '2026-12-28', 'given')],
    });
    expect(summary.moments.total).toBe(1);
    expect(summary.sheet).toMatchObject({ written: 1, pain: { yes: 1, no: 0 } });
    expect(summary.medications[0]).toMatchObject({ given: 1 });
  });

  test('the same rows give more over ninety days', () => {
    const input = { moments: [moment({ localDate: '2026-10-01' }), moment()] };
    expect(summarize(input).moments.total).toBe(1);
    expect(summarize(input, { today, days: 90 }).moments.total).toBe(2);
  });
});

describe('difficult moments', () => {
  test('two moments still give counts', () => {
    const summary = summarize({ moments: [moment({ kinds: ['anger'] }), moment({ kinds: ['anger'], dayPart: 'night' })] });
    expect(summary.moments.total).toBe(2);
    expect(summary.moments.kinds).toEqual([{ key: 'anger', count: 2 }]);
    expect(summary.moments.dayParts).toEqual([
      { key: 'evening', count: 1 },
      { key: 'night', count: 1 },
    ]);
  });

  test('every key with a count is listed, the highest first', () => {
    const moments = [...many(2, () => moment({ kinds: ['other'] })), ...many(3, () => moment({ kinds: ['anger'] })), moment({ kinds: ['restlessness'] })];
    expect(summarize({ moments }).moments.kinds).toEqual([
      { key: 'anger', count: 3 },
      { key: 'other', count: 2 },
      { key: 'restlessness', count: 1 },
    ]);
  });

  test("a tie is decided by the catalog's order, and no key is cut", () => {
    const keys = settings.kinds.map((item) => item.key);
    const summary = summarize({ moments: [...keys].reverse().map((key) => moment({ kinds: [key] })) });
    expect(summary.moments.kinds.map((line) => line.key)).toEqual(keys);
  });

  test('a moment with two kinds counts in both', () => {
    const summary = summarize({ moments: [moment({ kinds: ['restlessness', 'anger'] })] });
    expect(summary.moments.total).toBe(1);
    expect(summary.moments.kinds).toEqual([
      { key: 'restlessness', count: 1 },
      { key: 'anger', count: 1 },
    ]);
  });

  test('"just before" and "noted as helping" hold at most three, never the quiet keys', () => {
    const moments = [
      ...many(5, () => moment({ before: ['nothing_noticed'], helped: ['nothing'] })),
      ...many(4, () => moment({ before: ['tired'], helped: ['music'] })),
      ...many(3, () => moment({ before: ['pain'], helped: ['walk'] })),
      ...many(2, () => moment({ before: ['toilet'], helped: ['rest'] })),
      moment({ before: ['hungry_thirsty'], helped: ['calm_voice'] }),
    ];
    const summary = summarize({ moments });
    expect(summary.moments.before).toEqual([
      { key: 'tired', count: 4 },
      { key: 'pain', count: 3 },
      { key: 'toilet', count: 2 },
    ]);
    expect(summary.moments.helped).toEqual([
      { key: 'music', count: 4 },
      { key: 'walk', count: 3 },
      { key: 'rest', count: 2 },
    ]);
  });

  test('only the quiet answers leave both lines empty', () => {
    const summary = summarize({ moments: [moment({ before: ['nothing_noticed'], helped: ['nothing'] })] });
    expect(summary.moments.before).toEqual([]);
    expect(summary.moments.helped).toEqual([]);
  });

  test('"affected a lot" counts distress 3', () => {
    const summary = summarize({ moments: [moment({ distress: 3 }), moment({ distress: 3 }), moment({ distress: 2 }), moment({ distress: 1 })] });
    expect(summary.moments.highDistress).toBe(2);
  });
});

describe('the daily sheet', () => {
  test('counts the days with a row', () => {
    expect(summarize({ days: [day('2026-12-27'), day('2026-12-26'), day('2026-12-01')] }).sheet.written).toBe(3);
  });

  test("sleep, eating and drinking list every answer in the catalog's order, zeros included", () => {
    const days = [day('2026-12-27', { sleep: 'hardly_slept', ate: 'little', drank: 'well' }), day('2026-12-26', { sleep: 'hardly_slept', ate: null, drank: 'well' })];
    expect(summarize({ days }).sheet).toMatchObject({
      sleep: [
        { key: 'well', count: 0 },
        { key: 'woke_often', count: 0 },
        { key: 'hardly_slept', count: 2 },
      ],
      ate: [
        { key: 'well', count: 0 },
        { key: 'little', count: 1 },
        { key: 'almost_nothing', count: 0 },
      ],
      drank: [
        { key: 'well', count: 2 },
        { key: 'little', count: 0 },
        { key: 'almost_nothing', count: 0 },
      ],
    });
  });

  test('pain and falls count yes and no and skip an answer not given', () => {
    const days = [
      day('2026-12-27', { pain: true, fell: true, hitHead: true }),
      day('2026-12-26', { pain: false, fell: true, hitHead: false }),
      day('2026-12-25', { pain: null, fell: false }),
      day('2026-12-24', { pain: false, fell: null }),
    ];
    expect(summarize({ days }).sheet).toMatchObject({ written: 4, pain: { yes: 1, no: 2 }, fell: { yes: 2, no: 1 }, hitHead: 1 });
  });
});

describe('medications', () => {
  test('an entry retired the day before the period began is left out; one retired on its first day is in', () => {
    const summary = summarize({ medications: [medication('a', 'Before', { retiredOn: '2026-11-27' }), medication('b', 'First day', { retiredOn: '2026-11-28' })] });
    expect(summary.medications.map((row) => row.name)).toEqual(['First day']);
  });

  test('those not retired come first, then the retired, each by name', () => {
    const medications = [
      medication('a', 'Omeprazole', { retiredOn: '2026-12-05' }),
      medication('b', 'Metformin'),
      medication('c', 'Aspirin', { retiredOn: '2026-11-28' }),
      medication('d', 'losartan'),
    ];
    expect(summarize({ medications }).medications.map((row) => row.name)).toEqual(['losartan', 'Metformin', 'Aspirin', 'Omeprazole']);
  });

  test("a row carries the entry's own words and its three counts for the period", () => {
    const summary = summarize({
      medications: [medication('a', 'Losartan', { doseText: '50 mg', sinceMonth: '2024-03' }), medication('b', 'Metformin', { retiredOn: '2026-12-05' })],
      doses: [
        dose('a', '2026-12-27', 'given'),
        dose('a', '2026-12-27', 'given', 'night'),
        dose('a', '2026-12-26', 'not_given'),
        dose('a', '2026-12-25', 'refused'),
        dose('b', '2026-12-01', 'refused'),
        dose('gone', '2026-12-01', 'given'),
      ],
    });
    expect(summary.medications).toEqual([
      { name: 'Losartan', doseText: '50 mg', sinceMonth: '2024-03', retiredOn: null, given: 2, notGiven: 1, refused: 1 },
      { name: 'Metformin', doseText: null, sinceMonth: null, retiredOn: '2026-12-05', given: 0, notGiven: 0, refused: 1 },
    ]);
  });

  test('an entry with no answer has three zeros', () => {
    expect(summarize({ medications: [medication('a', 'Losartan')] }).medications[0]).toMatchObject({ given: 0, notGiven: 0, refused: 0 });
  });

  test('2,500 answers are all counted', () => {
    const medications = many(5, (index) => medication(`m${String(index)}`, `Medicine ${String(index)}`));
    // Five medicines, four parts of the day, 125 days back: the period is widened so every row is inside it.
    const doses = medications.flatMap((entry) =>
      settings.dayParts.flatMap((part) => many(125, (back) => dose(entry.id, new Date(Date.UTC(2026, 11, 27 - back)).toISOString().slice(0, 10), 'given', part.key))),
    );
    expect(doses).toHaveLength(2500);
    const summary = summarize({ medications, doses }, { today, days: 125 });
    expect(summary.medications.reduce((sum, row) => sum + row.given, 0)).toBe(2500);
  });
});

describe('the whole answer', () => {
  test('nothing in the period is empty, with zeros everywhere', () => {
    const summary = summarize({ moments: [moment({ localDate: '2026-01-01' })], days: [day('2026-01-01')], medications: [medication('a', 'Old', { retiredOn: '2026-01-02' })] });
    expect(summary.empty).toBe(true);
    expect(summary.moments).toEqual({ total: 0, kinds: [], dayParts: [], before: [], helped: [], highDistress: 0 });
    expect(summary.sheet).toMatchObject({ written: 0, pain: { yes: 0, no: 0 }, fell: { yes: 0, no: 0 }, hitHead: 0 });
    expect(summary.sheet.sleep.every((line) => line.count === 0)).toBe(true);
    expect(summary.medications).toEqual([]);
  });

  test('one row of any part is not empty', () => {
    expect(summarize({ moments: [moment()] }).empty).toBe(false);
    expect(summarize({ days: [day(today)] }).empty).toBe(false);
    expect(summarize({ medications: [medication('a', 'Losartan')] }).empty).toBe(false);
  });

  test('it holds no percentage, average, author or id', () => {
    const summary = summarize({
      moments: [{ ...moment(), id: 'moment-id', mine: true, note: 'a note' } as Moment],
      days: [day(today, { sleep: 'well' })],
      medications: [{ ...medication('entry-id', 'Losartan'), author: 'Ana' } as Medication],
      doses: [dose('entry-id', today, 'given')],
    });
    const text = JSON.stringify(summary);
    for (const banned of ['%', 'average', 'author', 'Ana', 'mine', 'note', 'entry-id', 'moment-id', 'percent', 'rate']) expect(text).not.toContain(banned);
  });
});
