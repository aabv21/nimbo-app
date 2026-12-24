// The conditions Nimbo knows. An unknown id is an error: no path falls back to a default condition.
import { brainHealth } from './brainHealth.ts';
import { caregiving } from './caregiving.ts';
import { careRecord } from './careRecord.ts';
import { migraine } from './migraine.ts';
import type { ConditionModules, ConditionPack, ModuleName, PackWith, RedFlagKey } from './types.ts';

/** What a profile cached before `profiles.following` existed follows: the one condition there was. */
export const FOLLOWED_BEFORE_CHOICE: readonly string[] = Object.freeze(['migraine']);

// A null prototype, so an inherited name such as `toString` is not a condition.
export const conditions: Readonly<Record<string, ConditionPack>> = Object.freeze(
  Object.assign(Object.create(null) as Record<string, ConditionPack>, { migraine, brain_health: brainHealth, care_record: careRecord, caregiving }),
);

/** The registered ids, in the registry's order: what a person can choose from. */
export const CONDITION_IDS: readonly string[] = Object.freeze(Object.keys(conditions));

/** Every red flag a registered condition can raise: what a companion reply may carry. */
export const RED_FLAG_KEYS: readonly RedFlagKey[] = Object.freeze(Object.values(conditions).flatMap((pack) => pack.redFlags.map((flag) => flag.key)));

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

/** The pack of someone with no condition this code knows: no module and no red flag, so only the shell is left. */
export const NOTHING_FOLLOWED: ConditionPack = Object.freeze({
  id: 'nothing',
  dayStartHour: 0,
  familyKey: null,
  redFlags: Object.freeze([]),
  push: Object.freeze({ sameCauseHours: 0, perRunMax: 0 }),
  modules: Object.freeze({}),
});

/**
 * One pack with every module and every red flag of `packs`; registered packs share neither (`registry.test.ts`).
 * NOTE: the day start and the push limits are the first pack's; give each module its own once a second pack needs other values.
 */
export function composePacks(packs: readonly ConditionPack[]): ConditionPack {
  const [first, ...rest] = packs;
  if (first === undefined) return NOTHING_FOLLOWED;
  if (rest.length === 0) return first;
  return Object.freeze({
    ...first,
    id: packs.map((pack) => pack.id).join('+'),
    redFlags: Object.freeze(packs.flatMap((pack) => pack.redFlags)),
    modules: Object.freeze(Object.assign({}, ...packs.map((pack) => pack.modules)) as ConditionModules),
  });
}

/** The registered packs among `following`, one by one, in the registry's order; an id this code does not know is left out. */
export function followedPacks(following: readonly string[]): readonly ConditionPack[] {
  return Object.values(conditions).filter((pack) => following.includes(pack.id));
}

// Kept per set, so the same choice is the same object: a hook's dependency and the companion's tool list stay stable.
const composed = new Map<string, ConditionPack>();

/**
 * What a person gets for the ids in `profiles.following`, in the registry's order: the registered pack itself for one,
 * a composed one for several. An id this code does not know is left out; null when none is known, never a default.
 */
export function followedPack(following: readonly string[]): ConditionPack | null {
  const packs = followedPacks(following);
  if (packs.length === 0) return null;
  const key = packs.map((pack) => pack.id).join('+');
  const pack = composed.get(key) ?? composePacks(packs);
  composed.set(key, pack);
  return pack;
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
  habits: Object.freeze([] as const),
  carelog: Object.freeze([] as const),
  strain: Object.freeze([] as const),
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
