import {
  type ConditionPack,
  composePacks,
  conditions,
  FOLLOWED_BEFORE_CHOICE,
  followedPack,
  hasModules,
  matchRedFlagsAnyLocale,
  MODULE_NEEDS,
  missingDependencies,
  NOTHING_FOLLOWED,
  packFor,
  packsWith,
  requireModules,
  UnknownConditionError,
} from '../index.ts';
import { checkinOnly, episodesAndCabinet } from './fixtureCondition.ts';

const thrownBy = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('expected a throw');
};

test('packFor returns the registered pack', () => {
  expect(packFor('migraine').id).toBe('migraine');
});
test('an unknown id throws and never becomes migraine', () => {
  expect(() => packFor('alzheimer')).toThrow(UnknownConditionError);
  expect(() => packFor('')).toThrow(UnknownConditionError);
  expect(() => packFor('toString')).toThrow(UnknownConditionError);
  const error = thrownBy(() => packFor('alzheimer'));
  expect(error).toBeInstanceOf(UnknownConditionError);
  expect(error).toMatchObject({ name: 'UnknownConditionError', conditionId: 'alzheimer' });
});
test('every registered pack id equals its key in the registry', () => {
  // The companion's tool cache is keyed by `pack.id`.
  for (const [key, pack] of Object.entries(conditions)) expect(pack.id).toBe(key);
});
test('the registry cannot change', () => {
  expect(Object.isFrozen(conditions)).toBe(true);
});
test('following one condition is that condition’s own pack, whatever else the list holds', () => {
  expect(followedPack(['migraine'])).toBe(packFor('migraine'));
  expect(followedPack(['migraine', 'migraine'])).toBe(packFor('migraine'));
  expect(followedPack(['a_newer_condition', 'migraine'])).toBe(packFor('migraine'));
  expect(followedPack(FOLLOWED_BEFORE_CHOICE)).toBe(packFor('migraine'));
});
test('following nothing known is null, never migraine', () => {
  for (const following of [[], ['alzheimer'], ['toString'], ['']]) expect(followedPack(following)).toBeNull();
});
test('a composed pack has every module of each', () => {
  const both = composePacks([checkinOnly, episodesAndCabinet]);
  expect(both.modules).toEqual({ ...checkinOnly.modules, ...episodesAndCabinet.modules });
  expect(Object.keys(both.modules).sort()).toEqual(['cabinet', 'checkin', 'episodes']);
});
test('a composed pack has every red flag of each', () => {
  const migraine = packFor('migraine');
  const other: ConditionPack = { ...checkinOnly, id: 'other', modules: {} };
  const both = composePacks([migraine, other]);
  expect(both.id).toBe('migraine+other');
  expect(both.redFlags).toEqual([...migraine.redFlags, ...other.redFlags]);
  expect(matchRedFlagsAnyLocale('my grip gave out', migraine)).toEqual([]);
  expect(matchRedFlagsAnyLocale('my grip gave out', both)).toEqual(['weakness']);
  expect(Object.isFrozen(both) && Object.isFrozen(both.modules) && Object.isFrozen(both.redFlags)).toBe(true);
  expect(composePacks([migraine])).toBe(migraine);
});
test('composing nothing leaves the shell: no module, no red flag', () => {
  expect(composePacks([])).toBe(NOTHING_FOLLOWED);
  expect(NOTHING_FOLLOWED.modules).toEqual({});
  expect(NOTHING_FOLLOWED.redFlags).toEqual([]);
  expect(Object.keys(conditions)).not.toContain(NOTHING_FOLLOWED.id);
});
test('composing the registered packs loses nothing: they share no module or red-flag key, and agree on what is kept from the first', () => {
  const packs = Object.values(conditions);
  // The trigger of the NOTE in `composePacks`: a pack that needs another value gives it a home per module first.
  for (const pack of packs) expect({ dayStartHour: pack.dayStartHour, push: pack.push }).toEqual({ dayStartHour: packs[0]?.dayStartHour, push: packs[0]?.push });
  const modules = packs.flatMap((pack) => Object.keys(pack.modules));
  const flags = packs.flatMap((pack) => pack.redFlags.map((flag) => flag.key));
  expect(new Set(modules).size).toBe(modules.length);
  expect(new Set(flags).size).toBe(flags.length);
});
test('every registered pack has a red flag and its module dependencies', () => {
  for (const pack of Object.values(conditions)) {
    expect(pack.redFlags.length).toBeGreaterThan(0);
    expect(missingDependencies(pack)).toEqual([]);
  }
});
test('a pack that breaks a dependency is reported', () => {
  const migraine = requireModules(packFor('migraine'), 'overuse');
  const broken = { ...checkinOnly, modules: { overuse: migraine.modules.overuse } };
  expect(missingDependencies(broken)).toEqual(['overuse needs cabinet']);
});
test('hasModules narrows and packsWith filters', () => {
  expect(hasModules(packFor('migraine'), 'signals', 'episodes')).toBe(true);
  expect(hasModules(checkinOnly, 'checkin')).toBe(true);
  expect(hasModules(checkinOnly, 'episodes')).toBe(false);
  expect(packsWith('signals').map((pack) => pack.id)).toEqual(['migraine']);
  expect(MODULE_NEEDS.companion).toHaveLength(6);
});
test('hasModules with a row of MODULE_NEEDS narrows to that module and its needs, no more', () => {
  // No return type on purpose: the type under test is the one `hasModules` narrows to.
  const narrow = (pack: ConditionPack) => (hasModules(pack, 'overuse', ...MODULE_NEEDS.overuse) ? pack : null);
  type Known = NonNullable<ReturnType<typeof narrow>>['modules'];
  // Settled by the compiler: a module the check covered is known, one it did not stays optional.
  const known: [undefined extends Known['cabinet'] ? 'optional' : 'known', undefined extends Known['signals'] ? 'optional' : 'known'] = ['known', 'optional'];
  expect(known).toEqual(['known', 'optional']);
  expect(narrow(packFor('migraine'))).toBe(packFor('migraine'));
  expect(narrow(checkinOnly)).toBeNull();
});
test('requireModules returns the pack it narrows, and names only the modules it lacks', () => {
  expect(requireModules(checkinOnly, 'checkin')).toBe(checkinOnly);
  expect(() => requireModules(checkinOnly, 'checkin', 'episodes', 'cabinet')).toThrow(new Error('fixture_checkin_only does not declare episodes, cabinet'));
});
test('the fixtures are not registered, and each is a pack the registry would accept', () => {
  expect(Object.keys(conditions)).toEqual(['migraine']);
  for (const pack of [checkinOnly, episodesAndCabinet]) {
    expect(pack.redFlags.length).toBeGreaterThan(0);
    expect(missingDependencies(pack)).toEqual([]);
  }
});
test("the fixtures' red flag is one no migraine phrase raises", () => {
  expect(matchRedFlagsAnyLocale('my grip gave out', checkinOnly)).toEqual(['weakness']);
  expect(matchRedFlagsAnyLocale('my grip gave out', packFor('migraine'))).toEqual([]);
  expect(matchRedFlagsAnyLocale('since lunch my left arm is numb', checkinOnly)).toEqual([]);
});
