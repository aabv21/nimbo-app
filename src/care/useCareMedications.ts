// The owner's medication list and what was noted for it, for one signed-in account: the copy on this phone at once,
// then the server's on every focus and resume.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { currentUserId } from '../auth/currentUser';
import type { RequestErrorKind } from '../lib/requestResult';
import { useOnResume } from '../lib/useOnResume';
import { fetchCareDoses, fetchCareMedications, readCachedCareDoses, readCachedCareMedications, writeCachedCareDoses, writeCachedCareMedications } from './careDailyRepository';
import type { OwnCareDose, OwnCareMedication } from './careDailyRepository';
import { firstDay } from './useCareLog';

export interface CareMedications {
  /** Every entry, by name, the retired ones included; null while there is neither a copy nor an answer. */
  medications: readonly OwnCareMedication[] | null;
  /** The window's answers, newest first; null like `medications`. */
  doses: readonly OwnCareDose[] | null;
  /** This visit's reads succeeded, so what is shown is the server's and a change can be tried. */
  live: boolean;
  /** Why the last read failed; the copy, if any, stays shown. */
  readError: RequestErrorKind | undefined;
  /** A read is on its way: what is shown, live or not, is from before it. */
  reading: boolean;
  refresh: () => void;
}

/** Bound to one account: an answer that settles after the account changed is dropped, never shown or cached. */
export function useCareMedications(userId: string, today: string, windowDays: number): CareMedications {
  const [shown, setShown] = useState<Omit<CareMedications, 'refresh' | 'reading'>>(() => ({
    medications: readCachedCareMedications(userId), doses: readCachedCareDoses(userId), live: false, readError: undefined,
  }));
  const [reading, setReading] = useState(false);
  const reads = useRef(0);
  const since = firstDay(today, windowDays);

  const refresh = useCallback(() => {
    reads.current += 1;
    const read = reads.current;
    setReading(true);
    void Promise.all([fetchCareMedications(), fetchCareDoses(since)]).then(([medications, doses]) => {
      if (read !== reads.current || currentUserId() !== userId) return;
      setReading(false);
      if (!medications.ok || !doses.ok) {
        setShown((previous) => ({ ...previous, live: false, readError: !medications.ok ? medications.kind : !doses.ok ? doses.kind : undefined }));
        return;
      }
      setShown({ medications: medications.value, doses: doses.value, live: true, readError: undefined });
    });
  }, [since, userId]);

  useFocusEffect(refresh);
  useOnResume(refresh);

  // The offline copy follows what a live read shows; the sign-out cleanup in `SyncProvider` removes it.
  useEffect(() => {
    if (!shown.live || currentUserId() !== userId) return;
    if (shown.medications !== null) writeCachedCareMedications(userId, shown.medications);
    if (shown.doses !== null) writeCachedCareDoses(userId, shown.doses);
  }, [shown, userId]);

  return { ...shown, reading, refresh };
}
