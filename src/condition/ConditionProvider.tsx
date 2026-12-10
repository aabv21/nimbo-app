// The condition in view, handed down the tree: screens and hooks read the pack here and hold none of their own, so a
// test can put another condition in view.
import { createContext, useContext } from 'react';

import { CONDITION_IN_VIEW, packFor } from './index';
import type { ConditionModules, ConditionPack, ModuleName } from './index';

// The context's default is the provider's own source, not a fallback: a screen rendered without the provider, as a
// screen test does, sees the same pack the provider would give it.
const ConditionContext = createContext<ConditionPack>(packFor(CONDITION_IN_VIEW));

export function ConditionProvider({ pack, children }: { pack?: ConditionPack; children: React.ReactNode }): React.JSX.Element {
  return <ConditionContext.Provider value={pack ?? packFor(CONDITION_IN_VIEW)}>{children}</ConditionContext.Provider>;
}

export function useCondition(): ConditionPack {
  return useContext(ConditionContext);
}

/** That module's settings, or null when the condition in view does not declare it. */
export function useModule<K extends ModuleName>(name: K): NonNullable<ConditionModules[K]> | null {
  return useCondition().modules[name] ?? null;
}
