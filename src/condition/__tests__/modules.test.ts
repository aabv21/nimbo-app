import { checkinOnly, episodesAndCabinet } from '../../test/conditionFixture';
import { MODULE_NEEDS, packFor } from '../index';
import { MANIFEST, routeAllowed, sectionsFor, SETUP_ORDER, setupSteps, tabsFor } from '../modules';

const migraine = packFor('migraine');

test('migraine keeps every tab, route and section', () => {
  expect(tabsFor(migraine, ['today', 'companion', 'history', 'profile'])).toEqual(['today', 'companion', 'history', 'profile']);
  for (const segment of ['crisis', 'episode', 'cabinet', 'checkin', 'urgent-care', 'memory']) expect(routeAllowed(migraine, segment)).toBe(true);
  expect(sectionsFor(migraine, ['signals', 'medication', 'checkin'])).toEqual(['signals', 'medication', 'checkin']);
});

test('a condition with only the check-in loses the rest', () => {
  expect(tabsFor(checkinOnly, ['today', 'companion', 'history', 'profile'])).toEqual(['today', 'profile']);
  expect(routeAllowed(checkinOnly, 'crisis')).toBe(false);
  expect(routeAllowed(checkinOnly, 'episode')).toBe(false);
  expect(routeAllowed(checkinOnly, 'cabinet')).toBe(false);
  expect(routeAllowed(checkinOnly, 'checkin')).toBe(true);
  expect(routeAllowed(checkinOnly, 'memory')).toBe(false);
  expect(sectionsFor(checkinOnly, ['signals', 'medication', 'checkin'])).toEqual(['checkin']);
});

test('the safety path and the shell are never gated', () => {
  const shell = ['urgent-care', 'index', '(auth)', 'welcome', '(tabs)', 'export', 'delete-account', 'ai-consent'];
  for (const segment of [...shell, undefined]) expect(routeAllowed(checkinOnly, segment)).toBe(true);
  // No module owns urgent care, a root group, the data rights (the export, the deletion) or the AI consent screen, so no
  // condition can switch them off, whatever it declares.
  const owned = Object.values(MANIFEST).flatMap((entry) => entry.routes);
  for (const segment of shell) expect(owned).not.toContain(segment);
});

// An entry point with two owners would be switched off by either one, so each has at most one.
test('every manifest entry names a real module and no tab, route, section or setup step twice', () => {
  expect(Object.keys(MANIFEST).sort()).toEqual(Object.keys(MODULE_NEEDS).sort());
  const entries = Object.values(MANIFEST);
  for (const part of ['tabs', 'routes', 'todaySections', 'setup'] as const) {
    const all = entries.flatMap((entry) => entry[part]);
    expect(new Set(all).size).toBe(all.length);
  }
});

test('the setup steps are those of the modules the pack declares, in the order they are asked', () => {
  // A step no module owns would be asked of everyone.
  expect(Object.values(MANIFEST).flatMap((entry) => entry.setup).sort()).toEqual([...SETUP_ORDER].sort());
  expect(setupSteps(migraine)).toEqual(['triggers', 'priority', 'medications', 'notifications', 'location']);
  expect(setupSteps(episodesAndCabinet)).toEqual(['triggers', 'priority', 'medications']);
  expect(setupSteps(checkinOnly)).toEqual([]);
});
