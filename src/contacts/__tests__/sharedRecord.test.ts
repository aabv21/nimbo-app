import { formatCode, formatDay } from '../format';
import { parseSharedRecord } from '../sharedRecord';

const RECORD = {
  sharedName: 'Mum',
  following: ['migraine', 'brain_health'],
  today: '2026-12-10',
  episodes: [{ localDate: '2026-12-07', minutes: 360, intensity: 7 }],
  medications: [{ name: 'Sumatriptan', doseDaysThisMonth: 3 }],
  checkins: [{ localDate: '2026-12-09', sleepBand: '6_7', stress: 'high' }],
  habitDays: [{ localDate: '2026-12-08', activityMinutes: 30, vigorous: false, social: true, mental: false }],
  role: 'writer',
  writing: 'yes',
  dailyWriting: 'yes',
  careDays: [{ localDate: '2026-12-10', sleep: 'well', ate: null, drank: 'little', pain: false, fell: true, hitHead: false }],
  moments: [{ id: '10000000-0000-4000-8000-000000000001', localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness', 'repeated_questions'], distress: 2, before: ['tired'], helped: ['calm_voice'], length: '10_30', note: 'After the visit.', mine: true }],
};
const MOMENT = RECORD.moments[0];
const DAY = RECORD.careDays[0];

test('a whole record parses to itself', () => {
  expect(parseSharedRecord(RECORD)).toEqual(RECORD);
});

test('a part the owner does not follow stays null, apart from an empty one', () => {
  const parsed = parseSharedRecord({ ...RECORD, episodes: null, medications: null, checkins: null, habitDays: [], moments: null, careDays: null, dailyWriting: 'no' });
  expect(parsed).toMatchObject({ episodes: null, medications: null, checkins: null, habitDays: [], moments: null, careDays: null, dailyWriting: 'no' });
});

test('an open attack, an attack with no intensity and an unanswered check-in are kept', () => {
  const parsed = parseSharedRecord({
    ...RECORD,
    episodes: [{ localDate: '2026-12-10', minutes: null, intensity: null }],
    checkins: [{ localDate: '2026-12-09', sleepBand: null, stress: null }],
  });
  expect(parsed?.episodes).toEqual([{ localDate: '2026-12-10', minutes: null, intensity: null }]);
  expect(parsed?.checkins).toEqual([{ localDate: '2026-12-09', sleepBand: null, stress: null }]);
});

test('a moment with nothing optional is kept: no length, no note, nothing before, nothing that helped', () => {
  const bare = { ...MOMENT, before: [], helped: [], length: null, note: null, mine: false };
  expect(parseSharedRecord({ ...RECORD, role: 'viewer', writing: 'no', moments: [bare] })).toMatchObject({ role: 'viewer', writing: 'no', moments: [bare] });
  expect(parseSharedRecord({ ...RECORD, writing: 'consent', moments: [] })).toMatchObject({ writing: 'consent', moments: [] });
});

test('only the listed fields are kept: anything more the server sent never reaches a screen', () => {
  const parsed = parseSharedRecord({
    ...RECORD,
    email: 'owner@example.com',
    timeZone: 'America/Bogota',
    episodes: [{ ...RECORD.episodes[0], notes: 'private', id: 'e1', startedAt: '2026-12-07T10:00:00Z' }],
    medications: [{ ...RECORD.medications[0], dose_text: '50 mg', kind: 'acute' }],
    habitDays: [{ ...RECORD.habitDays[0], alcohol: true, smoked: true }],
    moments: [{ ...MOMENT, authorLabel: 'Ana', author_contact_id: 'c1', user_id: 'u1', createdAt: '2026-12-09T22:00:00Z' }],
  });
  expect(parsed).toEqual(RECORD);
});

test.each([
  ['not an object', 'record'],
  ['no shared name', { ...RECORD, sharedName: null }],
  ['a date that is not one', { ...RECORD, today: 'today' }],
  ['following that is not a list of ids', { ...RECORD, following: 'migraine' }],
  ['a part that is neither null nor a list', { ...RECORD, episodes: {} }],
  ['an attack without its day', { ...RECORD, episodes: [{ minutes: null, intensity: 3 }] }],
  ['an attack of negative length', { ...RECORD, episodes: [{ localDate: '2026-12-07', minutes: -5, intensity: 3 }] }],
  ['a medication without its count', { ...RECORD, medications: [{ name: 'x' }] }],
  // Shaped like a date and impossible: formatting it would throw while the screen renders.
  ['a day that does not exist', { ...RECORD, today: '2026-13-45' }],
  ['a check-in on a day that does not exist', { ...RECORD, checkins: [{ localDate: '2026-02-30', sleepBand: null, stress: null }] }],
  ['a sleep band this build does not know', { ...RECORD, checkins: [{ localDate: '2026-12-09', sleepBand: 'none', stress: 'low' }] }],
  ['a habit day whose minutes are text', { ...RECORD, habitDays: [{ ...RECORD.habitDays[0], activityMinutes: '30' }] }],
  ['no role', { ...RECORD, role: undefined }],
  ['a role this build does not know', { ...RECORD, role: 'owner' }],
  ['a writing state this build does not know', { ...RECORD, writing: 'maybe' }],
  ['moments that are neither null nor a list', { ...RECORD, moments: 'none' }],
  ['a moment without its id', { ...RECORD, moments: [{ ...MOMENT, id: undefined }] }],
  ['a moment on a day that does not exist', { ...RECORD, moments: [{ ...MOMENT, localDate: '2026-02-30' }] }],
  ['a moment with no kind', { ...RECORD, moments: [{ ...MOMENT, kinds: [] }] }],
  ['a moment with four kinds', { ...RECORD, moments: [{ ...MOMENT, kinds: ['a', 'b', 'c', 'd'] }] }],
  ['a moment whose kinds are not text', { ...RECORD, moments: [{ ...MOMENT, kinds: [1] }] }],
  ['a distress of 4', { ...RECORD, moments: [{ ...MOMENT, distress: 4 }] }],
  ['a distress of 0', { ...RECORD, moments: [{ ...MOMENT, distress: 0 }] }],
  ['a note longer than the log takes', { ...RECORD, moments: [{ ...MOMENT, note: 'x'.repeat(281) }] }],
  ['a moment that does not say whose it is', { ...RECORD, moments: [{ ...MOMENT, mine: 'yes' }] }],
  ['no word on whether the daily part can be filled', { ...RECORD, dailyWriting: undefined }],
  ['a daily writing state this build does not know', { ...RECORD, dailyWriting: 'maybe' }],
  ['no days at all, neither null nor a list', { ...RECORD, careDays: undefined }],
  ['a sheet on a day that does not exist', { ...RECORD, careDays: [{ ...DAY, localDate: '2026-02-30' }] }],
  ['a sheet whose pain is not yes or no', { ...RECORD, careDays: [{ ...DAY, pain: 'yes' }] }],
  ['a sheet whose sleep is not text', { ...RECORD, careDays: [{ ...DAY, sleep: 3 }] }],
  ['a blow to the head without a fall', { ...RECORD, careDays: [{ ...DAY, fell: false, hitHead: true }] }],
  ['a sheet missing an answer\'s key', { ...RECORD, careDays: [{ localDate: '2026-12-10', sleep: 'well' }] }],
])('%s drops the whole answer rather than showing half a record', (_name, value) => {
  expect(parseSharedRecord(value)).toBeNull();
});

test('a code reads in two groups, and a day without its year', () => {
  expect(formatCode('K7QM2XRD')).toBe('K7QM-2XRD');
  expect(formatCode('SHORT')).toBe('SHORT');
  expect(formatDay('2026-12-07', 'en')).toBe('Dec 7');
  expect(formatDay('2026-12-07', 'es')).toMatch(/^7 dic/);
});
