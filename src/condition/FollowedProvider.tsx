// Puts what the signed-in person follows (`profile.following`) in view: the phone's one way from an account to a pack.
import { useMemo } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { ConditionProvider } from './ConditionProvider';
import { followedPack, followedPacks, NOTHING_FOLLOWED } from './index';

/** Signed out, or with nothing this build knows, only the shell shows: never a condition the person did not choose. */
export function FollowedProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { profile } = useAuth();
  // Keyed on the ids, so a profile refetched with the same choice keeps the same list.
  const key = (profile?.following ?? []).join(',');
  const followed = useMemo(() => followedPacks(key === '' ? [] : key.split(',')), [key]);
  return (
    <ConditionProvider pack={followedPack(followed.map((pack) => pack.id)) ?? NOTHING_FOLLOWED} followed={followed}>
      {children}
    </ConditionProvider>
  );
}
