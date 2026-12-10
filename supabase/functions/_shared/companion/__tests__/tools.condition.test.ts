/** @jest-environment node */
// The tool list per condition: built once for each condition id, and never another condition's catalogs.
import { MODULE_NEEDS, packFor, requireModules } from '../../condition/index.ts';
import { companionTools } from '../tools.ts';

const migraine = requireModules(packFor('migraine'), ...MODULE_NEEDS.companion, 'companion');

test('the tool list is built once per condition id', () => {
  expect(companionTools(migraine)).toBe(companionTools(migraine));
});

test("another condition never receives migraine's tools", () => {
  const other = { ...migraine, id: 'other', modules: { ...migraine.modules, episodes: { ...migraine.modules.episodes, triggers: [{ key: 'only_one', labelKey: 'x' }] } } };
  expect(companionTools(other)).not.toBe(companionTools(migraine));
  expect(JSON.stringify(companionTools(other))).toContain('only_one');
  expect(JSON.stringify(companionTools(migraine))).not.toContain('only_one');
});
