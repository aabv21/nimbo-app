// A record shared with the user: the owner's sections with the owner's numbers whatever the viewer follows, read-only,
// read from the server on every visit, and gone from the screen the moment access is.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import Shared from '../app/shared';
import { ConditionProvider } from '../condition/ConditionProvider';
import { endContact, fetchSharedRecord } from '../contacts/contactsRepository';
import type { SharedRecord } from '../contacts/sharedRecord';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { kvKeys } from '../lib/kv';
import { brainHealth, migraine } from '../test/conditionFixture';

const GRANT = '10000000-0000-4000-8000-000000000009';
const mockRoute: { id: string | undefined; focus: (() => void) | null; resume: ((reason: 'foreground' | 'online') => void) | null } = { id: GRANT, focus: null, resume: null };
jest.mock('../lib/useOnResume', () => ({
  useOnResume: (callback: (reason: 'foreground' | 'online') => void) => {
    mockRoute.resume = callback;
  },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: mockRoute.id }),
  useFocusEffect: (effect: () => void) => {
    mockRoute.focus = effect;
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../contacts/contactsRepository', () => ({
  ...jest.requireActual<typeof import('../contacts/contactsRepository')>('../contacts/contactsRepository'),
  fetchSharedRecord: jest.fn(),
  endContact: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
const RECORD: SharedRecord = {
  sharedName: 'Mum',
  following: ['migraine', 'brain_health'],
  today: '2026-12-10',
  episodes: [
    { localDate: '2026-12-07', minutes: 360, intensity: 7 },
    { localDate: '2026-12-03', minutes: null, intensity: null },
  ],
  medications: [{ name: 'Sumatriptan', doseDaysThisMonth: 3 }],
  checkins: [{ localDate: '2026-12-09', sleepBand: '6_7', stress: 'high' }],
  // Monday and Tuesday of the owner's week; the Tuesday was intense.
  habitDays: [
    { localDate: '2026-12-07', activityMinutes: 30, vigorous: false, social: true, mental: false },
    { localDate: '2026-12-08', activityMinutes: 30, vigorous: true, social: true, mental: true },
  ],
};
const answer = (record: SharedRecord | null): void => {
  jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: true, value: record });
};

/** The viewer follows `pack`; the screen must not care. */
async function open(pack = migraine as Parameters<typeof ConditionProvider>[0]['pack']): Promise<void> {
  await render(
    <ConditionProvider pack={pack}>
      <Shared />
    </ConditionProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRoute.id = GRANT;
  answer(RECORD);
  jest.mocked(endContact).mockResolvedValue({ ok: true, value: undefined });
});

test('shows the owner\'s record by the name they chose, marked read-only, with each part', async () => {
  await open();
  expect(await screen.findByRole('header', { name: t('shared.title', { name: 'Mum' }) })).toBeOnTheScreen();
  expect(screen.getByText(t('shared.readonly'))).toBeOnTheScreen();
  expect(fetchSharedRecord).toHaveBeenCalledWith(GRANT);
  expect(screen.getByText(t('shared.episodes.row', { date: 'Dec 7', duration: '6 h', intensity: 7 }))).toBeOnTheScreen();
  expect(screen.getByText(t('shared.episodes.row.no_intensity', { date: 'Dec 3', duration: t('shared.episodes.open') }))).toBeOnTheScreen();
  expect(screen.getByText('Sumatriptan · 3 days this month')).toBeOnTheScreen();
  expect(screen.getByText(t('shared.checkins.row', { date: 'Dec 9', sleep: t('checkin.sleep.6_7'), stress: t('checkin.stress.high') }))).toBeOnTheScreen();
  // 30 + 30 intense counted twice, against the owner's 150.
  expect(screen.getByTestId('shared-habits-total')).toHaveTextContent(t('habits.week.total', { minutes: 90, goal: 150 }));
  expect(screen.getByText('2 days with people · 1 day of reading or learning')).toBeOnTheScreen();
});

// The viewer follows brain health only; the owner follows migraine only. The sections are the owner's.
test('the sections are those of what the owner follows, not the viewer', async () => {
  answer({ ...RECORD, following: ['migraine'], habitDays: null });
  await open(brainHealth);
  expect(await screen.findByRole('header', { name: t('shared.episodes.title') })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: t('shared.medications.title') })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('shared.habits.title') })).not.toBeOnTheScreen();
});

test('and the other way round: an owner with brain health only shows habits to a viewer with migraine', async () => {
  answer({ ...RECORD, following: ['brain_health'], episodes: null, medications: null, checkins: null });
  await open(migraine);
  expect(await screen.findByRole('header', { name: t('shared.habits.title') })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('shared.episodes.title') })).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('shared.checkins.title') })).not.toBeOnTheScreen();
});

// A part the server sent for something this build's registry says the owner does not follow is not shown either.
test('a part with no followed module behind it is not shown, whatever the server sent', async () => {
  answer({ ...RECORD, following: ['brain_health'] });
  await open();
  expect(await screen.findByRole('header', { name: t('shared.habits.title') })).toBeOnTheScreen();
  expect(screen.queryByText('Sumatriptan · 3 days this month')).not.toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: t('shared.episodes.title') })).not.toBeOnTheScreen();
});

test('an owner who follows nothing this build knows shows no section, and says so', async () => {
  answer({ ...RECORD, following: ['a_newer_condition'] });
  await open();
  expect(await screen.findByText(t('shared.nothing'))).toBeOnTheScreen();
  expect(screen.queryByText('Sumatriptan · 3 days this month')).not.toBeOnTheScreen();
});

test('an empty part says so in words, never a bare zero', async () => {
  answer({ ...RECORD, episodes: [], medications: [], checkins: [], habitDays: [] });
  await open();
  expect(await screen.findByText(t('shared.episodes.none'))).toBeOnTheScreen();
  expect(screen.getByText(t('shared.medications.none'))).toBeOnTheScreen();
  expect(screen.getByText(t('shared.checkins.none'))).toBeOnTheScreen();
  expect(screen.getByText(t('habits.week.empty'))).toBeOnTheScreen();
});

describe('access that ended', () => {
  test('a grant that is gone shows only that, and nothing of the record', async () => {
    answer(null);
    await open();
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-title')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-leave')).not.toBeOnTheScreen();
  });

  test('revoked while the screen is open: the next read removes the record from the screen', async () => {
    await open();
    expect(await screen.findByText('Sumatriptan · 3 days this month')).toBeOnTheScreen();
    answer(null);
    await fireEvent.press(screen.getByTestId('shared-refresh'));
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByText('Sumatriptan · 3 days this month')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-title')).not.toBeOnTheScreen();
  });

  test('coming back to the screen reads again', async () => {
    await open();
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    answer(null);
    await act(async () => {
      mockRoute.focus?.();
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  // The screen can sit open for hours; coming back to the app must not show what was read before a revocation.
  test('back from the background, the record is read again', async () => {
    await open();
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    answer(null);
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByText('Sumatriptan · 3 days this month')).not.toBeOnTheScreen();
  });

  test('an answer this build cannot read is not called a connection problem', async () => {
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'unknown' });
    await open();
    expect(await screen.findByText(t('shared.failed'))).toBeOnTheScreen();
    expect(screen.queryByText(t('shared.offline'))).not.toBeOnTheScreen();
  });

  test('a read that fails takes the earlier answer off the screen too: access may have ended since', async () => {
    await open();
    expect(await screen.findByText('Sumatriptan · 3 days this month')).toBeOnTheScreen();
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('shared-refresh'));
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByText('Sumatriptan · 3 days this month')).not.toBeOnTheScreen();
    answer(RECORD);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByText('Sumatriptan · 3 days this month')).toBeOnTheScreen();
  });

  test.each([undefined, 'not-an-id', '../profiles'])('a route with %s for an id reads nothing and shows no access', async (id) => {
    mockRoute.id = id;
    await open();
    expect(screen.getByText(t('shared.gone'))).toBeOnTheScreen();
    expect(fetchSharedRecord).not.toHaveBeenCalled();
  });
});

describe('leaving', () => {
  test('asks first, then ends the grant by its id and goes back', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-leave'));
    expect(screen.getByText(t('shared.leave.confirm', { name: 'Mum' }))).toBeOnTheScreen();
    expect(endContact).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('shared-leave-confirm'));
    expect(endContact).toHaveBeenCalledWith(GRANT);
    expect(router.back).toHaveBeenCalled();
  });

  test('a failure says so and stays', async () => {
    jest.mocked(endContact).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-leave'));
    await fireEvent.press(screen.getByTestId('shared-leave-confirm'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });
});

// The urgent-care screen lists the viewer's own signs with the viewer's emergency number: wrong for someone else's record.
test('the summary offers no urgent-help row', async () => {
  await open();
  expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
  expect(screen.queryByText(t('habits.link.urgent'))).not.toBeOnTheScreen();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/urgent/i);
  expect(router.push).not.toHaveBeenCalled();
});

// Dates are the owner's calendar days as the server counted them: the viewer's clock and zone never move one.
test('an attack shows on the owner\'s day, whatever this phone\'s time zone', async () => {
  answer({ ...RECORD, episodes: [{ localDate: '2026-12-07', minutes: 30, intensity: 5 }] });
  await open();
  expect(await screen.findByText(t('shared.episodes.row', { date: 'Dec 7', duration: '30 min', intensity: 5 }))).toBeOnTheScreen();
});

test('nothing of the record is written to this phone', async () => {
  const before = kvKeys().sort();
  await open();
  expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
  expect(kvKeys().sort()).toEqual(before);
});

// The rules a reading of the code can check: what the shared record's code may touch, and who may know about it.
describe('the files', () => {
  const root = join(__dirname, '..', '..');
  const read = (path: string): string => readFileSync(join(root, path), 'utf8');
  const files = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    });

  test('the shared record\'s screen, sections and parser import nothing that stores: no store, outbox, local database, kv, file or secure storage', () => {
    const storing = /Store'?$|\/outbox\/|\/local\/|\/lib\/kv$|\/sync\/|^expo-(file-system|secure-store|sqlite|sharing)|async-storage|\/account\/export/;
    for (const path of ['src/app/shared.tsx', 'src/contacts/SharedSections.tsx', 'src/contacts/sharedRecord.ts', 'src/contacts/contactsRepository.ts', 'src/contacts/format.ts', 'src/condition/SharedProvider.tsx']) {
      const imports = [...read(path).matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
      expect(imports.length).toBeGreaterThan(0);
      expect({ path, bad: imports.filter((name) => storing.test(name)) }).toEqual({ path, bad: [] });
    }
  });

  test('nothing the companion or the monitor runs names a contact table or function', () => {
    const named = /care_contacts|care_access_log|shared_record|shared_with_me|invite_contact|accept_invite|end_contact/;
    const sources = ['supabase/functions/companion', 'supabase/functions/_shared/companion', 'supabase/functions/monitor'].flatMap(files);
    expect(sources.length).toBeGreaterThan(5);
    expect(sources.filter((path) => named.test(read(path)))).toEqual([]);
  });

  test('only the contacts repository reads a shared record, and only the shared screen asks it to', () => {
    const callers = files('src').filter((path) => /fetchSharedRecord\(/.test(read(path)));
    expect(callers.sort()).toEqual(['src/app/shared.tsx', 'src/contacts/contactsRepository.ts']);
  });
});
