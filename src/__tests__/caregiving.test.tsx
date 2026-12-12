// Caring for someone: the caregiver's own weekly check (four questions, no score), the page of people who can help, and
// Today's three cards. The check is theirs alone; the records shared with them are read online and never stored.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import CarerCheckScreen from '../app/carer-check';
import Support from '../app/support';
import { ConditionProvider } from '../condition/ConditionProvider';
import { fetchSharedWithMe } from '../contacts/contactsRepository';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { pt } from '../i18n/pt';
import { kvKeys } from '../lib/kv';
import { localDb } from '../lib/local/db';
import { listOutbox } from '../lib/outbox/outbox';
import { showUrgentInfo } from '../redflags/urgentCare';
import { AccompanyCard } from '../strain/AccompanyCard';
import { CarerCheckCard } from '../strain/CarerCheckCard';
import { saveCarerCheck } from '../strain/carerCheckStore';
import { SupportCard } from '../strain/SupportCard';
import { resetAuth } from '../test/authMock';
import { caregiving } from '../test/conditionFixture';
import { clearLocalDb } from '../test/localDbTest';

let mockRegion: string | null = 'US';
jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('expo-sqlite', () => require('../test/sqliteNode'));
jest.mock('expo-crypto', () => ({ randomUUID: () => (require('node:crypto') as typeof import('node:crypto')).randomUUID() }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', regionCode: mockRegion }] }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../redflags/urgentCare', () => ({ showUrgentInfo: jest.fn(), showUrgentCare: jest.fn() }));
// The real store, wrapped so one test can make a save fail.
jest.mock('../strain/carerCheckStore', () => {
  const actual = jest.requireActual<typeof import('../strain/carerCheckStore')>('../strain/carerCheckStore');
  return { ...actual, saveCarerCheck: jest.fn(actual.saveCarerCheck) };
});
jest.mock('../contacts/contactsRepository', () => ({
  ...jest.requireActual<typeof import('../contacts/contactsRepository')>('../contacts/contactsRepository'),
  fetchSharedWithMe: jest.fn(),
}));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
const USER = 'user-1';
// 2026-12-10 is a Thursday; its week starts on Monday the 7th.
const TODAY = '2026-12-10';
const WEEK = '2026-12-07';
const followed = ({ children }: { children: React.ReactNode }): React.JSX.Element => <ConditionProvider pack={caregiving}>{children}</ConditionProvider>;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(`${TODAY}T15:00:00`), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  resetAuth();
  clearLocalDb();
  mockRegion = 'US';
  jest.mocked(fetchSharedWithMe).mockResolvedValue({ ok: true, value: [] });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the weekly check', () => {
  test('asks four questions about the caregiver, and saves when all four are answered', async () => {
    await render(<CarerCheckScreen />, { wrapper: followed });
    for (const question of ['sleep', 'own_time', 'overwhelmed', 'health'] as const) expect(screen.getByText(t(`strain.q.${question}`))).toBeOnTheScreen();
    const save = screen.getByTestId('strain-save');
    expect(save).toBeDisabled();
    await fireEvent.press(screen.getByTestId('strain-q-sleep-often'));
    await fireEvent.press(screen.getByTestId('strain-q-own_time-sometimes'));
    await fireEvent.press(screen.getByTestId('strain-q-overwhelmed-often'));
    expect(save).toBeDisabled();
    await fireEvent.press(screen.getByTestId('strain-q-health-no'));
    expect(save).toBeEnabled();

    await fireEvent.press(save);
    expect(await screen.findByTestId('strain-done')).toBeOnTheScreen();
    // This week's row, under its Monday, and one operation queued for it.
    expect(localDb().getAllSync('SELECT local_date, sleep, own_time, overwhelmed, health FROM carer_checks WHERE user_id = ?;', [USER])).toEqual([
      { local_date: WEEK, sleep: 2, own_time: 1, overwhelmed: 2, health: 0 },
    ]);
    expect(listOutbox(USER).map((op) => op.kind)).toEqual(['save_carer_check']);
  });

  test('after saving it says one plain line and leads to people; no number, score or band appears', async () => {
    saveCarerCheck(USER, { weekStart: WEEK, sleep: 2, ownTime: 2, overwhelmed: 2, health: 2 });
    await render(<CarerCheckScreen />, { wrapper: followed });
    await fireEvent.press(screen.getByTestId('strain-save'));
    expect(await screen.findByText(t('strain.done.body'))).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/\d\s*(\/|of|out of)\s*\d|score|%/i);
    await fireEvent.press(screen.getByRole('button', { name: t('support.title') }));
    expect(router.push).toHaveBeenCalledWith('/support');
    await fireEvent.press(screen.getByTestId('strain-help-now'));
    expect(showUrgentInfo).toHaveBeenCalled();
  });

  test("a week already answered opens with its answers, so changing one keeps the rest", async () => {
    saveCarerCheck(USER, { weekStart: WEEK, sleep: 2, ownTime: 1, overwhelmed: 0, health: 0 });
    await render(<CarerCheckScreen />, { wrapper: followed });
    expect(screen.getByTestId('strain-q-sleep-often')).toBeChecked();
    expect(screen.getByTestId('strain-q-own_time-sometimes')).toBeChecked();
    await fireEvent.press(screen.getByTestId('strain-q-sleep-no'));
    await fireEvent.press(screen.getByTestId('strain-save'));
    await screen.findByTestId('strain-done');
    expect(localDb().getAllSync('SELECT sleep, own_time FROM carer_checks WHERE user_id = ?;', [USER])).toEqual([{ sleep: 0, own_time: 1 }]);
  });

  test('a save the phone could not write says so in its own words, and stays on the questions', async () => {
    jest.mocked(saveCarerCheck).mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    await render(<CarerCheckScreen />, { wrapper: followed });
    for (const id of ['strain-q-sleep-no', 'strain-q-own_time-no', 'strain-q-overwhelmed-no', 'strain-q-health-no']) await fireEvent.press(screen.getByTestId(id));
    await fireEvent.press(screen.getByTestId('strain-save'));
    expect(await screen.findByText(t('strain.error'))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.error'))).not.toBeOnTheScreen();
    expect(screen.queryByTestId('strain-done')).not.toBeOnTheScreen();
    expect(screen.getByTestId('strain-save')).toBeOnTheScreen();
  });

  test('"I need help now" is on the questions too, before anything is answered', async () => {
    await render(<CarerCheckScreen />, { wrapper: followed });
    await fireEvent.press(screen.getByTestId('strain-help-now'));
    expect(showUrgentInfo).toHaveBeenCalled();
  });
});

describe('people who can help', () => {
  test('opens the international directory under its own name, and names no association', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<Support />, { wrapper: followed });
    expect(screen.getByText(t('support.source.directory'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('support-directory'));
    expect(open).toHaveBeenCalledWith('https://www.alzint.org/our-members/member-associations/');
    open.mockRestore();
  });

  test.each([
    ['US', '988'],
    ['BR', '188'],
    ['MX', '800 911 2000'],
  ])('in %s it offers the crisis line read on its own page', async (region, number) => {
    mockRegion = region;
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<Support />, { wrapper: followed });
    expect(screen.getByRole('button', { name: t('support.crisis.call', { number }) })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('support-crisis'));
    expect(open).toHaveBeenCalledWith(`tel:${number.replace(/\s/g, '')}`);
    open.mockRestore();
  });

  test('where no line was verified it offers none, and urgent help is still there', async () => {
    mockRegion = 'CO';
    await render(<Support />, { wrapper: followed });
    expect(screen.queryByTestId('support-crisis')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('strain-help-now'));
    expect(showUrgentInfo).toHaveBeenCalled();
  });
});

describe("Today's cards", () => {
  test('the check card asks for this week until it is answered, then says so', async () => {
    await render(<CarerCheckCard userId={USER} today={TODAY} />, { wrapper: followed });
    expect(screen.getByText(t('today.strain.sub'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('today-strain'));
    expect(router.push).toHaveBeenCalledWith('/carer-check');
  });

  test('once this week is answered the check card says so', async () => {
    saveCarerCheck(USER, { weekStart: WEEK, sleep: 0, ownTime: 0, overwhelmed: 0, health: 0 });
    await render(<CarerCheckCard userId={USER} today={TODAY} />, { wrapper: followed });
    expect(screen.getByText(t('today.strain.done'))).toBeOnTheScreen();
  });

  test('a check from last week does not count for this one', async () => {
    saveCarerCheck(USER, { weekStart: '2026-11-30', sleep: 0, ownTime: 0, overwhelmed: 0, health: 0 });
    await render(<CarerCheckCard userId={USER} today={TODAY} />, { wrapper: followed });
    expect(screen.getByText(t('today.strain.sub'))).toBeOnTheScreen();
  });

  test('with no record shared yet, the accompany card leads to the code', async () => {
    await render(<AccompanyCard />, { wrapper: followed });
    expect(await screen.findByText(t('today.accompany.none'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('today-accompany'));
    expect(router.push).toHaveBeenCalledWith('/contacts');
  });

  test('with a record shared, it opens that record by the grant alone and stores nothing', async () => {
    const before = kvKeys().sort();
    jest.mocked(fetchSharedWithMe).mockResolvedValue({ ok: true, value: [{ id: '10000000-0000-4000-8000-000000000009', sharedName: 'Mum', since: '2026-12-01T10:00:00Z' }] });
    await render(<AccompanyCard />, { wrapper: followed });
    await fireEvent.press(await screen.findByRole('button', { name: t('today.accompany.open', { name: 'Mum' }) }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/shared', params: { id: '10000000-0000-4000-8000-000000000009' } });
    expect(kvKeys().sort()).toEqual(before);
  });

  test('offline the accompany card says so and still leads to the code', async () => {
    jest.mocked(fetchSharedWithMe).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<AccompanyCard />, { wrapper: followed });
    expect(await screen.findByText(t('today.accompany.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('today-accompany')).toBeOnTheScreen();
  });

  test('the support card opens the page of people who can help', async () => {
    await render(<SupportCard />, { wrapper: followed });
    await fireEvent.press(screen.getByTestId('today-support'));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/support');
    });
  });

  // The check asks nothing about self-harm; this row is what stands in its place, one tap from Today.
  test('"I need help now" is on Today itself, and opens urgent help', async () => {
    await render(<SupportCard />, { wrapper: followed });
    await fireEvent.press(screen.getByRole('button', { name: t('strain.help_now') }));
    expect(showUrgentInfo).toHaveBeenCalled();
    expect(screen.getByTestId('today-help-now')).toBeOnTheScreen();
  });
});

// What a caregiver reads about themselves: plain questions, never a score, a level or a judgement.
test.each(Object.entries({ en, es, pt }))('%s: the check and its cards never score, grade or predict, and show no percentage', (_locale, catalog) => {
  const banned = /\b(score|points?|level|burden|risk|likely|predict\w*|burnout|puntaje|puntos?|nivel|sobrecarga del cuidador|riesgo|probable|predice|pontuação|pontos?|nível|risco|provável)\b/i;
  const lines = Object.entries(catalog).filter(([key]) => /^(strain\.|today\.strain\.|today\.accompany\.|today\.support\.|support\.)/.test(key));
  expect(lines.length).toBeGreaterThanOrEqual(30);
  for (const [key, text] of lines) {
    expect({ key, banned: banned.test(text) }).toEqual({ key, banned: false });
    expect({ key, percent: text.includes('%') }).toEqual({ key, percent: false });
  }
});
