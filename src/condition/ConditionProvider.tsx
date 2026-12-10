// The pack in view, handed down the tree: screens and hooks read it here and hold none of their own. The app's is what
// the person follows (`FollowedProvider.tsx`); a test passes another.
import { createContext, useContext } from 'react';

import type { ConditionModules, ConditionPack, ModuleName } from './index';

// No default: a screen outside a provider would otherwise show a condition nobody chose.
const ConditionContext = createContext<ConditionPack | null>(null);

export function ConditionProvider({ pack, children }: { pack: ConditionPack; children: React.ReactNode }): React.JSX.Element {
  return <ConditionContext.Provider value={pack}>{children}</ConditionContext.Provider>;
}

export function useCondition(): ConditionPack {
  const pack = useContext(ConditionContext);
  if (pack === null) throw new Error('useCondition needs a ConditionProvider above it');
  return pack;
}

/** That module's settings, or null when nothing followed declares it. */
export function useModule<K extends ModuleName>(name: K): NonNullable<ConditionModules[K]> | null {
  return useCondition().modules[name] ?? null;
}
