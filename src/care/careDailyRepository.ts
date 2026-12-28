// The owner's own daily sheets: what their trusted contacts filled. Only `save_care_day` writes them, so the phone reads
// them online and keeps a per-account copy for an offline view; there is no outbox for a care record.
import type { Client } from '../auth/emailAuth';
import { parseCareDay } from '../contacts/sharedRecord';
import type { SharedCareDay } from '../contacts/sharedRecord';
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

function ownDay(row: unknown): OwnCareDay | null {
  if (!isRecord(row)) return null;
  const parsed = parseCareDay({ ...row, localDate: row.local_date ?? row.localDate, hitHead: row.hit_head ?? row.hitHead });
  const authorLabel = row.author_label ?? row.authorLabel;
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
