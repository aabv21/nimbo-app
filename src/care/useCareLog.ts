// The owner's care log for one signed-in account, moments and daily sheets: the copy on this phone at once, then the
// server's on every focus and resume, with how many contacts can write each now.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { currentUserId } from '../auth/currentUser';
import { fetchContacts } from '../contacts/contactsRepository';
import type { RequestErrorKind } from '../lib/requestResult';
import { useOnResume } from '../lib/useOnResume';
import { fetchCareDays, readCachedCareDays, writeCachedCareDays } from './careDailyRepository';
import type { OwnCareDay } from './careDailyRepository';
import { fetchCareLog, readCachedCareLog, writeCachedCareLog } from './careLogRepository';
import type { OwnMoment } from './careLogRepository';

export interface CareLog {
  /** Newest first; null while there is neither a copy nor an answer. */
  moments: readonly OwnMoment[] | null;
  /** The daily sheets of the same window, newest first; null like `moments`. */
  days: readonly OwnCareDay[] | null;
  /** This visit's reads succeeded, so what is shown is the server's and a delete can be tried. */
  live: boolean;
  /** Why the last read failed; the copy, if any, stays shown. */
  readError: RequestErrorKind | undefined;
  /** A read is on its way: what is shown, live or not, is from before it. */
  reading: boolean;
  /** How many contacts can write moments now; null when this visit could not ask, so the screen does not guess. */
  writers: number | null;
  /** How many of them can also fill the daily sheet: their grant is on the text that brought it. */
  dailyWriters: number | null;
  refresh: () => void;
}

const DAY_MS = 86_400_000;

/** The first day of a window of `windowDays` that ends on `today`: the same days `shared_record` sends a contact. */
export function firstDay(today: string, windowDays: number): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) - (windowDays - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** Bound to one account: an answer that settles after the account changed is dropped, never shown or cached. */
export function useCareLog(userId: string, today: string, windowDays: number): CareLog {
  const [shown, setShown] = useState<Omit<CareLog, 'refresh' | 'reading'>>(() => ({
    moments: readCachedCareLog(userId), days: readCachedCareDays(userId), live: false, readError: undefined, writers: null, dailyWriters: null,
  }));
  const [reading, setReading] = useState(false);
  const reads = useRef(0);
  const since = firstDay(today, windowDays);

  const refresh = useCallback(() => {
    reads.current += 1;
    const read = reads.current;
    setReading(true);
    void Promise.all([fetchCareLog(since), fetchCareDays(since), fetchContacts()]).then(([log, days, contacts]) => {
      if (read !== reads.current || currentUserId() !== userId) return;
      setReading(false);
      // A grant keeps what its own text covered: one from before the daily sheet still writes moments, and no sheet.
      const active = contacts.ok ? contacts.value.filter((contact) => contact.status === 'active' && contact.role === 'writer') : null;
      const writers = active === null ? null : active.filter((contact) => contact.covers.moments).length;
      const dailyWriters = active === null ? null : active.filter((contact) => contact.covers.daily).length;
      if (!log.ok || !days.ok) {
        setShown((previous) => ({ ...previous, live: false, readError: !log.ok ? log.kind : !days.ok ? days.kind : undefined, writers, dailyWriters }));
        return;
      }
      setShown({ moments: log.value, days: days.value, live: true, readError: undefined, writers, dailyWriters });
    });
  }, [since, userId]);

  useFocusEffect(refresh);
  useOnResume(refresh);

  // The offline copy follows what a live list shows; the sign-out cleanup in `SyncProvider` removes it.
  useEffect(() => {
    if (!shown.live || currentUserId() !== userId) return;
    if (shown.moments !== null) writeCachedCareLog(userId, shown.moments);
    if (shown.days !== null) writeCachedCareDays(userId, shown.days);
  }, [shown, userId]);

  return { ...shown, reading, refresh };
}
