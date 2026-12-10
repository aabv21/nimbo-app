import { act, renderHook } from '@testing-library/react-native';

import { localDb } from '../../lib/local/db';
import { listOutbox } from '../../lib/outbox/outbox';
import { clearLocalDb } from '../../test/localDbTest';
import { saveHabitDay, useHabitDays } from '../habitStore';

jest.mock('expo-sqlite', () => require('../../test/sqliteNode'));

beforeEach(clearLocalDb);

const count = (table: 'habit_days' | 'checkins'): number =>
  // `table` is one of the two literals above.
  localDb().getFirstSync<{ n: number }>(`SELECT count(*) AS n FROM ${table};`)?.n ?? 0;

test('two saves for one date merge into one row and queue two save_habit_day calls with the keys given', () => {
  saveHabitDay('user-a', '2026-12-08', { activityMinutes: 30, vigorous: true, social: true });
  saveHabitDay('user-a', '2026-12-08', { alcohol: true });

  expect(localDb().getAllSync('SELECT user_id, local_date, activity_minutes, vigorous, social, mental, alcohol, smoked, dirty FROM habit_days;')).toEqual([
    { user_id: 'user-a', local_date: '2026-12-08', activity_minutes: 30, vigorous: 1, social: 1, mental: 0, alcohol: 1, smoked: 0, dirty: 1 },
  ]);
  const ops = listOutbox('user-a');
  expect(ops.map((op) => [op.kind, op.args])).toEqual([
    ['save_habit_day', { p_local_date: '2026-12-08', p_fields: { activity_minutes: 30, vigorous: true, social: true } }],
    ['save_habit_day', { p_local_date: '2026-12-08', p_fields: { alcohol: true } }],
  ]);
  expect(ops.map((op) => op.recordKey)).toEqual(['habit:2026-12-08', 'habit:2026-12-08']);
});

test('a correction sets minutes back to zero and a mark back to off', () => {
  saveHabitDay('user-a', '2026-12-08', { activityMinutes: 45, social: true });
  saveHabitDay('user-a', '2026-12-08', { activityMinutes: 0, social: false });
  expect(localDb().getFirstSync('SELECT activity_minutes, social FROM habit_days;')).toEqual({ activity_minutes: 0, social: 0 });
});

test('a day with nothing done is still an answered day', () => {
  saveHabitDay('user-a', '2026-12-08', {});
  expect(localDb().getFirstSync('SELECT activity_minutes, social, dirty FROM habit_days;')).toEqual({ activity_minutes: 0, social: 0, dirty: 1 });
  expect(listOutbox('user-a').map((op) => op.args)).toEqual([{ p_local_date: '2026-12-08', p_fields: {} }]);
});

test('a date or minutes the server would refuse writes nothing and queues nothing', () => {
  expect(() => {
    saveHabitDay('user-a', '1999-12-31', { activityMinutes: 30 });
  }).toThrow(RangeError);
  expect(() => {
    saveHabitDay('user-a', '2026-12-08', { activityMinutes: 1441 });
  }).toThrow(RangeError);
  expect(() => {
    saveHabitDay('user-a', '2026-12-08', { activityMinutes: 12.5 });
  }).toThrow(RangeError);
  expect(count('habit_days')).toBe(0);
  expect(listOutbox('user-a')).toEqual([]);
});

test('a habit day is no check-in: migraine\'s patterns and warnings, which count check-ins, see nothing new', () => {
  saveHabitDay('user-a', '2026-12-08', { activityMinutes: 30, alcohol: true });
  expect(count('checkins')).toBe(0);
});

test('useHabitDays reads the range for one user, oldest first, and follows a save', async () => {
  saveHabitDay('user-a', '2026-12-08', { activityMinutes: 30 });
  saveHabitDay('user-a', '2026-12-01', { activityMinutes: 10 });
  saveHabitDay('user-a', '2026-11-20', { activityMinutes: 60 });
  saveHabitDay('user-b', '2026-12-08', { activityMinutes: 90 });
  const { result } = await renderHook(() => useHabitDays('user-a', '2026-12-01', '2026-12-31'));
  expect(result.current.map((day) => [day.localDate, day.activityMinutes])).toEqual([
    ['2026-12-01', 10],
    ['2026-12-08', 30],
  ]);
  await act(async () => {
    saveHabitDay('user-a', '2026-12-09', { activityMinutes: 20, smoked: true });
    await Promise.resolve();
  });
  expect(result.current.map((day) => day.localDate)).toEqual(['2026-12-01', '2026-12-08', '2026-12-09']);
  expect(result.current[2]).toMatchObject({ smoked: true, dirty: true });
});
