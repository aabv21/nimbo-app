// A record shared with the user: the owner's sections with the owner's numbers whatever the viewer follows, read-only,
// read from the server on every visit, and gone from the screen the moment access is.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import Shared from '../app/shared';
import { ConditionProvider } from '../condition/ConditionProvider';
import { acceptWriting, endContact, fetchSharedRecord, logMoment, removeMoment } from '../contacts/contactsRepository';
import type { SharedMoment, SharedRecord } from '../contacts/sharedRecord';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { kvKeys } from '../lib/kv';
import { showUrgentCare } from '../redflags/urgentCare';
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
  acceptWriting: jest.fn(),
  logMoment: jest.fn(),
  removeMoment: jest.fn(),
}));
jest.mock('../redflags/urgentCare', () => ({ showUrgentCare: jest.fn() }));
// Each form draws one id, so a test can tell a moment sent again from a new one.
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => {
    mockIds += 1;
    return `20000000-0000-4000-8000-00000000000${String(mockIds)}`;
  },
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
  role: 'viewer',
  writing: 'no',
  moments: null,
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
  jest.mocked(acceptWriting).mockResolvedValue({ ok: true, value: undefined });
  jest.mocked(logMoment).mockResolvedValue({ ok: true, value: 'saved' });
  jest.mocked(removeMoment).mockResolvedValue({ ok: true, value: true });
  mockIds = 0;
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
    for (const path of [
      'src/app/shared.tsx', 'src/contacts/SharedSections.tsx', 'src/contacts/sharedRecord.ts', 'src/contacts/contactsRepository.ts', 'src/contacts/format.ts', 'src/condition/SharedProvider.tsx',
      // Writing a moment: the form, the consent to write, the record's urgent help, and what draws a moment and its counts.
      'src/contacts/CareArea.tsx', 'src/contacts/MomentForm.tsx', 'src/contacts/WritingConsent.tsx', 'src/contacts/RecordUrgentHelp.tsx', 'src/care/MomentRow.tsx', 'src/care/PatternBlock.tsx', 'src/care/index.ts',
      // Today's card for the records shared with someone who accompanies: a list read online, never kept.
      'src/strain/AccompanyCard.tsx',
    ]) {
      const imports = [...read(path).matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
      expect(imports.length).toBeGreaterThan(0);
      expect({ path, bad: imports.filter((name) => storing.test(name)) }).toEqual({ path, bad: [] });
    }
  });

  test('nothing the companion or the monitor runs names a contact table or function', () => {
    const named = /care_contacts|care_access_log|care_moments|shared_record|shared_with_me|invite_contact|accept_invite|end_contact|set_contact_role|accept_writing|log_moment|remove_moment|carer_checks|save_carer_check/;
    const sources = ['supabase/functions/companion', 'supabase/functions/_shared/companion', 'supabase/functions/monitor'].flatMap(files);
    expect(sources.length).toBeGreaterThan(5);
    expect(sources.filter((path) => named.test(read(path)))).toEqual([]);
  });

  test('only the contacts repository reads a shared record, and only the shared screen asks it to', () => {
    const callers = files('src').filter((path) => /fetchSharedRecord\(/.test(read(path)));
    expect(callers.sort()).toEqual(['src/app/shared.tsx', 'src/contacts/contactsRepository.ts']);
  });
});

// The owner follows the care record: a contact reads the moments and, when the owner said so, writes one.
describe('the care record', () => {
  const MINE: SharedMoment = { id: '10000000-0000-4000-8000-0000000000a1', localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness'], distress: 2, before: ['tired'], helped: [], length: null, note: 'After the visit.', mine: true };
  const THEIRS: SharedMoment = { ...MINE, id: '10000000-0000-4000-8000-0000000000a2', localDate: '2026-12-08', kinds: ['anger'], note: null, mine: false };
  const CARE: SharedRecord = { ...RECORD, following: ['care_record'], episodes: null, medications: null, checkins: null, habitDays: null, role: 'writer', writing: 'yes', moments: [MINE, THEIRS] };
  const FIRST_ID = '20000000-0000-4000-8000-000000000001';

  /** Opens the form and gives the three required answers. */
  async function fillRequired(): Promise<void> {
    await fireEvent.press(await screen.findByTestId('shared-write'));
    await fireEvent.press(screen.getByTestId('moment-part-evening'));
    await fireEvent.press(screen.getByTestId('moment-kind-restlessness'));
    await fireEvent.press(screen.getByTestId('moment-distress-2'));
  }

  beforeEach(() => {
    answer(CARE);
  });

  test('lists the moments, the reader\'s own as "You" and the rest by no name, and only their own can be deleted', async () => {
    await open();
    expect(await screen.findByRole('header', { name: t('shared.moments.title') })).toBeOnTheScreen();
    expect(screen.getAllByTestId('shared-moment')).toHaveLength(2);
    expect(screen.getByText(t('care.moment.author.you'))).toBeOnTheScreen();
    expect(screen.getByText(t('care.moment.author.other'))).toBeOnTheScreen();
    expect(screen.getAllByTestId('shared-moment-remove')).toHaveLength(1);
    expect(screen.getByText(t('shared.can_write'))).toBeOnTheScreen();
    // Counted for someone who accompanies: "their doctor", once there is something to count.
    expect(screen.getByText(t('care.pattern.wait'))).toBeOnTheScreen();
  });

  test('deleting their own moment asks first, removes it by its id and reads the record again', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-moment-remove'));
    expect(removeMoment).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('shared-moment-remove-confirm'));
    await waitFor(() => {
      expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
    });
    expect(removeMoment).toHaveBeenCalledWith(MINE.id);
  });

  test('a viewer reads the moments and is offered nothing to write', async () => {
    answer({ ...CARE, role: 'viewer', writing: 'no', moments: [THEIRS] });
    await open();
    expect(await screen.findByTestId('shared-moment')).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-write')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-moment-remove')).not.toBeOnTheScreen();
    expect(screen.getByText(t('shared.readonly'))).toBeOnTheScreen();
  });

  test('a grant whose text does not cover the care log shows no moments section', async () => {
    answer({ ...CARE, role: 'viewer', writing: 'no', moments: null });
    await open();
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: t('shared.moments.title') })).not.toBeOnTheScreen();
  });

  test('a writer who has not agreed to what writing means is asked first, and then gets the form', async () => {
    answer({ ...CARE, writing: 'consent' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-write'));
    expect(screen.getByText(t('shared.writing.body', { name: 'Mum' }))).toBeOnTheScreen();
    expect(screen.queryByTestId('moment-save')).not.toBeOnTheScreen();
    const accept = screen.getByTestId('shared-writing-accept');
    expect(accept).toBeDisabled();
    await fireEvent.press(screen.getByTestId('shared-writing-consent'));
    await fireEvent.press(accept);
    expect(await screen.findByTestId('moment-save')).toBeOnTheScreen();
    expect(acceptWriting).toHaveBeenCalledWith(GRANT, 'en');
  });

  test('a consent that could not be recorded says so and shows no form', async () => {
    answer({ ...CARE, writing: 'consent' });
    jest.mocked(acceptWriting).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-write'));
    await fireEvent.press(screen.getByTestId('shared-writing-consent'));
    await fireEvent.press(screen.getByTestId('shared-writing-accept'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
    expect(screen.queryByTestId('moment-save')).not.toBeOnTheScreen();
  });

  // Someone made a writer long after they accepted the code is told again what writing means, every time they write.
  test('the form says what writing in another person\'s record means, in the same words the consent used', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-write'));
    expect(screen.getByText(t('moment.intro'))).toBeOnTheScreen();
    for (const key of ['moment.intro', 'contacts.accept.writing', 'shared.writing.body'] as const) {
      // Who reads it, who can delete it, and that it stays.
      expect({ key, says: /other people they trust/.test(t(key)) && /delete it/.test(t(key)) && /stays in their record if you leave/.test(t(key)) }).toEqual({ key, says: true });
    }
  });

  test('Save waits for the part of the day, one kind and how much it affected them; a fourth kind cannot be chosen', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-write'));
    const save = screen.getByTestId('moment-save');
    expect(save).toBeDisabled();
    await fireEvent.press(screen.getByTestId('moment-part-evening'));
    await fireEvent.press(screen.getByTestId('moment-kind-restlessness'));
    expect(save).toBeDisabled();
    await fireEvent.press(screen.getByTestId('moment-distress-3'));
    expect(save).toBeEnabled();
    await fireEvent.press(screen.getByTestId('moment-kind-anger'));
    await fireEvent.press(screen.getByTestId('moment-kind-other'));
    await fireEvent.press(screen.getByTestId('moment-kind-walking_off'));
    expect(screen.getByTestId('moment-kind-walking_off')).not.toBeChecked();
    expect(screen.getByTestId('moment-kind-other')).toBeChecked();
  });

  test('a saved moment is sent once under its own id with every answer, then the form closes and the record is read again', async () => {
    await open();
    await fillRequired();
    await fireEvent.press(screen.getByTestId('moment-before-tired'));
    await fireEvent.press(screen.getByTestId('moment-helped-music'));
    await fireEvent.press(screen.getByTestId('moment-length-10_30'));
    await fireEvent.changeText(screen.getByTestId('moment-note'), '  Calmer after dinner.  ');
    await fireEvent.press(screen.getByTestId('moment-save'));
    await waitFor(() => {
      expect(screen.queryByTestId('moment-save')).not.toBeOnTheScreen();
    });
    expect(logMoment).toHaveBeenCalledTimes(1);
    expect(logMoment).toHaveBeenCalledWith(GRANT, {
      id: FIRST_ID, localDate: '2026-12-10', dayPart: 'evening', kinds: ['restlessness'], distress: 2, before: ['tired'], helped: ['music'], length: '10_30', note: 'Calmer after dinner.',
    });
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  // The record's `today` is the owner's calendar day; this phone's clock is two days ahead of it.
  test('"Today" and "Yesterday" are the owner\'s days, whatever this phone\'s date', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-12T09:00:00'), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await open();
      await fillRequired();
      expect(screen.getByTestId('moment-day-today')).toBeChecked();
      await fireEvent.press(screen.getByTestId('moment-day-yesterday'));
      await fireEvent.press(screen.getByTestId('moment-save'));
      await waitFor(() => {
        expect(logMoment).toHaveBeenCalledWith(GRANT, expect.objectContaining({ localDate: '2026-12-09' }));
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test('a second tap while the first is on its way sends nothing more', async () => {
    let finish: (value: { ok: true; value: 'saved' }) => void = () => undefined;
    jest.mocked(logMoment).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await open();
    await fillRequired();
    await fireEvent.press(screen.getByTestId('moment-save'));
    await fireEvent.press(screen.getByTestId('moment-save'));
    expect(logMoment).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ ok: true, value: 'saved' });
      await Promise.resolve();
    });
  });

  test('after a failure the next try sends the same moment, not a second one; a new form draws a new id', async () => {
    jest.mocked(logMoment).mockResolvedValueOnce({ ok: false, kind: 'network' });
    await open();
    await fillRequired();
    await fireEvent.changeText(screen.getByTestId('moment-note'), 'Kept.');
    await fireEvent.press(screen.getByTestId('moment-save'));
    expect(await screen.findByText(t('moment.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('moment-note').props.value).toBe('Kept.');
    await fireEvent.press(screen.getByTestId('moment-save'));
    await waitFor(() => {
      expect(logMoment).toHaveBeenCalledTimes(2);
    });
    expect(jest.mocked(logMoment).mock.calls.map(([, draft]) => draft.id)).toEqual([FIRST_ID, FIRST_ID]);

    await fillRequired();
    await fireEvent.press(screen.getByTestId('moment-save'));
    await waitFor(() => {
      expect(logMoment).toHaveBeenCalledTimes(3);
    });
    expect(jest.mocked(logMoment).mock.calls[2]?.[1].id).not.toBe(FIRST_ID);
  });

  test.each([
    ['refused', { ok: true, value: 'refused' }, 'moment.refused'],
    ['over the day\'s limit', { ok: true, value: 'limit' }, 'moment.limit'],
    ['a failure that is not the connection', { ok: false, kind: 'unknown' }, 'moment.error'],
  ] as const)('%s says so and keeps what was typed', async (_name, outcome, key) => {
    jest.mocked(logMoment).mockResolvedValue(outcome);
    await open();
    await fillRequired();
    await fireEvent.changeText(screen.getByTestId('moment-note'), 'Kept.');
    await fireEvent.press(screen.getByTestId('moment-save'));
    expect(await screen.findByText(t(key))).toBeOnTheScreen();
    expect(screen.getByTestId('moment-note').props.value).toBe('Kept.');
    expect(screen.getByTestId('moment-kind-restlessness')).toBeChecked();
  });

  test('access that changed is said under its own id, for the flows', async () => {
    jest.mocked(logMoment).mockResolvedValue({ ok: true, value: 'refused' });
    await open();
    await fillRequired();
    await fireEvent.press(screen.getByTestId('moment-save'));
    expect(await screen.findByTestId('moment-refused')).toBeOnTheScreen();
  });

  test('Cancel closes the form and sends nothing; opened again, it is empty', async () => {
    await open();
    await fillRequired();
    await fireEvent.changeText(screen.getByTestId('moment-note'), 'Not sent.');
    await fireEvent.press(screen.getByRole('button', { name: t('common.cancel') }));
    expect(screen.queryByTestId('moment-save')).not.toBeOnTheScreen();
    expect(logMoment).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('shared-write'));
    expect(screen.getByTestId('moment-note').props.value).toBe('');
    expect(screen.getByTestId('moment-kind-restlessness')).not.toBeChecked();
  });

  describe('urgent help for the record', () => {
    test('a row opens the signs for someone who accompanies, the call and where the number is from', async () => {
      await open();
      await fireEvent.press(await screen.findByTestId('shared-urgent'));
      for (const key of ['care.sign.sudden_change', 'care.sign.fall_head', 'care.sign.missing', 'care.sign.harm_risk'] as const) {
        expect(screen.getByText(t(key))).toBeOnTheScreen();
      }
      expect(screen.getByTestId('shared-urgent-call')).toBeOnTheScreen();
      expect(screen.getByText(t('shared.urgent.elsewhere', { name: 'Mum' }))).toBeOnTheScreen();
      // The viewer's own urgent-care screen is not what opens.
      expect(showUrgentCare).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();
    });

    test('a note that describes one of those signs opens it, and the moment is still saved', async () => {
      await open();
      await fillRequired();
      await fireEvent.changeText(screen.getByTestId('moment-note'), 'She fell and hit her head on the table.');
      await fireEvent.press(screen.getByTestId('moment-save'));
      expect(await screen.findByText(t('care.sign.fall_head'))).toBeOnTheScreen();
      expect(screen.getByTestId('shared-urgent-call')).toBeOnTheScreen();
      await waitFor(() => {
        expect(logMoment).toHaveBeenCalledTimes(1);
      });
    });

    // The writer's own signs are first-person phrases, and a note about someone else can hold one of their words
    // ("she was confused"): the hit opens the writer's urgent care, as in every other field, and never holds the note back.
    test("the note is also checked for the writer's own signs, which open their urgent care, and the moment is still saved", async () => {
      await open();
      await fillRequired();
      await fireEvent.changeText(screen.getByTestId('moment-note'), 'I have the worst headache of my life');
      await fireEvent.press(screen.getByTestId('moment-save'));
      expect(showUrgentCare).toHaveBeenCalled();
      await waitFor(() => {
        expect(logMoment).toHaveBeenCalledWith(GRANT, expect.objectContaining({ note: 'I have the worst headache of my life' }));
      });
    });
  });

  // The app reads the record again on every return to it. What is being typed is the writer's own words, not the
  // record: a read that fails takes the record off the screen and leaves the form.
  test('a read that fails while a moment is being written hides the record and keeps what was typed', async () => {
    await open();
    await fillRequired();
    await fireEvent.changeText(screen.getByTestId('moment-note'), 'Half written.');
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-title')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-moment')).not.toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Mum');
    expect(screen.getByTestId('moment-note').props.value).toBe('Half written.');
    expect(screen.getByTestId('moment-kind-restlessness')).toBeChecked();

    // Back online, the record returns and the form is still as it was.
    answer(CARE);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    expect(screen.getByTestId('moment-note').props.value).toBe('Half written.');
  });

  test('access that ended while a moment was being written takes the form away with the record', async () => {
    await open();
    await fillRequired();
    answer(null);
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByTestId('moment-save')).not.toBeOnTheScreen();
  });

  test('with no form open, a read that fails leaves nothing of the record on screen', async () => {
    await open();
    expect(await screen.findByTestId('shared-urgent')).toBeOnTheScreen();
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('shared-refresh'));
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-urgent')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-write')).not.toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Mum');
  });

  test('nothing of the moment being written, or of the record, reaches this phone\'s storage', async () => {
    const before = kvKeys().sort();
    await open();
    await fillRequired();
    await fireEvent.changeText(screen.getByTestId('moment-note'), 'Kept only on screen.');
    jest.mocked(logMoment).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('moment-save'));
    expect(await screen.findByText(t('moment.offline'))).toBeOnTheScreen();
    expect(kvKeys().sort()).toEqual(before);
  });
});
