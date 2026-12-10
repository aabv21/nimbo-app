// The conditions Nimbo knows. An unknown id is an error: no path falls back to a default condition.
import { migraine } from './migraine.ts';
import type { ConditionPack, ModuleName, PackWith } from './types.ts';

/** The condition both the phone and the functions serve until a user's own choice is read. */
export const CONDITION_IN_VIEW = 'migraine';

// A null prototype, so an inherited name such as `toString` is not a condition.
export const conditions: Readonly<Record<string, ConditionPack>> = Object.freeze(
  Object.assign(Object.create(null) as Record<string, ConditionPack>, { migraine }),
);

export class UnknownConditionError extends Error {
  readonly conditionId: string;
  constructor(conditionId: string) {
    super(`Unknown condition: ${conditionId}`);
    this.name = 'UnknownConditionError';
    this.conditionId = conditionId;
  }
}

export function packFor(id: string): ConditionPack {
  const pack = conditions[id];
  if (pack === undefined) throw new UnknownConditionError(id);
  return pack;
}

/** The condition a function serves for one user. */
export function conditionInView(_userId: string): ConditionPack {
  return packFor(CONDITION_IN_VIEW);
}

export function hasModules<K extends ModuleName>(pack: ConditionPack, ...names: readonly K[]): pack is PackWith<K> {
  return names.every((name) => pack.modules[name] !== undefined);
}

/** `pack` narrowed for a test or a script; the error names the modules it lacks. A handler branches with `hasModules`. */
export function requireModules<K extends ModuleName>(pack: ConditionPack, ...names: readonly K[]): PackWith<K> {
  if (hasModules(pack, ...names)) return pack;
  const missing = names.filter((name) => pack.modules[name] === undefined);
  throw new Error(`${pack.id} does not declare ${missing.join(', ')}`);
}

export function packsWith<K extends ModuleName>(...names: readonly K[]): readonly PackWith<K>[] {
  return Object.values(conditions).filter((pack): pack is PackWith<K> => hasModules(pack, ...names));
}

/**
 * The modules each module's code reads besides its own settings; a registered pack declares them all. Each row keeps
 * its exact names, so `hasModules(pack, 'signals', ...MODULE_NEEDS.signals)` narrows to `SignalsPack` and no further.
 */
export const MODULE_NEEDS = Object.freeze({
  episodes: Object.freeze([] as const),
  cabinet: Object.freeze([] as const),
  checkin: Object.freeze([] as const),
  overuse: Object.freeze(['cabinet'] as const),
  insights: Object.freeze(['episodes', 'checkin'] as const),
  // `computeSignals` runs every rule together, and reads the insights' window as its history.
  signals: Object.freeze(['episodes', 'cabinet', 'overuse', 'checkin', 'insights'] as const),
  // The prompt names every tool, and the tools read every other module.
  companion: Object.freeze(['episodes', 'cabinet', 'overuse', 'checkin', 'insights', 'signals'] as const),
} satisfies Record<ModuleName, readonly ModuleName[]>);

/** One line per module the pack declares without a module it needs, such as `overuse needs cabinet`. */
export function missingDependencies(pack: ConditionPack): readonly string[] {
  return (Object.keys(pack.modules) as ModuleName[]).flatMap((name) =>
    MODULE_NEEDS[name].filter((need) => !hasModules(pack, need)).map((need) => `${name} needs ${need}`),
  );
}
