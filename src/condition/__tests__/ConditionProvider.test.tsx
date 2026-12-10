import { act, renderHook } from '@testing-library/react-native';

import { packFor } from '..';
import { READY_PROFILE, resetAuth, setAuth } from '../../test/authMock';
import { checkinOnly } from '../../test/conditionFixture';
import { ConditionProvider, useCondition, useModule } from '../ConditionProvider';
import { FollowedProvider } from '../FollowedProvider';

jest.mock('../../auth/AuthProvider', () => jest.requireActual<object>('../../test/authMock'));

function useProbe(): { pack: unknown; id: string; episodes: unknown; checkin: unknown; companion: unknown } {
  return { pack: useCondition(), id: useCondition().id, episodes: useModule('episodes'), checkin: useModule('checkin'), companion: useModule('companion') };
}

beforeEach(() => {
  resetAuth();
});

test('someone who follows migraine gets the registered pack itself', async () => {
  const { result } = await renderHook(useProbe, { wrapper: FollowedProvider });
  expect(result.current.pack).toBe(packFor('migraine'));
});

test('an id this build does not know is left out beside one it does', async () => {
  setAuth({ profile: { ...READY_PROFILE, following: ['a_newer_condition', 'migraine'] } });
  const { result } = await renderHook(useProbe, { wrapper: FollowedProvider });
  expect(result.current.pack).toBe(packFor('migraine'));
});

test.each([
  ['nothing followed', { profile: { ...READY_PROFILE, following: [] } }],
  ['only ids this build does not know', { profile: { ...READY_PROFILE, following: ['a_newer_condition'] } }],
  ['signed out', { profile: null, userId: null, status: 'signedOut' as const }],
])('%s leaves the shell alone, never migraine', async (_name, auth) => {
  setAuth(auth);
  const { result } = await renderHook(useProbe, { wrapper: FollowedProvider });
  expect(result.current).toMatchObject({ id: 'nothing', episodes: null, checkin: null, companion: null });
});

test('a change of what is followed changes the pack in view', async () => {
  const { result } = await renderHook(useProbe, { wrapper: FollowedProvider });
  await act(() => {
    setAuth({ profile: { ...READY_PROFILE, following: [] } });
  });
  expect(result.current.id).toBe('nothing');
});

test('a pack prop puts that pack in view', async () => {
  const { result } = await renderHook(useProbe, { wrapper: ({ children }) => <ConditionProvider pack={checkinOnly}>{children}</ConditionProvider> });
  expect(result.current.id).toBe('fixture_checkin_only');
  expect(result.current.checkin).not.toBeNull();
  expect(result.current.episodes).toBeNull();
});

test('a screen outside the provider fails instead of showing a default condition', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await expect(renderHook(useProbe)).rejects.toThrow('useCondition needs a ConditionProvider above it');
  jest.restoreAllMocks();
});
