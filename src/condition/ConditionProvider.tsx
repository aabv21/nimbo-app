// The pack in view, handed down the tree: screens and hooks read it here and hold none of their own. The app's is what
// the person follows (`FollowedProvider.tsx`); a test passes another.
import { createContext, useContext, useMemo } from 'react';

import type { ConditionModules, ConditionPack, ModuleName } from './index';

interface InView {
  pack: ConditionPack;
  followed: readonly ConditionPack[];
}

// No default: a screen outside a provider would otherwise show a condition nobody chose.
const ConditionContext = createContext<InView | null>(null);

/** `followed` holds each followed pack `pack` is made of; left out, `pack` stands alone. */
export function ConditionProvider({
  pack,
  followed,
  children,
}: {
  pack: ConditionPack;
  followed?: readonly ConditionPack[];
  children: React.ReactNode;
}): React.JSX.Element {
  const value = useMemo(() => ({ pack, followed: followed ?? [pack] }), [pack, followed]);
  return <ConditionContext.Provider value={value}>{children}</ConditionContext.Provider>;
}

function useInView(): InView {
  const value = useContext(ConditionContext);
  if (value === null) throw new Error('useCondition needs a ConditionProvider above it');
  return value;
}

export function useCondition(): ConditionPack {
  return useInView().pack;
}

/** Each condition the person follows, in the registry's order: for what belongs to one of them, such as Today's selector. */
export function useFollowed(): readonly ConditionPack[] {
  return useInView().followed;
}

/** That module's settings, or null when nothing followed declares it. */
export function useModule<K extends ModuleName>(name: K): NonNullable<ConditionModules[K]> | null {
  return useCondition().modules[name] ?? null;
}
