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

/** `consent`: a writer who has not yet agreed to the text about writing. */
export type Writing = 'no' | 'consent' | 'yes';

/** A difficult moment in the owner's care log. Its id names nothing but itself: its author removes it by it. */
export interface SharedMoment {
  id: string;
  localDate: string;
  dayPart: string;
  kinds: readonly string[];
  /** As seen in the person: 1 a little, 2 quite a lot, 3 a lot. */
  distress: 1 | 2 | 3;
  before: readonly string[];
  helped: readonly string[];
  length: string | null;
  note: string | null;
  /** Written through this grant. */
  mine: boolean;
}

/** One day's sheet in the owner's care record. An answer nobody gave is null; `hitHead` only goes with a fall. */
export interface SharedCareDay {
  localDate: string;
  sleep: string | null;
  ate: string | null;
  drank: string | null;
  pain: boolean | null;
  fell: boolean | null;
  hitHead: boolean | null;
}

/** An entry of the care record's medication list. Its id names nothing but itself: a dose is noted and the entry edited by it. */
export interface SharedCareMedication {
  id: string;
  name: string;
  /** As it is written on the prescription; a record, never an instruction. */
  doseText: string | null;
  /** `YYYY-MM`. */
  sinceMonth: string | null;
  /** The owner's day it was retired; null while it is on the list. */
  retiredOn: string | null;
}

/** What was noted for one medicine, day and part of the day. */
export interface SharedCareDose {
  medicationId: string;
  localDate: string;
  dayPart: string;
  status: string;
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
  role: 'viewer' | 'writer';
  /** Whether a moment can be written through this grant now. */
  writing: Writing;
  /** Null when the owner does not follow the care record, or the grant's text does not cover it. */
  moments: readonly SharedMoment[] | null;
  /** Whether the daily sheet can be filled through this grant now. */
  dailyWriting: Writing;
  /** Null when the owner does not follow the care record, or the grant's text is from before the daily sheet. */
  careDays: readonly SharedCareDay[] | null;
  /** Every entry of the list, by name, the retired ones included. Null like `careDays`. */
  careMedications: readonly SharedCareMedication[] | null;
  /** The window's answers, newest first. Null like `careDays`. */
  careDoses: readonly SharedCareDose[] | null;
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

const isKeys = (value: unknown): value is string[] => Array.isArray(value) && value.every((key) => typeof key === 'string');
const isText = (value: unknown): value is string | null => value === null || typeof value === 'string';
const isWriting = (value: unknown): value is Writing => value === 'no' || value === 'consent' || value === 'yes';
/** The longest note the care log takes. */
export const NOTE_MAX = 280;

/** The fields every moment has, whoever reads it; the caller adds what is its own (`mine`, or the author's label). */
export function parseMoment(row: Record<string, unknown>): Omit<SharedMoment, 'mine'> | null {
  const { id, localDate, dayPart, kinds, distress, before, helped, length, note } = row;
  if (typeof id !== 'string' || id === '' || !isDate(localDate) || typeof dayPart !== 'string') return null;
  if (!isKeys(kinds) || kinds.length < 1 || kinds.length > 3 || !isKeys(before) || !isKeys(helped)) return null;
  if (distress !== 1 && distress !== 2 && distress !== 3) return null;
  if (!isText(length) || !isText(note) || (note !== null && note.length > NOTE_MAX)) return null;
  return { id, localDate, dayPart, kinds, distress, before, helped, length, note };
}

const isAnswer = (value: unknown): value is boolean | null => value === null || typeof value === 'boolean';

/** A day's sheet, whoever reads it: every answer's key is there, null when not answered. */
export function parseCareDay(row: Record<string, unknown>): SharedCareDay | null {
  const { localDate, sleep, ate, drank, pain, fell, hitHead } = row;
  if (!isDate(localDate) || !isText(sleep) || !isText(ate) || !isText(drank)) return null;
  if (!isAnswer(pain) || !isAnswer(fell) || !isAnswer(hitHead) || (hitHead !== null && fell !== true)) return null;
  return { localDate, sleep, ate, drank, pain, fell, hitHead };
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const isName = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** A list entry, whoever reads it. */
export function parseCareMedication(row: Record<string, unknown>): SharedCareMedication | null {
  const { id, name, doseText, sinceMonth, retiredOn } = row;
  if (!isName(id) || !isName(name) || !isText(doseText)) return null;
  if (!(sinceMonth === null || (typeof sinceMonth === 'string' && MONTH.test(sinceMonth))) || !(retiredOn === null || isDate(retiredOn))) return null;
  return { id, name, doseText, sinceMonth, retiredOn };
}

/** An answer, whoever reads it. */
export function parseCareDose(row: Record<string, unknown>): SharedCareDose | null {
  const { medicationId, localDate, dayPart, status } = row;
  if (!isName(medicationId) || !isDate(localDate) || !isName(dayPart) || !isName(status)) return null;
  return { medicationId, localDate, dayPart, status };
}

function moment(row: Record<string, unknown>): SharedMoment | null {
  const parsed = parseMoment(row);
  return parsed === null || typeof row.mine !== 'boolean' ? null : { ...parsed, mine: row.mine };
}

export function parseSharedRecord(value: unknown): SharedRecord | null {
  if (!isRecord(value)) return null;
  const { sharedName, following, today, role, writing, dailyWriting } = value;
  if (typeof sharedName !== 'string' || !isDate(today)) return null;
  if ((role !== 'viewer' && role !== 'writer') || !isWriting(writing) || !isWriting(dailyWriting)) return null;
  if (!Array.isArray(following) || !following.every((id): id is string => typeof id === 'string')) return null;
  const episodes = part(value.episodes, episode);
  const medications = part(value.medications, medication);
  const checkins = part(value.checkins, checkin);
  const habitDays = part(value.habitDays, habitDay);
  const moments = part(value.moments, moment);
  const careDays = part(value.careDays, parseCareDay);
  const careMedications = part(value.careMedications, parseCareMedication);
  const careDoses = part(value.careDoses, parseCareDose);
  if (episodes === undefined || medications === undefined || checkins === undefined || habitDays === undefined || moments === undefined || careDays === undefined) return null;
  if (careMedications === undefined || careDoses === undefined) return null;
  return { sharedName, following, today, episodes, medications, checkins, habitDays, role, writing, moments, dailyWriting, careDays, careMedications, careDoses };
}
