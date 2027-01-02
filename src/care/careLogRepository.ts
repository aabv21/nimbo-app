// The owner's own care log: the difficult moments their trusted contacts wrote. Only `log_moment` writes them, so the
// phone reads them online and keeps a per-account copy for an offline view; there is no outbox for moments.
import type { Client } from '../auth/emailAuth';
import { parseMoment } from '../contacts/sharedRecord';
import type { SharedMoment } from '../contacts/sharedRecord';
import { isRecord } from '../lib/guards';
import { kvGet, kvGetJson, kvRemove, kvSet } from '../lib/kv';
import { toRequestErrorKind, toThrownErrorKind } from '../lib/requestResult';
import type { RequestResult } from '../lib/requestResult';
import { supabase } from '../lib/supabase';
import { removeCachedCareDays, removeCachedCareMedications } from './careDailyRepository';

export interface OwnMoment extends Omit<SharedMoment, 'mine'> {
  /** What the owner called the contact who wrote it, as it was then. */
  authorLabel: string;
  createdAt: string;
}

// The columns the owner is granted: every one but the grant that wrote the moment. Row-level security scopes the read.
const COLUMNS = 'id,author_label,local_date,day_part,kinds,distress,before,helped,length,note,created_at';

const cacheKey = (userId: string): string => `carelog.${userId}`;
const seenKey = (userId: string): string => `carelog.seen.${userId}`;

function own(row: unknown): OwnMoment | null {
  if (!isRecord(row)) return null;
  const parsed = parseMoment({ ...row, localDate: row.local_date ?? row.localDate, dayPart: row.day_part ?? row.dayPart });
  const authorLabel = row.author_label ?? row.authorLabel;
  const createdAt = row.created_at ?? row.createdAt;
  return parsed === null || typeof authorLabel !== 'string' || typeof createdAt !== 'string' ? null : { ...parsed, authorLabel, createdAt };
}

function isMomentList(value: unknown): value is OwnMoment[] {
  return Array.isArray(value) && value.every((item: unknown) => own(item) !== null);
}

/** The moments from `since` (a calendar day) on, newest first. Never caches: the caller knows whose answer it is. */
export async function fetchCareLog(since: string, client: Client = supabase): Promise<RequestResult<OwnMoment[]>> {
  try {
    const { data, error, status } = await client
      .from('care_moments')
      .select(COLUMNS)
      .gte('local_date', since)
      .order('local_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    const moments = (data as unknown[]).map(own);
    return moments.some((moment) => moment === null) ? { ok: false, kind: 'unknown' } : { ok: true, value: moments as OwnMoment[] };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `userId`'s log from their last online read; null when there is none (or it is unreadable). */
export function readCachedCareLog(userId: string): OwnMoment[] | null {
  return kvGetJson(cacheKey(userId), isMomentList);
}

export function writeCachedCareLog(userId: string, moments: readonly OwnMoment[]): void {
  kvSet(cacheKey(userId), JSON.stringify(moments));
}

/** When the newest moment the owner has looked at was written; null before the first look. */
export function readCareLogSeen(userId: string): string | null {
  return kvGet(seenKey(userId));
}

export function writeCareLogSeen(userId: string, createdAt: string): void {
  kvSet(seenKey(userId), createdAt);
}

/** Only the sign-out cleanup in `SyncProvider` calls this. */
export function removeCachedCareLog(userId: string): void {
  kvRemove(cacheKey(userId));
  kvRemove(seenKey(userId));
  removeCachedCareDays(userId);
  removeCachedCareMedications(userId);
}
