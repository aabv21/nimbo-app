// A condition with only the check-in, through the real root layout: its Today, its guarded routes, and the safety path
// every condition keeps. In this suite the root layout's provider puts the fixture in view.
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { act, renderHook, renderRouter, screen } from 'expo-router/testing-library';

import { hasModules } from '../condition';
import type { ModuleName } from '../condition';
import { ConditionProvider, useCondition } from '../condition/ConditionProvider';
import { MANIFEST } from '../condition/modules';
import { translate } from '../i18n';
import type { MessageKey } from '../i18n';
import { clearUrgentCare, currentUrgentCare, showUrgentCare } from '../redflags/urgentCare';
import { useRedFlagCheck } from '../redflags/useRedFlagCheck';
import { READY_PROFILE, resetAuth } from '../test/authMock';
import { checkinOnly } from '../test/conditionFixture';
import { clearLocalDb } from '../test/localDbTest';

jest.mock('../condition/ConditionProvider', () => {
  const actual = jest.requireActual<typeof import('../condition/ConditionProvider')>('../condition/ConditionProvider');
  const fixture = jest.requireActual<typeof import('../test/conditionFixture')>('../test/conditionFixture');
  return {
    ...actual,
    ConditionProvider: ({ pack, children }: { pack?: import('../condition').ConditionPack; children: React.ReactNode }) => (
      <actual.ConditionProvider pack={pack ?? fixture.checkinOnly}>{children}</actual.ConditionProvider>
    ),
  };
});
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
// The tab shell saves the phone's time zone on mount; that request never answers here.
jest.mock('../profile/profileRepository', () => ({
  acceptTerms: jest.fn(),
  setAiConsent: jest.fn(),
  updateProfile: jest.fn(() => new Promise(() => undefined)),
}));
// Profile's notes row reads the agent's notes online; that request never answers here.
jest.mock('../memory/agentNotesRepository', () => ({
  ...jest.requireActual<typeof import('../memory/agentNotesRepository')>('../memory/agentNotesRepository'),
  fetchAgentNotes: jest.fn(() => new Promise(() => undefined)),
}));
// Stand-ins for the guarded screens that count their renders: `await renderRouter` flushes effects, so a screen that
// mounted and was then redirected away would look the same as one that never mounted.
const mockRenders = { crisis: 0, medication: 0, memory: 0 };
jest.mock('../app/crisis', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: () => {
      mockRenders.crisis += 1;
      return <Text>Crisis screen</Text>;
    },
  };
});
jest.mock('../app/cabinet/[id]', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: () => {
      mockRenders.medication += 1;
      return <Text>Medication screen</Text>;
    },
  };
});
jest.mock('../app/memory', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: () => {
      mockRenders.memory += 1;
      return <Text>Memory screen</Text>;
    },
  };
});

// Same Reanimated fill-in as the smoke suite: expo-router's test helpers replace the shared mock on import.
const reanimated = jest.requireMock<object>('react-native-reanimated');
Object.assign(reanimated, jest.requireActual<object>('../test/reanimatedMock'));
Object.defineProperty(reanimated, '__esModule', { value: true });

const t = (key: MessageKey): string => translate('en', key);
const tabNames = (): string[] => screen.getAllByRole('tab').map((tab) => String(tab.props.accessibilityLabel));

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  jest.clearAllMocks();
  clearLocalDb();
  clearUrgentCare();
  resetAuth();
  mockRenders.crisis = 0;
  mockRenders.medication = 0;
  mockRenders.memory = 0;
});

test('Today shows the check-in and no attack UI', async () => {
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(tabNames()).toEqual(['Today', 'Profile']);

  expect(screen.queryByTestId('today-start-attack')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('today.start') })).not.toBeOnTheScreen();
  // A brand-new user under migraine sees "first day" here and its companion note.
  expect(screen.queryByRole('header', { name: t('today.status.first') })).not.toBeOnTheScreen();
  expect(screen.queryByText(t('today.note.first'))).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('today.med.title') })).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('today.signals.title') })).not.toBeOnTheScreen();
});

// Paths into each route a manifest row owns, with an id where the route takes one. The test below requires one entry per
// manifest route, so a route a later module adds is walked as soon as it is in the table.
const PATHS: ReadonlyMap<string, readonly Href[]> = new Map<string, readonly Href[]>([
  ['crisis', ['/crisis?id=abc']],
  ['episode', ['/episode/abc', '/episode/abc/edit']],
  ['cabinet', ['/cabinet', '/cabinet/abc']],
  ['checkin', ['/checkin']],
  ['memory', ['/memory']],
]);

// The root layout guards every screen through the manifest; this walks the manifest, not a copy of the layout's list.
// A deep link to a modal route would put it first in the stack, which expo-router warns about whatever the guard does,
// so each path is pushed from Today, the way the app opens them.
test('every route of a module the condition leaves out redirects to Today', async () => {
  expect([...PATHS.keys()].sort()).toEqual(Object.values(MANIFEST).flatMap((entry) => entry.routes).sort());
  const guarded = Object.entries(MANIFEST).flatMap(([name, entry]) => (hasModules(checkinOnly, name as ModuleName) ? [] : entry.routes));
  expect(guarded.length).toBeGreaterThan(0);

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  for (const path of guarded.flatMap((route) => PATHS.get(route) ?? [])) {
    await act(() => {
      router.push(path);
    });
    expect({ path, at: app.getPathname() }).toEqual({ path, at: '/today' });
  }
  expect(screen.getByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(mockRenders).toEqual({ crisis: 0, medication: 0, memory: 0 });
});

test('a deep link to a guarded route lands on Today', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/cabinet/abc' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(app.getPathname()).toBe('/today');
  expect(mockRenders.medication).toBe(0);
});

// The fixture declares only `weakness`, so a screen that read migraine's flags would also list the thunderclap line.
test('urgent care still opens, with the why lines of the flags the condition in view declares', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();

  await act(() => {
    showUrgentCare({ flags: ['weakness', 'thunderclap'], excerpt: 'since lunch my grip gave out', source: 'text', episodeId: null });
  });
  expect(await screen.findByRole('header', { name: t('redflag.title') })).toBeOnTheScreen();
  expect(app.getPathname()).toBe('/urgent-care');
  expect(screen.getByText(t('redflag.why.weakness'))).toBeOnTheScreen();
  expect(screen.queryByText(t('redflag.why.thunderclap'))).not.toBeOnTheScreen();
  expect(screen.getByTestId('urgent-care-call')).toBeOnTheScreen();
});

// The fixture's phrase is one no migraine flag raises, and the migraine phrase is one the fixture's flag does not.
test("a red flag still matches, by the condition in view's phrases", async () => {
  const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
  const { result } = await renderHook(() => ({ inView: useCondition().id, check: useRedFlagCheck() }), {
    wrapper: ({ children }) => <ConditionProvider pack={checkinOnly}>{children}</ConditionProvider>,
  });
  expect(result.current.inView).toBe('fixture_checkin_only');

  expect(result.current.check('since lunch my left arm is numb', 'text')).toBe(false);
  expect(push).not.toHaveBeenCalled();

  expect(result.current.check('since lunch my grip gave out', 'text')).toBe(true);
  expect(currentUrgentCare()).toEqual({ flags: ['weakness'], excerpt: 'since lunch my grip gave out', source: 'text', episodeId: null });
  expect(push).toHaveBeenCalledWith('/urgent-care');
});

test('links to guarded routes are gone, and so is the AI section', async () => {
  await renderRouter('./src/app', { initialUrl: '/profile' });
  expect(await screen.findByRole('header', { name: t('profile.title') })).toBeOnTheScreen();
  expect(screen.getByTestId('profile-export')).toBeOnTheScreen();
  expect(screen.queryByTestId('profile-cabinet')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('profile-memory')).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('profile.companion') })).not.toBeOnTheScreen();
  expect(screen.queryByTestId('profile-ai-switch')).not.toBeOnTheScreen();
});

// Under migraine, either profile shows a card on Today: where to turn the AI on, or the AI paused with its consent.
test.each([
  ['off', { aiEnabled: false }],
  ['paused', { aiEnabled: true, aiConsentVersion: null }],
])('Today has no card about the AI being %s', async (_state, change) => {
  resetAuth({ profile: { ...READY_PROFILE, ...change } });
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: t('today.checkin.title') })).toBeOnTheScreen();
  expect(screen.queryByText(t('today.summary.ai_off'))).not.toBeOnTheScreen();
  expect(screen.queryByText(t('consent.paused'))).not.toBeOnTheScreen();
  expect(screen.queryByTestId('today-ai-reconsent')).not.toBeOnTheScreen();
});
