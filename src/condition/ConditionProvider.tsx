// The condition in view, handed down the tree: screens and hooks read the pack here and hold none of their own, so a
// test can put another condition in view.
import { createContext, useContext } from 'react';

import { CONDITION_IN_VIEW, packFor } from './index';
import type { ConditionModules, ConditionPack, ModuleName } from './index';

// The single source in this step, not a fallback: a screen rendered without the provider sees the same pack.
const inView = packFor(CONDITION_IN_VIEW);
const ConditionContext = createContext<ConditionPack>(inView);

export function ConditionProvider({ pack, children }: { pack?: ConditionPack; children: React.ReactNode }): React.JSX.Element {
  return <ConditionContext.Provider value={pack ?? inView}>{children}</ConditionContext.Provider>;
}

export function useCondition(): ConditionPack {
  return useContext(ConditionContext);
}

/** That module's settings, or null when the condition in view does not declare it. */
export function useModule<K extends ModuleName>(name: K): NonNullable<ConditionModules[K]> | null {
  return useCondition().modules[name] ?? null;
}
