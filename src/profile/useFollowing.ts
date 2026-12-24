// What the person follows, changed from one place: the choice screen and Profile's "What I follow".
import { useCallback, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { CONDITION_IDS } from '../condition';
import { updateProfile } from './profileRepository';
import type { ProfileChanges } from './profileRepository';

/** `selected` among the ids this build knows, with every id it does not know kept as it was: a newer build's choice survives. */
export function nextFollowing(current: readonly string[], selected: readonly string[]): string[] {
  const unknown = current.filter((id) => !CONDITION_IDS.includes(id));
  return [...CONDITION_IDS.filter((id) => selected.includes(id)), ...unknown];
}

/**
 * Saves the choice, then shows it: the server stamps the first choice, and the gate waits for that stamp. `also` rides
 * in the same write, for what must change with the choice. Resolves false, with `failed` set, when nothing was saved.
 */
export function useFollowing(): {
  following: readonly string[];
  save: (selected: readonly string[], also?: Pick<ProfileChanges, 'coarseLocation'>) => Promise<boolean>;
  saving: boolean;
  failed: boolean;
} {
  const { profile, patchProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = profile?.following;

  const save = useCallback(
    async (selected: readonly string[], also: Pick<ProfileChanges, 'coarseLocation'> = {}): Promise<boolean> => {
      if (current === undefined) return false;
      setFailed(false);
      setSaving(true);
      try {
        const result = await updateProfile({ ...also, following: nextFollowing(current, selected) });
        if (!result.ok) {
          setFailed(true);
          return false;
        }
        patchProfile({ following: result.value.following, followingChosenAt: result.value.followingChosenAt });
        return true;
      } finally {
        setSaving(false);
      }
    },
    [current, patchProfile],
  );

  return { following: current ?? [], save, saving, failed };
}
