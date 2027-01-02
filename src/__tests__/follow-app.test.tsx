// What a person follows through the real root layout and the real `FollowedProvider`: the first choice, the tabs, the
// routes, and what runs in the background (the reminders, the push token).
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { clearReminders, syncReminders } from '../cabinet/reminders';
import { translate } from '../i18n';
import type { MessageKey } from '../i18n';
import { listOutbox } from '../lib/outbox/outbox';
import { setAiConsent, updateProfile } from '../profile/profileRepository';
import type { Profile } from '../profile/profileRepository';
import { registerPush } from '../push/pushRegistration';
import { currentAuth, READY_PROFILE, resetAuth } from '../test/authMock';
import { clearLocalDb } from '../test/localDbTest';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('expo-sqlite', () => require('../test/sqliteNode'));
jest.mock('expo-crypto', () => ({ randomUUID: () => (require('node:crypto') as typeof import('node:crypto')).randomUUID() }));
jest.mock('../lib/sync/SyncProvider', () => require('../test/syncMock'));
jest.mock('../push/pushRegistration', () => require('../test/pushClientsMock'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('../auth/authService', () => ({ signOut: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../profile/profileRepository', () => ({
  ...jest.requireActual<typeof import('../profile/profileRepository')>('../profile/profileRepository'),
  acceptTerms: jest.fn(),
  setAiConsent: jest.fn(),
  updateProfile: jest.fn(),
}));
jest.mock('../memory/agentNotesRepository', () => ({
  ...jest.requireActual<typeof import('../memory/agentNotesRepository')>('../memory/agentNotesRepository'),
  fetchAgentNotes: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock('../signals/signalRepository', () => ({ fetchTodayPressure: jest.fn(() => Promise.resolve(null)), readCachedPressure: () => null, freshPressure: () => null }));
jest.mock('../cabinet/reminders', () => ({
  ...jest.requireActual<typeof import('../cabinet/reminders')>('../cabinet/reminders'),
  syncReminders: jest.fn(() => Promise.resolve()),
  clearReminders: jest.fn(() => Promise.resolve()),
}));

// Same Reanimated fill-in as the smoke suite: expo-router's test helpers replace the shared mock on import.
const reanimated = jest.requireMock<object>('react-native-reanimated');
Object.assign(reanimated, jest.requireActual<object>('../test/reanimatedMock'));
Object.defineProperty(reanimated, '__esModule', { value: true });

const t = (key: MessageKey): string => translate('en', key);
const tabNames = (): string[] => screen.getAllByRole('tab').map((tab) => String(tab.props.accessibilityLabel));
const mockedUpdate = jest.mocked(updateProfile);
const BRAIN = `${t('condition.name.brain_health')}. ${t('condition.about.brain_health')}`;
const MIGRAINE = `${t('condition.name.migraine')}. ${t('condition.about.migraine')}`;
const CARING = `${t('condition.name.caregiving')}. ${t('condition.about.caregiving')}`;
// Signed up and past the terms: the choice is next.
const ACCEPTED: Profile = { ...READY_PROFILE, aiConsentAnsweredAt: null, aiEnabled: false, aiConsentVersion: null, onboardingCompletedAt: null, followingChosenAt: null };

beforeEach(() => {
  jest.clearAllMocks();
  clearLocalDb();
  resetAuth();
  // The tab shell's time zone save never answers; a choice is answered as the server would.
  mockedUpdate.mockImplementation((changes) => {
    const current = currentAuth().profile;
    if (changes.following === undefined || current === null) return new Promise(() => undefined);
    return Promise.resolve({ ok: true, value: { ...current, following: changes.following, followingChosenAt: '2026-12-10T10:00:00Z' } });
  });
});

describe('the first choice', () => {
  test('after the terms the app asks what to follow, before the AI question', async () => {
    resetAuth({ profile: ACCEPTED });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('follow.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/welcome/follow');
    expect(setAiConsent).not.toHaveBeenCalled();
  });

  test('migraine kept: the AI question is next, as before the choice existed', async () => {
    resetAuth({ profile: ACCEPTED });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByTestId('follow-continue'));
    await waitFor(() => {
      expect(app.getPathname()).toBe('/welcome/ai-consent');
    });
    expect(listOutbox('user-1')).toEqual([]);
  });

  test('brain health alone: no AI question and no setup step, so Today opens and onboarding ends', async () => {
    resetAuth({ profile: ACCEPTED });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByRole('checkbox', { name: BRAIN }));
    await fireEvent.press(screen.getByTestId('follow-continue'));
    expect(await screen.findByRole('header', { name: t('habits.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/today');
    expect(mockedUpdate).toHaveBeenCalledWith({ following: ['brain_health'] });
    expect(listOutbox('user-1').map((op) => op.kind)).toEqual(['complete_onboarding']);
    expect(currentAuth().profile?.onboardingCompletedAt).not.toBeNull();
    // Never asked, never on.
    expect(setAiConsent).not.toHaveBeenCalled();
    expect(currentAuth().profile).toMatchObject({ aiEnabled: false, aiConsentAnsweredAt: null });
  });

  // Someone who only accompanies another person: one choice, no AI question, no setup step.
  test('caring for someone alone: no AI question and no setup step, so Today opens with its three cards', async () => {
    resetAuth({ profile: ACCEPTED });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('checkbox', { name: MIGRAINE }));
    await fireEvent.press(screen.getByRole('checkbox', { name: CARING }));
    await fireEvent.press(screen.getByTestId('follow-continue'));
    expect(await screen.findByRole('header', { name: t('today.strain.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/today');
    expect(mockedUpdate).toHaveBeenCalledWith({ following: ['caregiving'] });
    expect(listOutbox('user-1').map((op) => op.kind)).toEqual(['complete_onboarding']);
    expect(setAiConsent).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: t('today.accompany.title') })).toBeOnTheScreen();
    expect(screen.getByTestId('today-support')).toBeOnTheScreen();
  });

  test('a deep link cannot skip the choice', async () => {
    resetAuth({ profile: ACCEPTED });
    const app = await renderRouter('./src/app', { initialUrl: '/today' });
    expect(await screen.findByRole('header', { name: t('follow.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/welcome/follow');
  });
});

describe('brain health alone', () => {
  beforeEach(() => {
    resetAuth({ profile: { ...READY_PROFILE, following: ['brain_health'], aiEnabled: false } });
  });

  test('two tabs, the habits on Today, and neither a push token nor a reminder schedule', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('habits.title') })).toBeOnTheScreen();
    expect(tabNames()).toEqual(['Today', 'Profile']);
    expect(registerPush).not.toHaveBeenCalled();
    expect(syncReminders).not.toHaveBeenCalled();
    // A schedule left by an earlier launch, when the cabinet was followed, is cancelled: its reminders name medications.
    expect(clearReminders).toHaveBeenCalled();
  });

  test('migraine\'s routes redirect to Today, and the evidence page and urgent help open', async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('habits.title') })).toBeOnTheScreen();
    for (const path of ['/cabinet', '/checkin', '/crisis?id=abc', '/episode/abc', '/memory', '/companion', '/history'] as const) {
      await act(() => {
        router.push(path);
      });
      expect({ path, at: app.getPathname() }).toEqual({ path, at: '/today' });
    }

    await fireEvent.press(screen.getByTestId('habits-evidence'));
    expect(await screen.findByRole('header', { name: t('evidence.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/evidence');
    await act(() => {
      router.back();
    });

    await fireEvent.press(await screen.findByTestId('habits-urgent'));
    expect(await screen.findByRole('header', { name: t('redflag.info.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('redflag.why.stroke'))).toBeOnTheScreen();
    expect(screen.getByTestId('urgent-care-call')).toBeOnTheScreen();
  });
});

describe('migraine and brain health', () => {
  beforeEach(() => {
    resetAuth({ profile: { ...READY_PROFILE, following: ['migraine', 'brain_health'] } });
  });

  test('the four tabs, migraine\'s background work, and the evidence page', async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
    expect(tabNames()).toEqual(['Today', 'Nimbo', 'History', 'Profile']);
    expect(syncReminders).toHaveBeenCalled();
    expect(clearReminders).not.toHaveBeenCalled();
    expect(registerPush).toHaveBeenCalled();
    await act(() => {
      router.push('/evidence');
    });
    expect(app.getPathname()).toBe('/evidence');
  });
});

describe('the care record alone', () => {
  beforeEach(() => {
    resetAuth({ profile: { ...READY_PROFILE, following: ['care_record'], aiEnabled: false } });
  });

  test('two tabs, the care log on Today, and neither a push token nor a reminder schedule', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('today.carelog.title') })).toBeOnTheScreen();
    expect(tabNames()).toEqual(['Today', 'Profile']);
    expect(screen.queryByTestId('today-start-attack')).not.toBeOnTheScreen();
    expect(registerPush).not.toHaveBeenCalled();
    expect(syncReminders).not.toHaveBeenCalled();
  });

  test("the other conditions' routes redirect to Today, and the care log opens from its card", async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('today.carelog.title') })).toBeOnTheScreen();
    for (const path of ['/cabinet', '/checkin', '/crisis?id=abc', '/episode/abc', '/memory', '/companion', '/history', '/evidence'] as const) {
      await act(() => {
        router.push(path);
      });
      expect({ path, at: app.getPathname() }).toEqual({ path, at: '/today' });
    }

    await fireEvent.press(screen.getByTestId('today-carelog'));
    expect(await screen.findByRole('header', { name: t('care.record.title') })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/care-log');
  });
});

describe('caring for someone alone', () => {
  beforeEach(() => {
    resetAuth({ profile: { ...READY_PROFILE, following: ['caregiving'], aiEnabled: false } });
  });

  test('two tabs, the three cards, and neither a push token nor a reminder schedule', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('today.strain.title') })).toBeOnTheScreen();
    expect(tabNames()).toEqual(['Today', 'Profile']);
    expect(screen.queryByTestId('today-start-attack')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('today-carelog')).not.toBeOnTheScreen();
    expect(registerPush).not.toHaveBeenCalled();
    expect(syncReminders).not.toHaveBeenCalled();
  });

  test("every other condition's route redirects to Today, and the check and the support page open", async () => {
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: t('today.strain.title') })).toBeOnTheScreen();
    for (const path of ['/cabinet', '/checkin', '/crisis?id=abc', '/episode/abc', '/memory', '/companion', '/history', '/evidence', '/care-log'] as const) {
      await act(() => {
        router.push(path);
      });
      expect({ path, at: app.getPathname() }).toEqual({ path, at: '/today' });
    }

    await fireEvent.press(screen.getByTestId('today-strain'));
    expect(await screen.findByText(t('strain.q.sleep'))).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/carer-check');
    await act(() => {
      router.back();
    });
    await fireEvent.press(await screen.findByTestId('today-support'));
    expect(await screen.findByText(t('support.intro'))).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/support');
  });

  // The safety path is theirs too: urgent help lists their own sign, with the call.
  test('"I need help now" on Today opens urgent help with the caregiver\'s own sign', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByTestId('today-help-now'));
    expect(await screen.findByRole('header', { name: t('redflag.info.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('redflag.why.carer_crisis'))).toBeOnTheScreen();
    expect(screen.getByTestId('urgent-care-call')).toBeOnTheScreen();
  });
});

// Today shows one followed thing's cards at a time: migraine selected, none of the caregiver's cards.
test('following migraine and caring for someone: the caregiver\'s cards show under their own selection only', async () => {
  resetAuth({ profile: { ...READY_PROFILE, following: ['migraine', 'caregiving'] } });
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(screen.queryByTestId('today-strain')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('today-view-caregiving'));
  expect(await screen.findByTestId('today-strain')).toBeOnTheScreen();
  expect(screen.getByTestId('today-support')).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('today.checkin.title') })).not.toBeOnTheScreen();
});

test('migraine alone has no care log: neither its card nor its page', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(screen.queryByTestId('today-carelog')).not.toBeOnTheScreen();
  await act(() => {
    router.push('/care-log');
  });
  expect(app.getPathname()).toBe('/today');
});

test('migraine alone cannot open the evidence page: it belongs to the habits', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  await act(() => {
    router.push('/evidence');
  });
  expect(app.getPathname()).toBe('/today');
});
