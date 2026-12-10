import { brainHealth } from '../../test/conditionFixture';
import { addDays, firstEditableDate, mondayOf, weekOf } from '../week';
import type { HabitDayInput } from '../week';

const settings = brainHealth.modules.habits;
const day = (localDate: string, activityMinutes: number, more: Partial<HabitDayInput> = {}): HabitDayInput => ({
  localDate,
  activityMinutes,
  vigorous: false,
  social: false,
  mental: false,
  alcohol: false,
  smoked: false,
  ...more,
});

test('a week runs from Monday to Sunday on the calendar', () => {
  // 2026-12-10 is a Thursday.
  expect(mondayOf('2026-12-10')).toBe('2026-12-07');
  expect(mondayOf('2026-12-07')).toBe('2026-12-07');
  expect(mondayOf('2026-12-13')).toBe('2026-12-07');
  expect(mondayOf('2026-12-14')).toBe('2026-12-14');
  expect(firstEditableDate('2026-12-10')).toBe('2026-11-30');
});

test('the week adds up what was logged, and a Sunday entry does not leak into the next Monday', () => {
  const weeks = weekOf(
    [day('2026-12-06', 60), day('2026-12-07', 30, { social: true }), day('2026-12-09', 45, { mental: true, alcohol: true }), day('2026-12-10', 20, { social: true })],
    '2026-12-10',
    settings,
  );
  expect(weeks.current.start).toBe('2026-12-07');
  expect(weeks.current.days.map((entry) => entry.minutes)).toEqual([30, null, 45, 20, null, null, null]);
  expect(weeks.current.days.map((entry) => entry.future)).toEqual([false, false, false, false, true, true, true]);
  expect(weeks.current).toMatchObject({ answered: 3, minutes: 95, atLeast: false, social: 2, mental: 1, alcohol: 1, smoked: 0 });
  expect(weeks.past).toHaveLength(4);
  expect(weeks.past[0]).toMatchObject({ start: '2026-11-30', answered: 1, minutes: 60 });
  expect(weeks.past[3]).toMatchObject({ start: '2026-11-09', answered: 0, minutes: 0 });
  expect(weeks.anySmoked).toBe(false);
});

test('a week with no entry is told apart from a week of zero minutes', () => {
  expect(weekOf([], '2026-12-10', settings).current.answered).toBe(0);
  const rested = weekOf([day('2026-12-08', 0)], '2026-12-10', settings).current;
  expect(rested).toMatchObject({ answered: 1, minutes: 0 });
  expect(rested.days[1]?.minutes).toBe(0);
});

test('a vigorous day counts twice, in the total and in its own cell: 75 vigorous minutes reach the 150', () => {
  const weeks = weekOf([day('2026-12-07', 45, { vigorous: true }), day('2026-12-08', 30, { vigorous: true })], '2026-12-10', settings);
  expect(weeks.current.minutes).toBe(settings.weeklyMinutes);
  expect(weeks.current.days.slice(0, 2).map((entry) => entry.minutes)).toEqual([90, 60]);
});

test('a day at the last choice makes the total a floor', () => {
  expect(weekOf([day('2026-12-07', 90)], '2026-12-10', settings).current.atLeast).toBe(true);
  expect(weekOf([day('2026-12-07', 60)], '2026-12-10', settings).current.atLeast).toBe(false);
});

test('tobacco is mentioned only when a week shown has it', () => {
  expect(weekOf([day('2026-11-10', 0, { smoked: true })], '2026-12-10', settings).anySmoked).toBe(true);
  // Five weeks back is no longer shown.
  expect(weekOf([day('2026-11-03', 0, { smoked: true })], '2026-12-10', settings).anySmoked).toBe(false);
});

test('alcohol recorded elsewhere counts once per day, with or without a habit entry', () => {
  const weeks = weekOf([day('2026-12-07', 30, { alcohol: true })], '2026-12-10', settings, new Set(['2026-12-07', '2026-12-08', '2026-11-30']));
  expect(weeks.current.alcohol).toBe(2);
  expect(weeks.current.answered).toBe(1);
  expect(weeks.past[0]?.alcohol).toBe(1);
});

test('a clock change leaves seven days in the week and each day in its place', () => {
  // Europe moves its clocks on 2026-03-29 and 2026-10-25; the United States on 2026-03-08 and 2026-11-01.
  for (const sunday of ['2026-03-29', '2026-10-25', '2026-03-08', '2026-11-01']) {
    const weeks = weekOf([day(sunday, 30), day(addDays(sunday, 1), 20)], sunday, settings);
    expect(weeks.current.days).toHaveLength(7);
    expect(new Set(weeks.current.days.map((entry) => entry.localDate)).size).toBe(7);
    expect(weeks.current.days[6]).toMatchObject({ localDate: sunday, minutes: 30 });
    expect(weeks.current.minutes).toBe(30);
    expect(weekOf([day(sunday, 30), day(addDays(sunday, 1), 20)], addDays(sunday, 1), settings).current.minutes).toBe(20);
  }
});

test('the year turns inside a week without losing a day', () => {
  const weeks = weekOf([day('2026-12-31', 30), day('2027-01-01', 30)], '2027-01-02', settings);
  expect(weeks.current.start).toBe('2026-12-28');
  expect(weeks.current.minutes).toBe(60);
});
