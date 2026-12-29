// The owner's own daily sheets, medication list and what was noted for it. The record lives on the server and several
// people write in it, so the phone reads it online and keeps a per-account copy for an offline view; the owner's own
// changes are online calls and there is no outbox for a care record.
import type { Client } from '../auth/emailAuth';
import { isListOutcome, medicationBody } from '../contacts/contactsRepository';
import type { CareMedicationDraft, DoseKey, ListOutcome } from '../contacts/contactsRepository';
import { parseCareDay, parseCareDose, parseCareMedication } from '../contacts/sharedRecord';
import type { SharedCareDay, SharedCareDose, SharedCareMedication } from '../contacts/sharedRecord';
import { isRecord } from '../lib/guards';
import { kvGetJson, kvRemove, kvSet } from '../lib/kv';
import { toRequestErrorKind, toThrownErrorKind } from '../lib/requestResult';
import type { RequestResult } from '../lib/requestResult';
import { supabase } from '../lib/supabase';

export interface OwnCareDay extends SharedCareDay {
  /** What the owner called the contact who saved it last, as it was then. */
  authorLabel: string;
}

// The columns the owner is granted that a screen shows: never the grant that saved the sheet. Row-level security scopes the read.
const DAY_COLUMNS = 'local_date,author_label,sleep,ate,drank,pain,fell,hit_head';

const dayKey = (userId: string): string => `careday.${userId}`;

// A row comes from the server under its column names and from the offline copy under the phone's. The column wins when
// it is there at all: a null it carries is an answer ("not said"), not a missing field.
function ownDay(row: unknown): OwnCareDay | null {
  if (!isRecord(row)) return null;
  const parsed = parseCareDay({ ...row, localDate: 'local_date' in row ? row.local_date : row.localDate, hitHead: 'hit_head' in row ? row.hit_head : row.hitHead });
  const authorLabel = 'author_label' in row ? row.author_label : row.authorLabel;
  return parsed === null || typeof authorLabel !== 'string' ? null : { ...parsed, authorLabel };
}

function isDayList(value: unknown): value is OwnCareDay[] {
  return Array.isArray(value) && value.every((item: unknown) => ownDay(item) !== null);
}

/** The sheets from `since` (a calendar day) on, newest first. Never caches: the caller knows whose answer it is. */
export async function fetchCareDays(since: string, client: Client = supabase): Promise<RequestResult<OwnCareDay[]>> {
  try {
    const { data, error, status } = await client.from('care_days').select(DAY_COLUMNS).gte('local_date', since).order('local_date', { ascending: false });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    const days = (data as unknown[]).map(ownDay);
    return days.some((day) => day === null) ? { ok: false, kind: 'unknown' } : { ok: true, value: days as OwnCareDay[] };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner removes a day's sheet of their own record, of any age. False when nothing was removed. */
export async function removeCareDay(localDate: string, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_care_day', { p_local_date: localDate });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `userId`'s sheets from their last online read; null when there is none (or it is unreadable). */
export function readCachedCareDays(userId: string): OwnCareDay[] | null {
  return kvGetJson(dayKey(userId), isDayList);
}

export function writeCachedCareDays(userId: string, days: readonly OwnCareDay[]): void {
  kvSet(dayKey(userId), JSON.stringify(days));
}

/** Only `removeCachedCareLog`, the sign-out cleanup's call, uses this. */
export function removeCachedCareDays(userId: string): void {
  kvRemove(dayKey(userId));
}

export interface OwnCareMedication extends SharedCareMedication {
  /** What the owner called the contact who saved it last; null when the owner did. */
  authorLabel: string | null;
}

export interface OwnCareDose extends SharedCareDose {
  /** What the owner called the contact who noted it last, as it was then. */
  authorLabel: string;
}

// As for a sheet: the columns a screen shows, never the grant that saved the row.
const MEDICATION_COLUMNS = 'id,name,dose_text,since_month,retired_on,author_label';
const DOSE_COLUMNS = 'medication_id,local_date,day_part,status,author_label';
/** Rows a request asks for: the API's own cap on one answer. */
const DOSE_PAGE = 1000;

const medicationsKey = (userId: string): string => `caremeds.${userId}`;
const dosesKey = (userId: string): string => `caredoses.${userId}`;

function ownMedication(row: unknown): OwnCareMedication | null {
  if (!isRecord(row)) return null;
  const parsed = parseCareMedication({
    ...row,
    doseText: 'dose_text' in row ? row.dose_text : row.doseText,
    sinceMonth: 'since_month' in row ? row.since_month : row.sinceMonth,
    retiredOn: 'retired_on' in row ? row.retired_on : row.retiredOn,
  });
  const authorLabel = 'author_label' in row ? row.author_label : row.authorLabel;
  return parsed === null || !(authorLabel === null || typeof authorLabel === 'string') ? null : { ...parsed, authorLabel };
}

function ownDose(row: unknown): OwnCareDose | null {
  if (!isRecord(row)) return null;
  const parsed = parseCareDose({
    ...row,
    medicationId: 'medication_id' in row ? row.medication_id : row.medicationId,
    localDate: 'local_date' in row ? row.local_date : row.localDate,
    dayPart: 'day_part' in row ? row.day_part : row.dayPart,
  });
  const authorLabel = 'author_label' in row ? row.author_label : row.authorLabel;
  return parsed === null || typeof authorLabel !== 'string' ? null : { ...parsed, authorLabel };
}

const isMedicationList = (value: unknown): value is OwnCareMedication[] => Array.isArray(value) && value.every((item: unknown) => ownMedication(item) !== null);
const isDoseList = (value: unknown): value is OwnCareDose[] => Array.isArray(value) && value.every((item: unknown) => ownDose(item) !== null);

/** Every entry of the owner's list, by name, the retired ones included. Never caches. */
export async function fetchCareMedications(client: Client = supabase): Promise<RequestResult<OwnCareMedication[]>> {
  try {
    const { data, error, status } = await client.from('care_medications').select(MEDICATION_COLUMNS).order('name').order('id');
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    const entries = (data as unknown[]).map(ownMedication);
    return entries.some((entry) => entry === null) ? { ok: false, kind: 'unknown' } : { ok: true, value: entries as OwnCareMedication[] };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/**
 * The answers from `since` (a calendar day) on, newest first, read page by page until an empty page: a full list answered
 * four times a day passes one page within days, and the summary counts every row. The next page starts after the rows
 * received, not after the rows asked for, so a server that gives fewer in one answer is still read whole. Never caches.
 */
export async function fetchCareDoses(since: string, client: Client = supabase): Promise<RequestResult<OwnCareDose[]>> {
  try {
    // By key: a row that slid onto the next page because someone wrote between two requests is kept once.
    const doses = new Map<string, OwnCareDose>();
    for (let from = 0; ; ) {
      // The order names every column of the key, so the pages follow one another.
      const { data, error, status } = await client.from('care_doses').select(DOSE_COLUMNS).gte('local_date', since)
        .order('local_date', { ascending: false }).order('day_part').order('medication_id').range(from, from + DOSE_PAGE - 1);
      if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
      const page = (data as unknown[]).map(ownDose);
      if (page.some((dose) => dose === null)) return { ok: false, kind: 'unknown' };
      if (page.length === 0) return { ok: true, value: [...doses.values()] };
      for (const dose of page as OwnCareDose[]) doses.set(`${dose.medicationId}:${dose.localDate}:${dose.dayPart}`, dose);
      from += page.length;
    }
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner adds or replaces one entry of their own list. */
export async function saveCareMedication(entry: CareMedicationDraft, client: Client = supabase): Promise<RequestResult<ListOutcome>> {
  try {
    const { data, error, status } = await client.rpc('save_care_medication', { p_medication: medicationBody(entry) });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return isListOutcome(data) ? { ok: true, value: data } : { ok: false, kind: 'unknown' };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner deletes an entry with everything noted for it. False when nothing was deleted. */
export async function removeCareMedication(id: string, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_care_medication', { p_medication_id: id });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner removes an answer of their own record, of any age. False when nothing was removed. */
export async function removeCareDose(dose: DoseKey, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_care_dose', { p_medication_id: dose.medicationId, p_local_date: dose.localDate, p_day_part: dose.dayPart });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `userId`'s list from their last online read; null when there is none (or it is unreadable). */
export function readCachedCareMedications(userId: string): OwnCareMedication[] | null {
  return kvGetJson(medicationsKey(userId), isMedicationList);
}

export function writeCachedCareMedications(userId: string, medications: readonly OwnCareMedication[]): void {
  kvSet(medicationsKey(userId), JSON.stringify(medications));
}

export function readCachedCareDoses(userId: string): OwnCareDose[] | null {
  return kvGetJson(dosesKey(userId), isDoseList);
}

// ponytail: the whole window in one value, about a megabyte for a full list answered four times a day; a copy of the
// last weeks only is the upgrade if that weighs on a phone.
export function writeCachedCareDoses(userId: string, doses: readonly OwnCareDose[]): void {
  kvSet(dosesKey(userId), JSON.stringify(doses));
}

/** The list and its answers together. Only `removeCachedCareLog`, the sign-out cleanup's call, uses this. */
export function removeCachedCareMedications(userId: string): void {
  kvRemove(medicationsKey(userId));
  kvRemove(dosesKey(userId));
}
