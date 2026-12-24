// Profile for what a person follows: changing it, turning off a condition that brings reminders, warnings and the AI,
// the family question, and the rows that follow a module.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Profile from '../app/(tabs)/profile';
import { FollowedProvider } from '../condition/FollowedProvider';
import { startEpisode } from '../episodes/episodeStore';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { fetchAgentNotes } from '../memory/agentNotesRepository';
import { FollowSetting } from '../profile/FollowSetting';
import { setAiConsent, updateProfile } from '../profile/profileRepository';
import type { Profile as ProfileRow } from '../profile/profileRepository';
import { READY_PROFILE, currentAuth, resetAuth } from '../test/authMock';
import { clearLocalDb } from '../test/localDbTest';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('expo-sqlite', () => require('../test/sqliteNode'));
jest.mock('expo-crypto', () => ({ randomUUID: () => (require('node:crypto') as typeof import('node:crypto')).randomUUID() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, []);
  },
}));
jest.mock('../memory/agentNotesRepository', () => ({
  ...jest.requireActual<typeof import('../memory/agentNotesRepository')>('../memory/agentNotesRepository'),
  fetchAgentNotes: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../profile/profileRepository', () => ({ updateProfile: jest.fn(), setAiConsent: jest.fn() }));
jest.mock('../lib/sync/SyncProvider', () => ({ useSyncState: () => ({ pending: 0, failed: 0, syncing: false, retry: jest.fn() }) }));
jest.mock('../auth/useSignOut', () => ({ useSignOut: () => ({ signOut: jest.fn(), signingOut: false, error: undefined }) }));
// The notification settings read the system permission; their own suite covers them.
jest.mock('../profile/NotificationSettings', () => ({
  NotificationSettings: () => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return <Text>notification-settings</Text>;
  },
}));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
const mockedUpdate = jest.mocked(updateProfile);
const mockedConsent = jest.mocked(setAiConsent);
const MIGRAINE = `${t('condition.name.migraine')}. ${t('condition.about.migraine')}`;
const BRAIN = `${t('condition.name.brain_health')}. ${t('condition.about.brain_health')}`;

const aiSwitch = (): ReturnType<typeof screen.queryByRole> => screen.queryByRole('switch', { name: t('profile.companion.switch') });

function follow(profile: Partial<ProfileRow>): void {
  resetAuth({ profile: { ...READY_PROFILE, ...profile } });
}

/** The server's answer to a profile write: the row as the phone holds it, with the write applied. */
function serverApplies(): void {
  mockedUpdate.mockImplementation((changes) => {
    const current = currentAuth().profile ?? READY_PROFILE;
    return Promise.resolve({ ok: true, value: { ...current, following: changes.following ?? current.following, familyHistory: changes.familyHistory ?? current.familyHistory } });
  });
}

async function renderProfile(): Promise<void> {
  await render(
    <FollowedProvider>
      <Profile />
    </FollowedProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  clearLocalDb();
  jest.mocked(fetchAgentNotes).mockResolvedValue({ ok: true, value: [] });
  serverApplies();
  mockedConsent.mockResolvedValue({ ok: true, value: { ...READY_PROFILE, aiEnabled: false, aiConsentAnsweredAt: '2026-12-10T10:00:00Z' } });
});

describe('what I follow', () => {
  test('adding brain health saves at once, with nothing to confirm', async () => {
    follow({ following: ['migraine'] });
    await renderProfile();
    expect(screen.getByRole('checkbox', { name: MIGRAINE })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: BRAIN })).not.toBeChecked();

    await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
    await waitFor(() => {
      expect(currentAuth().profile?.following).toEqual(['migraine', 'brain_health']);
    });
    expect(mockedUpdate).toHaveBeenCalledWith({ following: ['migraine', 'brain_health'] });
    expect(mockedConsent).not.toHaveBeenCalled();
  });

  test('turning brain health off only stops showing it: no question, the AI and the area untouched', async () => {
    follow({ following: ['migraine', 'brain_health'] });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
    await waitFor(() => {
      expect(currentAuth().profile?.following).toEqual(['migraine']);
    });
    expect(mockedUpdate).toHaveBeenCalledWith({ following: ['migraine'] });
    expect(mockedConsent).not.toHaveBeenCalled();
    expect(screen.queryByText(t('profile.follow.off.body'))).not.toBeOnTheScreen();
  });

  test('the last one stays on', async () => {
    follow({ following: ['brain_health'] });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
    expect(screen.getByText(t('profile.follow.one'))).toBeOnTheScreen();
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  test('turning migraine off says what stops, then withdraws the AI before one write removes it and erases the area', async () => {
    follow({ following: ['migraine', 'brain_health'], aiEnabled: true });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    expect(screen.getByText(t('profile.follow.off.body'))).toBeOnTheScreen();
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(mockedConsent).not.toHaveBeenCalled();

    const order: string[] = [];
    mockedConsent.mockImplementation(() => {
      order.push('ai');
      return Promise.resolve({ ok: true, value: { ...READY_PROFILE, aiEnabled: false, aiConsentAnsweredAt: '2026-12-10T10:00:00Z' } });
    });
    mockedUpdate.mockImplementation((changes) => {
      order.push('profile');
      return Promise.resolve({ ok: true, value: { ...READY_PROFILE, aiEnabled: false, following: changes.following ?? [] } });
    });
    await fireEvent.press(screen.getByTestId('profile-follow-off-confirm'));
    await waitFor(() => {
      expect(currentAuth().profile?.following).toEqual(['brain_health']);
    });
    expect(order).toEqual(['ai', 'profile']);
    expect(mockedConsent).toHaveBeenCalledWith(false, 'en');
    expect(mockedUpdate).toHaveBeenCalledWith({ coarseLocation: null, following: ['brain_health'] });
    expect(currentAuth().profile?.aiEnabled).toBe(false);
    // What was migraine's is gone from Profile: the AI switch, the cabinet row and the notification settings.
    expect(aiSwitch()).toBeNull();
    expect(screen.queryByTestId('profile-cabinet')).not.toBeOnTheScreen();
    expect(screen.queryByText('notification-settings')).not.toBeOnTheScreen();
    expect(screen.queryByText(t('profile.follow.off.body'))).not.toBeOnTheScreen();
  });

  test('with the AI already off, turning migraine off records no new consent answer', async () => {
    follow({ following: ['migraine', 'brain_health'], aiEnabled: false });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByTestId('profile-follow-off-confirm'));
    await waitFor(() => {
      expect(currentAuth().profile?.following).toEqual(['brain_health']);
    });
    expect(mockedConsent).not.toHaveBeenCalled();
  });

  // The confirmation opens under the choices, where the tab bar can cover its button.
  test('the confirmation reports where it is, so the screen can bring it into view', async () => {
    follow({ following: ['migraine', 'brain_health'] });
    const shown = jest.fn();
    await render(
      <FollowedProvider>
        <FollowSetting userId="user-1" onConfirmShown={shown} />
      </FollowedProvider>,
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await fireEvent(screen.getByTestId('profile-follow-off'), 'layout', { nativeEvent: { layout: { x: 0, y: 240, width: 300, height: 200 } } });
    expect(shown).toHaveBeenCalledWith(240);
  });

  test('cancelling leaves everything as it was', async () => {
    follow({ following: ['migraine', 'brain_health'] });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByRole('button', { name: t('common.cancel') }));
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(mockedConsent).not.toHaveBeenCalled();
    expect(currentAuth().profile?.following).toEqual(['migraine', 'brain_health']);
  });

  test('an open attack blocks turning migraine off: it is ended first', async () => {
    follow({ following: ['migraine', 'brain_health'] });
    startEpisode('user-1', new Date(Date.now() - 60 * 60 * 1000));
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    expect(screen.getByText(t('profile.follow.blocked'))).toBeOnTheScreen();
    expect(screen.queryByTestId('profile-follow-off-confirm')).not.toBeOnTheScreen();
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(mockedConsent).not.toHaveBeenCalled();
  });

  test('the AI withdrawal failing changes nothing: migraine stays on and the screen says so', async () => {
    follow({ following: ['migraine', 'brain_health'], aiEnabled: true });
    mockedConsent.mockResolvedValue({ ok: false, kind: 'network' });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByTestId('profile-follow-off-confirm'));
    expect(await screen.findByText(t('profile.follow.off.failed', { name: t('condition.name.migraine') }))).toBeOnTheScreen();
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(currentAuth().profile).toMatchObject({ following: ['migraine', 'brain_health'], aiEnabled: true });
  });

  test('the profile write failing after the AI was withdrawn: migraine stays on, the screen says so, and the AI switch shows off', async () => {
    follow({ following: ['migraine', 'brain_health'], aiEnabled: true });
    mockedUpdate.mockResolvedValue({ ok: false, kind: 'network' });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByTestId('profile-follow-off-confirm'));
    // The AI did change, so the notice says that and not "nothing was turned off".
    expect(await screen.findByText(t('profile.follow.off.partial', { name: t('condition.name.migraine') }))).toBeOnTheScreen();
    expect(screen.queryByText(t('profile.follow.off.failed', { name: t('condition.name.migraine') }))).not.toBeOnTheScreen();
    expect(currentAuth().profile).toMatchObject({ following: ['migraine', 'brain_health'], aiEnabled: false });
    expect(screen.getByRole('switch', { name: t('profile.companion.switch') })).not.toBeChecked();
    // Still open, to try again.
    expect(screen.getByTestId('profile-follow-off-confirm')).toBeOnTheScreen();
  });

  test('a save keeps an id this build does not know', async () => {
    follow({ following: ['migraine', 'a_newer_condition'] });
    await renderProfile();
    await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
    await waitFor(() => {
      expect(mockedUpdate).toHaveBeenCalledWith({ following: ['migraine', 'brain_health', 'a_newer_condition'] });
    });
  });

  test('turning migraine back on brings its rows back, and asks nothing about the AI by itself', async () => {
    follow({ following: ['brain_health'], aiEnabled: false, aiConsentAnsweredAt: null });
    await renderProfile();
    expect(aiSwitch()).toBeNull();
    await fireEvent.press(screen.getByRole('checkbox', { name: MIGRAINE }));
    await waitFor(() => {
      expect(aiSwitch()).not.toBeNull();
    });
    expect(screen.getByTestId('profile-cabinet')).toBeOnTheScreen();
    expect(mockedConsent).not.toHaveBeenCalled();
    expect(currentAuth().profile?.aiEnabled).toBe(false);
  });
});

describe('the AI switch for someone who was never asked', () => {
  test('turning it on shows all the consent screen says, what is never sent included', async () => {
    follow({ following: ['migraine', 'brain_health'], aiEnabled: false, aiConsentAnsweredAt: null });
    await renderProfile();
    await fireEvent.press(screen.getByRole('switch', { name: t('profile.companion.switch') }));
    expect(screen.getByText(t('consent.sent.body'))).toBeOnTheScreen();
    expect(screen.getByText(t('consent.never.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('consent.never.body'))).toBeOnTheScreen();
    expect(screen.getByText(t('consent.sharing'))).toBeOnTheScreen();
    expect(screen.getByText(t('consent.transfer'))).toBeOnTheScreen();
  });

  test('someone who answered at setup sees the short text, as before', async () => {
    follow({ following: ['migraine'], aiEnabled: false });
    await renderProfile();
    await fireEvent.press(screen.getByRole('switch', { name: t('profile.companion.switch') }));
    expect(screen.getByText(t('consent.sent.body'))).toBeOnTheScreen();
    expect(screen.queryByText(t('consent.never.body'))).not.toBeOnTheScreen();
  });
});

describe('about me', () => {
  test('each followed condition brings its family question, optional and unanswered by default', async () => {
    follow({ following: ['brain_health'] });
    await renderProfile();
    expect(screen.getByRole('header', { name: t('profile.about.title') })).toBeOnTheScreen();
    expect(screen.getByLabelText(t('family.q.dementia'))).toBeOnTheScreen();
    expect(screen.queryByLabelText(t('family.q.migraine'))).not.toBeOnTheScreen();
    for (const answer of ['family.yes', 'family.no', 'family.unsure'] as const) expect(screen.getByRole('radio', { name: t(answer) })).not.toBeChecked();
    expect(screen.queryByTestId('family-clear-dementia')).not.toBeOnTheScreen();
  });

  test('an answer is saved beside the others, and clearing it removes only that one', async () => {
    follow({ following: ['migraine', 'brain_health'], familyHistory: { migraine: 'no' } });
    await renderProfile();
    expect(screen.getByLabelText(t('family.q.migraine'))).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('radio', { name: t('family.yes') })[1] as never);
    await waitFor(() => {
      expect(mockedUpdate).toHaveBeenCalledWith({ familyHistory: { migraine: 'no', dementia: 'yes' } });
    });
    expect(currentAuth().profile?.familyHistory).toEqual({ migraine: 'no', dementia: 'yes' });

    await fireEvent.press(screen.getByTestId('family-clear-migraine'));
    await waitFor(() => {
      expect(mockedUpdate).toHaveBeenLastCalledWith({ familyHistory: { dementia: 'yes' } });
    });
  });
});

test('with nothing this build knows followed, there is no bare "About me" title', async () => {
  follow({ following: ['a_newer_condition'] });
  await renderProfile();
  expect(screen.queryByRole('header', { name: t('profile.about.title') })).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: t('profile.follow.title') })).toBeOnTheScreen();
});

describe('rows that follow a module', () => {
  test('brain health alone: no period switch, no notification settings, no cabinet, no AI, no notes row', async () => {
    follow({ following: ['brain_health'] });
    await renderProfile();
    expect(screen.queryByRole('switch', { name: t('profile.period') })).not.toBeOnTheScreen();
    expect(screen.queryByText('notification-settings')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('profile-cabinet')).not.toBeOnTheScreen();
    expect(aiSwitch()).toBeNull();
    expect(screen.queryByRole('button', { name: t('profile.memory') })).not.toBeOnTheScreen();
    // The area is the pressure warning's: nothing asks for a location here.
    expect(screen.queryByTestId('profile-area-use')).not.toBeOnTheScreen();
    // The data rights and the account are everyone's.
    expect(screen.getByRole('button', { name: t('profile.export') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('profile.delete') })).toBeOnTheScreen();
  });

  test('migraine: all of them, as before', async () => {
    follow({ following: ['migraine'] });
    await renderProfile();
    expect(screen.getByRole('switch', { name: t('profile.period') })).toBeOnTheScreen();
    expect(screen.getByText('notification-settings')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-cabinet')).toBeOnTheScreen();
    expect(aiSwitch()).not.toBeNull();
    expect(screen.getByTestId('profile-area-use')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-area-erase')).toBeOnTheScreen();
  });
});
