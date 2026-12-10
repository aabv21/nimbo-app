import { CONDITION_IN_VIEW, MODULE_NEEDS, UnknownConditionError, conditions, hasModules, missingDependencies, packFor, packsWith } from '../index.ts';
import { checkinOnly } from './fixtureCondition.ts';

test('packFor returns the registered pack', () => {
  expect(packFor('migraine').id).toBe('migraine');
  expect(CONDITION_IN_VIEW).toBe('migraine');
});
test('an unknown id throws and never becomes migraine', () => {
  expect(() => packFor('alzheimer')).toThrow(UnknownConditionError);
  expect(() => packFor('')).toThrow(UnknownConditionError);
  expect(() => packFor('toString')).toThrow(UnknownConditionError);
});
test('every registered pack has a red flag and its module dependencies', () => {
  for (const pack of Object.values(conditions)) {
    expect(pack.redFlags.length).toBeGreaterThan(0);
    expect(missingDependencies(pack)).toEqual([]);
  }
});
test('a pack that breaks a dependency is reported', () => {
  const migraine = packFor('migraine');
  if (!hasModules(migraine, 'overuse')) throw new Error('migraine declares overuse');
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
test('the fixture is not registered', () => {
  expect(Object.keys(conditions)).toEqual(['migraine']);
});
