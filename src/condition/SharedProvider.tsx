// Puts another person's followed conditions in view around the one screen that shows their shared record: its sections
// and numbers are theirs, not the viewer's. With nothing this build knows, the screen shows no section.
import { useMemo } from 'react';

import { ConditionProvider } from './ConditionProvider';
import { followedPack, followedPacks, NOTHING_FOLLOWED } from './index';

export function SharedProvider({ following, children }: { following: readonly string[]; children: React.ReactNode }): React.JSX.Element {
  // Keyed on the ids, so a refreshed record with the same choice keeps the same list.
  const key = following.join(',');
  const followed = useMemo(() => followedPacks(key === '' ? [] : key.split(',')), [key]);
  return (
    <ConditionProvider pack={followedPack(followed.map((pack) => pack.id)) ?? NOTHING_FOLLOWED} followed={followed}>
      {children}
    </ConditionProvider>
  );
}
