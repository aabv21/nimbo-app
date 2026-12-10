import { packFor } from '../../condition';
import { checkinOnly } from '../../test/conditionFixture';
import { visibleTabs } from '../tabs';

const migraine = packFor('migraine');

test('the companion tab exists only with the AI on', () => {
  expect(visibleTabs({ aiEnabled: true }, migraine)).toEqual(['today', 'companion', 'history', 'profile']);
  expect(visibleTabs({ aiEnabled: false }, migraine)).toEqual(['today', 'history', 'profile']);
});

test('a tab whose module the condition leaves out is gone, AI on or off', () => {
  expect(visibleTabs({ aiEnabled: true }, checkinOnly)).toEqual(['today', 'profile']);
  expect(visibleTabs({ aiEnabled: false }, checkinOnly)).toEqual(['today', 'profile']);
});
