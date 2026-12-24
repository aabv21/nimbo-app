// The choice screen: what to follow, asked once after the terms.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Follow from '../app/welcome/follow';
import { translate } from '../i18n';
import type { MessageKey } from '../i18n';
import { updateProfile } from '../profile/profileRepository';
import { READY_PROFILE, currentAuth, resetAuth } from '../test/authMock';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../profile/profileRepository', () => ({ updateProfile: jest.fn() }));

const t = (key: MessageKey): string => translate('en', key);
const mockedUpdate = jest.mocked(updateProfile);
const MIGRAINE = `${t('condition.name.migraine')}. ${t('condition.about.migraine')}`;
const BRAIN = `${t('condition.name.brain_health')}. ${t('condition.about.brain_health')}`;
const NEW = { ...READY_PROFILE, onboardingCompletedAt: null, aiConsentAnsweredAt: null, aiEnabled: false, followingChosenAt: null };

beforeEach(() => {
  jest.clearAllMocks();
  resetAuth({ profile: NEW });
  mockedUpdate.mockImplementation((changes) =>
    Promise.resolve({ ok: true, value: { ...NEW, following: changes.following ?? [], followingChosenAt: '2026-12-10T10:00:00Z' } }),
  );
});

test('it opens with what the account follows, and Continue records that choice with the server\'s stamp', async () => {
  await render(<Follow />);
  expect(screen.getByRole('header', { name: t('follow.title') })).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: MIGRAINE })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: BRAIN })).not.toBeChecked();

  await fireEvent.press(screen.getByTestId('follow-continue'));
  await waitFor(() => {
    expect(currentAuth().profile?.followingChosenAt).toBe('2026-12-10T10:00:00Z');
  });
  expect(mockedUpdate).toHaveBeenCalledWith({ following: ['migraine'] });
  expect(currentAuth().profile?.following).toEqual(['migraine']);
});

test('brain health alone, or both, in the registry\'s order whatever was tapped first', async () => {
  await render(<Follow />);
  await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
  await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
  await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
  await fireEvent.press(screen.getByTestId('follow-continue'));
  await waitFor(() => {
    expect(mockedUpdate).toHaveBeenCalledWith({ following: ['migraine', 'brain_health'] });
  });
});

test('with nothing chosen there is no way on', async () => {
  await render(<Follow />);
  await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
  expect(screen.getByTestId('follow-continue')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('follow-continue'));
  expect(mockedUpdate).not.toHaveBeenCalled();
});

test('a failed save says so and leaves the choice unmade, so the gate asks again', async () => {
  mockedUpdate.mockResolvedValue({ ok: false, kind: 'network' });
  await render(<Follow />);
  await fireEvent.press(screen.getByTestId('follow-continue'));
  expect(await screen.findByText(t('error.generic'))).toBeOnTheScreen();
  expect(currentAuth().profile?.followingChosenAt).toBeNull();
});
