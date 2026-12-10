// Which followed condition's cards Today shows. The choice stays on this phone, per account, and filters cards only:
// an open attack, the warnings, the tabs and the reminders never depend on it.
import { useCallback, useState } from 'react';

import { hasModules } from '../condition';
import type { ConditionPack } from '../condition';
import { useCondition, useFollowed } from '../condition/ConditionProvider';
import { kvGet, kvSet } from '../lib/kv';

function viewKey(userId: string): string {
  return `today.view.${userId}`;
}

export function useTodayView(
  userId: string,
  attackOpen: boolean,
): { view: ConditionPack; followed: readonly ConditionPack[]; selected: string | null; select: (id: string) => void } {
  const pack = useCondition();
  const followed = useFollowed();
  const [stored, setStored] = useState(() => kvGet(viewKey(userId)));
  const select = useCallback(
    (id: string): void => {
      setStored(id);
      kvSet(viewKey(userId), id);
    },
    [userId],
  );
  // One condition, or none this build knows: everything followed is the view, and there is nothing to select.
  if (followed.length <= 1) return { view: pack, followed, selected: null, select };
  // A saved id that is no longer followed falls back to the first.
  const chosen = followed.find((item) => item.id === stored) ?? followed[0] ?? pack;
  // An open attack comes first: its cards show whatever was selected, and the selection is back once it ends.
  const view = attackOpen ? (followed.find((item) => hasModules(item, 'episodes')) ?? chosen) : chosen;
  return { view, followed, selected: view.id, select };
}
