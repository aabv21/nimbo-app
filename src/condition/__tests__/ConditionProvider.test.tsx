import { renderHook } from '@testing-library/react-native';

import { checkinOnly } from '../../test/conditionFixture';
import { ConditionProvider, useCondition, useModule } from '../ConditionProvider';

function useProbe(): { id: string; episodes: unknown; checkin: unknown; companion: unknown } {
  return { id: useCondition().id, episodes: useModule('episodes'), checkin: useModule('checkin'), companion: useModule('companion') };
}

test('without a pack prop the condition in view is migraine', async () => {
  const { result } = await renderHook(useProbe, { wrapper: ({ children }) => <ConditionProvider>{children}</ConditionProvider> });
  expect(result.current.id).toBe('migraine');
  expect(result.current.episodes).not.toBeNull();
});

test('a pack prop puts that condition in view', async () => {
  const { result } = await renderHook(useProbe, {
    wrapper: ({ children }) => <ConditionProvider pack={checkinOnly}>{children}</ConditionProvider>,
  });
  expect(result.current.id).toBe('fixture_checkin_only');
  expect(result.current.checkin).not.toBeNull();
  expect(result.current.episodes).toBeNull();
  expect(result.current.companion).toBeNull();
});
