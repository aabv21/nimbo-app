// The habits week: what was logged from Monday to Sunday, added up against the pack's weekly amount. Pure date-string
// arithmetic, so a clock change or a trip never moves a day into another week.
import type { HabitSettings } from '../condition';

export interface HabitDayInput {
  localDate: string;
  activityMinutes: number;
  vigorous: boolean;
  social: boolean;
  mental: boolean;
  alcohol: boolean;
  smoked: boolean;
}

export interface WeekDay {
  localDate: string;
  /** The minutes as the total counts them (an intense day counts `vigorousFactor` times); null for a day with no entry. */
  minutes: number | null;
  /** After `today`: nothing to log yet. */
  future: boolean;
}

export interface WeekSummary {
  /** The Monday. */
  start: string;
  days: readonly WeekDay[];
  /** Days with an entry; 0 means the week has nothing to add up, which is not the same as 0 minutes. */
  answered: number;
  /** Minutes with a vigorous day counted `vigorousFactor` times. */
  minutes: number;
  /** A day was logged at the last choice ("that or more"), so the total is a floor. */
  atLeast: boolean;
  social: number;
  mental: number;
  alcohol: number;
  smoked: number;
}

export interface HabitWeeks {
  current: WeekSummary;
  /** The weeks before it, newest first. */
  past: readonly WeekSummary[];
  /** Whether any week shown has a day with tobacco: the app mentions it only then. */
  anySmoked: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function utcNoon(localDate: string): number {
  return Date.parse(`${localDate}T12:00:00Z`);
}

/** `localDate` moved by `days` on the calendar. */
export function addDays(localDate: string, days: number): string {
  return new Date(utcNoon(localDate) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week `localDate` is in. */
export function mondayOf(localDate: string): string {
  const weekday = new Date(utcNoon(localDate)).getUTCDay();
  return addDays(localDate, -((weekday + 6) % 7));
}

function summarize(start: string, byDate: ReadonlyMap<string, HabitDayInput>, today: string, settings: HabitSettings, alcoholDates: ReadonlySet<string>): WeekSummary {
  const top = Math.max(...settings.minuteChoices);
  const dates = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const logged = dates.flatMap((date) => byDate.get(date) ?? []);
  const counted = (day: HabitDayInput): number => day.activityMinutes * (day.vigorous ? settings.vigorousFactor : 1);
  return {
    start,
    days: dates.map((date) => ({ localDate: date, minutes: ((day) => (day === undefined ? null : counted(day)))(byDate.get(date)), future: date > today })),
    answered: logged.length,
    minutes: logged.reduce((sum, day) => sum + counted(day), 0),
    atLeast: logged.some((day) => day.activityMinutes >= top),
    social: logged.filter((day) => day.social).length,
    mental: logged.filter((day) => day.mental).length,
    alcohol: dates.filter((date) => byDate.get(date)?.alcohol === true || alcoholDates.has(date)).length,
    smoked: logged.filter((day) => day.smoked).length,
  };
}

/**
 * The week `today` is in and the `settings.pastWeeks` before it. `alcoholDates` are days another module already
 * recorded alcohol for (the check-in), so the question is asked in one place and counted here.
 */
export function weekOf(days: readonly HabitDayInput[], today: string, settings: HabitSettings, alcoholDates: ReadonlySet<string> = new Set()): HabitWeeks {
  const byDate = new Map(days.map((day) => [day.localDate, day]));
  const start = mondayOf(today);
  const current = summarize(start, byDate, today, settings, alcoholDates);
  const past = Array.from({ length: settings.pastWeeks }, (_, index) => summarize(addDays(start, -7 * (index + 1)), byDate, today, settings, alcoholDates));
  return { current, past, anySmoked: [current, ...past].some((week) => week.smoked > 0) };
}

/** The first day the week card lets a person log or correct: the Monday of the week before `today`'s. */
export function firstEditableDate(today: string): string {
  return addDays(mondayOf(today), -7);
}
