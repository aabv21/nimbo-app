// The summary a trusted contact reads, as `shared_record` answers it. A part is null when the owner follows nothing it
// belongs to. Parsed strictly: a field of another shape drops the whole answer rather than showing half a record.
import type { SleepBand } from '../condition';
import { isRecord } from '../lib/guards';

export interface SharedEpisode {
  /** The day it started, on the owner's calendar. */
  localDate: string;
  /** Its length in whole minutes; null while it is open. */
  minutes: number | null;
  intensity: number | null;
}

export interface SharedMedication {
  name: string;
  doseDaysThisMonth: number;
}

export interface SharedCheckin {
  localDate: string;
  sleepBand: SleepBand | null;
  stress: 'low' | 'mid' | 'high' | null;
}

export interface SharedHabitDay {
  localDate: string;
  activityMinutes: number;
  vigorous: boolean;
  social: boolean;
  mental: boolean;
}

export interface SharedRecord {
  sharedName: string;
  /** What the owner follows, for the pack their sections and numbers come from. */
  following: readonly string[];
  /** The owner's calendar day, which the week and the month are counted on. Every date here is already theirs. */
  today: string;
  episodes: readonly SharedEpisode[] | null;
  medications: readonly SharedMedication[] | null;
  checkins: readonly SharedCheckin[] | null;
  habitDays: readonly SharedHabitDay[] | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLEEP: readonly string[] = ['lt5', '5_6', '6_7', '7_8', 'gt8'];
const STRESS: readonly string[] = ['low', 'mid', 'high'];
// A real calendar day, not only its shape: a date that cannot be formatted would throw while a screen renders.
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** `null` (the part is not shared) stays null; a list is parsed item by item, and one bad item fails the part. */
function part<T>(value: unknown, item: (row: Record<string, unknown>) => T | null): readonly T[] | null | undefined {
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  const parsed: T[] = [];
  for (const row of value as unknown[]) {
    const one = isRecord(row) ? item(row) : null;
    if (one === null) return undefined;
    parsed.push(one);
  }
  return parsed;
}

function episode(row: Record<string, unknown>): SharedEpisode | null {
  const { localDate, minutes, intensity } = row;
  if (!isDate(localDate) || !(minutes === null || isCount(minutes)) || !(intensity === null || isCount(intensity))) return null;
  return { localDate, minutes, intensity };
}

function medication(row: Record<string, unknown>): SharedMedication | null {
  const { name, doseDaysThisMonth } = row;
  if (typeof name !== 'string' || !isCount(doseDaysThisMonth)) return null;
  return { name, doseDaysThisMonth };
}

function checkin(row: Record<string, unknown>): SharedCheckin | null {
  const { localDate, sleepBand, stress } = row;
  if (!isDate(localDate)) return null;
  if (!(sleepBand === null || (typeof sleepBand === 'string' && SLEEP.includes(sleepBand)))) return null;
  if (!(stress === null || (typeof stress === 'string' && STRESS.includes(stress)))) return null;
  return { localDate, sleepBand: sleepBand as SharedCheckin['sleepBand'], stress: stress as SharedCheckin['stress'] };
}

function habitDay(row: Record<string, unknown>): SharedHabitDay | null {
  const { localDate, activityMinutes, vigorous, social, mental } = row;
  if (!isDate(localDate) || !isCount(activityMinutes)) return null;
  if (typeof vigorous !== 'boolean' || typeof social !== 'boolean' || typeof mental !== 'boolean') return null;
  return { localDate, activityMinutes, vigorous, social, mental };
}

export function parseSharedRecord(value: unknown): SharedRecord | null {
  if (!isRecord(value)) return null;
  const { sharedName, following, today } = value;
  if (typeof sharedName !== 'string' || !isDate(today)) return null;
  if (!Array.isArray(following) || !following.every((id): id is string => typeof id === 'string')) return null;
  const episodes = part(value.episodes, episode);
  const medications = part(value.medications, medication);
  const checkins = part(value.checkins, checkin);
  const habitDays = part(value.habitDays, habitDay);
  if (episodes === undefined || medications === undefined || checkins === undefined || habitDays === undefined) return null;
  return { sharedName, following, today, episodes, medications, checkins, habitDays };
}
