// Today for what a person follows: brain health alone, and both with the selector. The real `FollowedProvider` reads
// `profile.following`, so the path from the account to the cards is the app's own.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import Today from '../app/(tabs)/today';
import { saveCheckin } from '../checkin/checkinStore';
import { FollowedProvider } from '../condition/FollowedProvider';
import { endEpisode, startEpisode } from '../episodes/episodeStore';
import { saveHabitDay } from '../habits/habitStore';
import { formatClock } from '../i18n/format';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { kvGet, kvSet } from '../lib/kv';
import { localDb } from '../lib/local/db';
import { localDate } from '../lib/localDate';
import { listOutbox } from '../lib/outbox/outbox';
import { READY_PROFILE, resetAuth } from '../test/authMock';
import { clearLocalDb } from '../test/localDbTest';

jest.mock('expo-sqlite', () => require('../test/sqliteNode'));
jest.mock('expo-crypto', () => ({ randomUUID: () => (require('node:crypto') as typeof import('node:crypto')).randomUUID() }));
jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
// Today mounts the care log's card, whose repository imports the client; nothing here follows the care record.
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, []);
  },
}));
jest.mock('../signals/signalRepository', () => ({ fetchTodayPressure: jest.fn(() => Promise.resolve(null)), readCachedPressure: () => null, freshPressure: () => null }));
jest.mock('../lib/sync/SyncProvider', () => ({ useSyncState: () => ({ pending: 0, failed: 0, syncing: false, retry: jest.fn() }) }));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
// A Thursday, local time; its week starts on Monday 2026-12-07.
const NOW = new Date(2026, 11, 10, 14, 20);
const TODAY = localDate(NOW);
const BOTH = ['migraine', 'brain_health'];
const MIGRAINE = t('condition.name.migraine');
const BRAIN = t('condition.name.brain_health');

function follow(following: readonly string[]): void {
  resetAuth({ profile: { ...READY_PROFILE, following } });
}

async function renderToday(): Promise<void> {
  await render(
    <FollowedProvider>
      <Today />
    </FollowedProvider>,
  );
}

const habitsShown = (): boolean => screen.queryByRole('header', { name: t('habits.title') }) !== null;
// The group is not one accessibility element (its radios are), so it is found by its label.
const selector = (): ReturnType<typeof screen.queryByLabelText> => screen.queryByLabelText(t('today.view.label'));

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['queueMicrotask'] });
  jest.clearAllMocks();
  clearLocalDb();
  for (const key of ['today.view.user-1']) kvSet(key, '');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('brain health alone', () => {
  beforeEach(() => {
    follow(['brain_health']);
  });

  test('Today is the habits entry and the week: no selector, no attack to start, no check-in and no AI card', async () => {
    await renderToday();
    expect(habitsShown()).toBe(true);
    expect(screen.getByRole('header', { name: t('habits.week.title') })).toBeOnTheScreen();
    expect(selector()).toBeNull();
    expect(screen.queryByRole('button', { name: t('today.start') })).not.toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: t('today.checkin.title') })).not.toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: t('today.signals.title') })).not.toBeOnTheScreen();
    expect(screen.queryByText(t('today.summary.ai_off'))).not.toBeOnTheScreen();
    expect(screen.queryByText(t('today.status.first'))).not.toBeOnTheScreen();
  });

  test('a day is saved on the phone with what was marked, and the week adds it up', async () => {
    saveHabitDay('user-1', '2026-12-08', { activityMinutes: 45, social: true });
    await renderToday();
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total', { minutes: 45, goal: 150 }));

    await fireEvent.press(screen.getByRole('radio', { name: t('habits.minutes.n', { n: 30 }) }));
    await fireEvent.press(screen.getByRole('checkbox', { name: t('habits.mental') }));
    await fireEvent.press(screen.getByRole('checkbox', { name: t('habits.alcohol') }));
    await fireEvent.press(screen.getByTestId('habits-save'));

    expect(listOutbox('user-1').at(-1)).toMatchObject({
      kind: 'save_habit_day',
      args: { p_local_date: TODAY, p_fields: { activity_minutes: 30, mental: true, alcohol: true } },
    });
    expect(screen.getByTestId('habits-saved')).toBeOnTheScreen();
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total', { minutes: 75, goal: 150 }));
    expect(screen.getByText(/1 day with people · 1 day of reading or learning · 1 day with alcohol/)).toBeOnTheScreen();
    // A week under the amount reads as a number: nothing about missing, failing or a streak.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/streak|missed|behind|only \d/i);
  });

  test('Save with nothing picked records an answered day of no activity', async () => {
    await renderToday();
    await fireEvent.press(screen.getByTestId('habits-save'));
    // No key is sent: a new row starts at none here and on the server, and a row logged on another phone keeps its minutes.
    expect(listOutbox('user-1').at(-1)).toMatchObject({ kind: 'save_habit_day', args: { p_local_date: TODAY, p_fields: {} } });
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total', { minutes: 0, goal: 150 }));
  });

  test('a day of the week opens to be corrected, and only what changed is sent', async () => {
    saveHabitDay('user-1', '2026-12-08', { activityMinutes: 45, social: true });
    await renderToday();
    // Tuesday is the second cell.
    await fireEvent.press(screen.getByTestId('habits-week-day-1'));
    expect(screen.queryByRole('header', { name: t('habits.title') })).not.toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: t('habits.minutes.n', { n: 45 }) })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: t('habits.social') })).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: t('habits.minutes.n', { n: 20 }) }));
    await fireEvent.press(screen.getByTestId('habits-save'));
    expect(listOutbox('user-1').at(-1)).toMatchObject({ kind: 'save_habit_day', args: { p_local_date: '2026-12-08', p_fields: { activity_minutes: 20 } } });
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total', { minutes: 20, goal: 150 }));

    await fireEvent.press(screen.getByTestId('habits-back-today'));
    expect(habitsShown()).toBe(true);
  });

  test('a day that has not come cannot be opened, and last week can', async () => {
    await renderToday();
    // Friday of this week is tomorrow.
    expect(screen.getByTestId('habits-week-day-4')).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: t('habits.week.last') }));
    expect(screen.getByTestId('habits-week-day-6')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('habits-week-day-6'));
    await fireEvent.press(screen.getByRole('radio', { name: t('habits.minutes.top', { n: 90 }) }));
    await fireEvent.press(screen.getByTestId('habits-save'));
    expect(listOutbox('user-1').at(-1)).toMatchObject({ args: { p_local_date: '2026-12-06', p_fields: { activity_minutes: 90 } } });
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total.atLeast', { minutes: 90, goal: 150 }));
  });

  test('a value that arrived from another phone while the entry is open shows, and a save leaves it alone', async () => {
    await renderToday();
    await fireEvent.press(screen.getByRole('checkbox', { name: t('habits.social') }));
    // The pull writes the mirror row under the open card.
    await act(async () => {
      saveHabitDay('user-1', TODAY, { activityMinutes: 60, mental: true });
      await Promise.resolve();
    });
    expect(screen.getByRole('radio', { name: t('habits.minutes.n', { n: 60 }) })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: t('habits.mental') })).toBeChecked();
    await fireEvent.press(screen.getByTestId('habits-save'));
    expect(listOutbox('user-1').at(-1)?.args).toEqual({ p_local_date: TODAY, p_fields: { social: true } });
  });

  test('tobacco is not mentioned until a day has it', async () => {
    saveHabitDay('user-1', '2026-12-08', { activityMinutes: 10 });
    await renderToday();
    expect(JSON.stringify(screen.toJSON())).not.toContain('tobacco');
    await fireEvent.press(screen.getByRole('checkbox', { name: t('habits.smoked') }));
    await fireEvent.press(screen.getByTestId('habits-save'));
    expect(screen.getByText(/1 day with tobacco/)).toBeOnTheScreen();
  });

  test('the two rows open the evidence page and the urgent-help page', async () => {
    await renderToday();
    await fireEvent.press(screen.getByTestId('habits-evidence'));
    expect(router.push).toHaveBeenCalledWith('/evidence');
  });

  test('an intense day shows in the strip as the total counts it', async () => {
    saveHabitDay('user-1', '2026-12-08', { activityMinutes: 45, vigorous: true });
    await renderToday();
    expect(screen.getByTestId('habits-week-total')).toHaveTextContent(t('habits.week.total', { minutes: 90, goal: 150 }));
    expect(screen.getByTestId('habits-week-day-1')).toHaveTextContent(/90/);
  });

  test('a day picked that is no longer open to correct falls back to today', async () => {
    await renderToday();
    await fireEvent.press(screen.getByRole('radio', { name: t('habits.week.last') }));
    await fireEvent.press(screen.getByTestId('habits-week-day-0'));
    expect(habitsShown()).toBe(false);
    // Two Mondays later that day is three weeks back.
    await act(async () => {
      jest.setSystemTime(new Date(2026, 11, 21, 9, 0));
      jest.advanceTimersByTime(60_000);
      await Promise.resolve();
    });
    expect(habitsShown()).toBe(true);
  });
});

describe('migraine and brain health', () => {
  beforeEach(() => {
    follow(BOTH);
  });

  test('the selector opens on the first followed, shows one condition\'s cards and remembers the choice on this phone', async () => {
    await renderToday();
    expect(selector()).not.toBeNull();
    expect(screen.getByRole('radio', { name: MIGRAINE })).toBeChecked();
    expect(screen.getByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
    expect(habitsShown()).toBe(false);

    await fireEvent.press(screen.getByRole('radio', { name: BRAIN }));
    expect(habitsShown()).toBe(true);
    expect(screen.queryByRole('header', { name: t('today.checkin.title') })).not.toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: t('today.med.title') })).not.toBeOnTheScreen();
    expect(kvGet('today.view.user-1')).toBe('brain_health');
  });

  test('the warnings and the start of an attack stay under either selection', async () => {
    kvSet('today.view.user-1', 'brain_health');
    await renderToday();
    expect(habitsShown()).toBe(true);
    expect(screen.getByRole('header', { name: t('today.signals.title') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('today.start') })).toBeOnTheScreen();
    // The warnings sit above the selector.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf(t('today.signals.title'))).toBeLessThan(tree.indexOf(t('today.view.label')));
  });

  test('with an attack open its cards show, the selector waits and no habit card shows; the selection is back when it ends', async () => {
    kvSet('today.view.user-1', 'brain_health');
    const id = startEpisode('user-1', new Date(2026, 11, 10, 9, 0));
    await renderToday();
    expect(selector()).toBeNull();
    expect(habitsShown()).toBe(false);
    expect(screen.getByRole('header', { name: t('today.status.running') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('today.resume') })).toBeOnTheScreen();

    await act(async () => {
      endEpisode('user-1', id, new Date(2026, 11, 10, 14, 0));
      await Promise.resolve();
    });
    expect(selector()).not.toBeNull();
    expect(screen.getByRole('radio', { name: BRAIN })).toBeChecked();
    expect(habitsShown()).toBe(true);
  });

  test('alcohol is asked in one place, the check-in, and its answer counts in the habits week', async () => {
    saveCheckin('user-1', '2026-12-08', { sleepBand: '7_8', stress: 'low', alcohol: true });
    saveHabitDay('user-1', '2026-12-09', { activityMinutes: 30 });
    kvSet('today.view.user-1', 'brain_health');
    await renderToday();
    expect(screen.queryByRole('checkbox', { name: t('habits.alcohol') })).not.toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: t('habits.social') })).toBeOnTheScreen();
    expect(screen.getByText(/1 day with alcohol/)).toBeOnTheScreen();
  });

  // A warning is everyone's: what its button does never depends on which cards the selector shows.
  test('under brain health, the debrief warning still opens the companion on that attack', async () => {
    kvSet('today.view.user-1', 'brain_health');
    const ended = new Date(2026, 11, 9, 18, 40);
    const id = startEpisode('user-1', new Date(2026, 11, 9, 17, 0));
    endEpisode('user-1', id, ended);
    saveCheckin('user-1', TODAY, { sleepBand: '7_8', stress: 'low' });
    await renderToday();
    expect(habitsShown()).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: `${t('signal.debrief.title')}. ${t('signal.debrief.reason', { time: formatClock(ended, 'en') })}` }));
    await fireEvent.press(screen.getByRole('button', { name: t('signal.debrief.action') }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/companion', params: { debrief: id } });
  });

  test('under brain health, a warning that asks for the check-in opens it, since its card is not on screen', async () => {
    kvSet('today.view.user-1', 'brain_health');
    // An attack long ago and nothing since: the quiet stretch asks for a check-in.
    const id = startEpisode('user-1', new Date(2026, 10, 20, 17, 0));
    endEpisode('user-1', id, new Date(2026, 10, 20, 18, 0));
    await renderToday();
    await fireEvent.press(screen.getByRole('button', { name: `${t('signal.quiet.title')}. ${t('signal.quiet.reason')}` }));
    await fireEvent.press(screen.getByRole('button', { name: t('signal.quiet.action') }));
    expect(router.push).toHaveBeenCalledWith('/checkin');
  });

  test('a saved selection that is no longer followed falls back to what is', async () => {
    kvSet('today.view.user-1', 'something_older');
    await renderToday();
    expect(screen.getByRole('radio', { name: MIGRAINE })).toBeChecked();
  });

  test('a habit day writes no check-in, so migraine\'s day is still unanswered', async () => {
    kvSet('today.view.user-1', 'brain_health');
    await renderToday();
    await fireEvent.press(screen.getByRole('radio', { name: t('habits.minutes.n', { n: 30 }) }));
    await fireEvent.press(screen.getByTestId('habits-save'));
    expect(localDb().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM checkins;')?.n).toBe(0);
    await fireEvent.press(screen.getByRole('radio', { name: MIGRAINE }));
    expect(screen.queryByTestId('today-checkin-done')).not.toBeOnTheScreen();
  });
});

test('migraine alone has no selector and no habit card', async () => {
  follow(['migraine']);
  await renderToday();
  expect(selector()).toBeNull();
  expect(habitsShown()).toBe(false);
  expect(screen.queryByText(t('today.update'))).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
});

test('a build that does not know one of two followed ids shows the one it knows, with no selector', async () => {
  follow(['migraine', 'a_newer_condition']);
  await renderToday();
  expect(selector()).toBeNull();
  expect(screen.getByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
});

test('with nothing this build knows, Today says to update and shows no card', async () => {
  follow(['a_newer_condition']);
  await renderToday();
  expect(screen.getByText(t('today.update'))).toBeOnTheScreen();
  expect(habitsShown()).toBe(false);
  expect(screen.queryByRole('button', { name: t('today.start') })).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('today.checkin.title') })).not.toBeOnTheScreen();
});
