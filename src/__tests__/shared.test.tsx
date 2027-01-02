// A record shared with the user: the owner's sections with the owner's numbers whatever the viewer follows, read-only,
// read from the server on every visit, and gone from the screen the moment access is.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import Shared from '../app/shared';
import { ConditionProvider } from '../condition/ConditionProvider';
import {
  acceptWriting, endContact, fetchSharedRecord, logCareDose, logMoment, removeMoment, removeSharedCareDay, removeSharedCareDose, saveCareDay, saveSharedCareMedication,
} from '../contacts/contactsRepository';
import type { SharedCareDay, SharedCareDose, SharedCareMedication, SharedMoment, SharedRecord } from '../contacts/sharedRecord';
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
  saveCareDay: jest.fn(),
  removeSharedCareDay: jest.fn(),
  saveSharedCareMedication: jest.fn(),
  logCareDose: jest.fn(),
  removeSharedCareDose: jest.fn(),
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
  dailyWriting: 'no',
  careDays: null,
  careMedications: null,
  careDoses: null,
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
  jest.mocked(saveCareDay).mockResolvedValue({ ok: true, value: 'saved' });
  jest.mocked(removeSharedCareDay).mockResolvedValue({ ok: true, value: true });
  jest.mocked(saveSharedCareMedication).mockResolvedValue({ ok: true, value: 'saved' });
  jest.mocked(logCareDose).mockResolvedValue({ ok: true, value: 'saved' });
  jest.mocked(removeSharedCareDose).mockResolvedValue({ ok: true, value: true });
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

  test('the shared record\'s screen, sections and parser import nothing that stores: no store, outbox, local database, kv, file or secure storage, no sharing and no print', () => {
    const storing = /Store'?$|\/outbox\/|\/local\/|\/lib\/kv$|\/sync\/|^expo-(file-system|secure-store|sqlite|sharing|print)|async-storage|\/account\/export|\/account\/deviceFiles$|\/summaryFile$|\/summaryHtml$/;
    for (const path of [
      'src/app/shared.tsx', 'src/contacts/SharedSections.tsx', 'src/contacts/sharedRecord.ts', 'src/contacts/contactsRepository.ts', 'src/contacts/format.ts', 'src/condition/SharedProvider.tsx',
      // Writing a moment: the form, the consent to write, the record's urgent help, and what draws a moment and its counts.
      'src/contacts/CareArea.tsx', 'src/contacts/MomentForm.tsx', 'src/contacts/WritingConsent.tsx', 'src/contacts/RecordUrgentHelp.tsx', 'src/care/MomentRow.tsx', 'src/care/PatternBlock.tsx', 'src/care/index.ts',
      // The daily sheet: its form, the row that draws a day, and the delete every row of a care record shares.
      'src/contacts/DaySheetForm.tsx', 'src/care/DayRow.tsx', 'src/care/RemoveAsk.tsx',
      // The medications: the day's answers, the list both sides keep, and the row that draws an answer.
      'src/contacts/DayMedications.tsx', 'src/care/MedicationList.tsx', 'src/care/DoseRow.tsx',
      // The summary: its words and the page that draws them, on both sides. The file is the person's route's alone.
      'src/care/SummaryPage.tsx', 'src/care/summaryText.ts',
      // Today's card for the records shared with someone who accompanies: a list read online, never kept.
      'src/strain/AccompanyCard.tsx',
    ]) {
      const imports = [...read(path).matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
      expect(imports.length).toBeGreaterThan(0);
      expect({ path, bad: imports.filter((name) => storing.test(name)) }).toEqual({ path, bad: [] });
    }
  });

  // The list above is the screen's own files. This walks what they load, at any depth: a file two imports away that
  // prints, shares or writes a file would put another person's record within reach of one.
  test('nothing the shared screen loads, however deep, reaches a file, a share sheet, a printer or the clipboard', () => {
    const resolve = (from: string, name: string): string | null => {
      const base = join(dirname(from), name);
      return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((path) => /\.tsx?$/.test(path) && existsSync(join(root, path))) ?? null;
    };
    const seen = new Set<string>();
    const packages = new Set<string>();
    const reaching: string[] = [];
    const walk = (path: string): void => {
      if (seen.has(path)) return;
      seen.add(path);
      const source = read(path);
      if (/import\s*\{[^}]*\b(Share|Clipboard)\b[^}]*\}\s*from 'react-native'/.test(source)) reaching.push(`${path}: Share or Clipboard`);
      // Every `from '…'`, `require('…')` and `import('…')` but a type-only import, which loads nothing.
      const names = [...source.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?\sfrom\s+'([^']+)'|(?:require|import)\(\s*'([^']+)'\s*\)/g)].map((match) => match[1] ?? match[2] ?? '');
      for (const name of names) {
        if (!name.startsWith('.')) {
          packages.add(name);
          continue;
        }
        const next = resolve(path, name);
        if (next !== null) walk(next);
      }
    };
    walk('src/app/shared.tsx');

    expect(seen.size).toBeGreaterThan(40);
    expect(seen.has('src/care/SummaryPage.tsx') && seen.has('src/contacts/CareArea.tsx')).toBe(true);
    expect([...packages].filter((name) => /^expo-(print|sharing|file-system|clipboard|document-picker|media-library)|clipboard/.test(name))).toEqual([]);
    expect([...seen].filter((path) => /summaryFile|summaryHtml|deviceFiles|usePrivacyActions|accountClient/.test(path))).toEqual([]);
    expect(reaching).toEqual([]);
  });

  test('nothing the companion or the monitor runs names a contact table or function', () => {
    const named = /care_contacts|care_access_log|care_moments|shared_record|shared_with_me|invite_contact|accept_invite|end_contact|set_contact_role|accept_writing|log_moment|remove_moment|carer_checks|save_carer_check|care_days|save_care_day|remove_care_day|care_medications|care_doses|save_care_medication|remove_care_medication|log_care_dose|remove_care_dose/;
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

describe('the daily sheet on a shared record', () => {
  // The owner's today is 2026-12-10. Today's sheet has two answers; yesterday's has a fall.
  const TODAY_SHEET: SharedCareDay = { localDate: '2026-12-10', sleep: 'well', ate: null, drank: 'little', pain: null, fell: null, hitHead: null };
  const YESTERDAY: SharedCareDay = { localDate: '2026-12-09', sleep: null, ate: 'well', drank: null, pain: true, fell: true, hitHead: false };
  const DAILY: SharedRecord = {
    ...RECORD, following: ['care_record'], episodes: null, medications: null, checkins: null, habitDays: null,
    role: 'writer', writing: 'yes', moments: [], dailyWriting: 'yes', careDays: [TODAY_SHEET, YESTERDAY],
  };

  beforeEach(() => {
    answer(DAILY);
  });

  test('a viewer whose grant covers it reads each sheet, with no author, no delete and no form', async () => {
    answer({ ...DAILY, role: 'viewer', writing: 'no', dailyWriting: 'no' });
    await open();
    const rows = await screen.findAllByTestId('shared-day');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(t('care.sheet.sleep', { answer: t('care.sleep.well') }), { exact: false });
    expect(rows[1]).toHaveTextContent(`${t('care.sheet.fell.yes')}, ${t('care.sheet.head.no')}`, { exact: false });
    expect(screen.queryByTestId('shared-sheet')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('care-log-day-remove')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-daily-ask')).not.toBeOnTheScreen();
  });

  test('a grant from before the daily sheet shows one line about it, and nothing else new', async () => {
    answer({ ...DAILY, dailyWriting: 'no', careDays: null });
    await open();
    expect(await screen.findByTestId('shared-daily-ask')).toHaveTextContent(t('care.sheet.ask', { name: 'Mum' }));
    expect(screen.queryByTestId('shared-day')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-sheet')).not.toBeOnTheScreen();
    // The moments it had are still writable.
    expect(screen.getByTestId('shared-write')).toBeOnTheScreen();
  });

  test('a writer who has not agreed to the new text is asked first, with it, and then gets the form', async () => {
    answer({ ...DAILY, dailyWriting: 'consent' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    expect(screen.getByText(t('shared.writing.body', { name: 'Mum' }))).toBeOnTheScreen();
    expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('shared-writing-consent'));
    await fireEvent.press(screen.getByTestId('shared-writing-accept'));
    expect(await screen.findByTestId('sheet-save')).toBeOnTheScreen();
    expect(acceptWriting).toHaveBeenCalledWith(GRANT, 'en');
  });

  test('the form opens with what the day already has, and sends only the answer that changed', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    expect(screen.getByTestId('sheet-day-today')).toBeChecked();
    expect(screen.getByTestId('sheet-sleep-well')).toBeChecked();
    expect(screen.getByTestId('sheet-drank-little')).toBeChecked();
    expect(screen.getByTestId('sheet-save')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('sheet-ate-little'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-10', ate: 'little' });
    });
    // Saved: the form closes and the record is read again.
    await waitFor(() => {
      expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    });
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test('tapping the chosen answer clears it, and a second tap while a save is on its way sends nothing more', async () => {
    let settle: (value: { ok: true; value: 'saved' }) => void = () => undefined;
    jest.mocked(saveCareDay).mockReturnValue(new Promise((resolve) => { settle = resolve; }));
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-sleep-well'));
    expect(screen.getByTestId('sheet-sleep-well')).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(saveCareDay).toHaveBeenCalledTimes(1);
    expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-10', sleep: null });
    await act(async () => {
      settle({ ok: true, value: 'saved' });
      await Promise.resolve();
    });
  });

  test("the days offered are the owner's today and the six before it, each with its own answers", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    for (const id of ['sheet-day-today', 'sheet-day-yesterday', 'sheet-day-2', 'sheet-day-3', 'sheet-day-4', 'sheet-day-5', 'sheet-day-6']) expect(screen.getByTestId(id)).toBeOnTheScreen();
    expect(screen.queryByTestId('sheet-day-7')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sheet-day-yesterday'));
    expect(screen.getByTestId('sheet-ate-well')).toBeChecked();
    expect(screen.getByTestId('sheet-sleep-well')).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('sheet-drank-well'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-09', drank: 'well' });
    });
  });

  test('the blow to the head is asked only after a fall, opens the urgent help for the record, and is still saved', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    expect(screen.queryByTestId('sheet-head-yes')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sheet-fell-yes'));
    await fireEvent.press(screen.getByTestId('sheet-head-yes'));
    expect(screen.getByTestId('shared-urgent-call')).toBeOnTheScreen();
    expect(screen.getByTestId('sheet-save')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-10', fell: true, hitHead: true });
    });
    // A no to the fall takes the head question away again.
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-fell-yes'));
    await fireEvent.press(screen.getByTestId('sheet-head-yes'));
    await fireEvent.press(screen.getByTestId('sheet-fell-no'));
    expect(screen.queryByTestId('sheet-head-yes')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenLastCalledWith(GRANT, { localDate: '2026-12-10', fell: false });
    });
  });

  test('a day that closed meanwhile is said so and the record is read again; the other answers say why nothing was saved', async () => {
    jest.mocked(saveCareDay).mockResolvedValue({ ok: true, value: 'closed' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByTestId('sheet-closed')).toHaveTextContent(t('care.sheet.closed'));
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);

    jest.mocked(saveCareDay).mockResolvedValue({ ok: true, value: 'refused' });
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByText(t('moment.refused'))).toBeOnTheScreen();
    jest.mocked(saveCareDay).mockResolvedValue({ ok: true, value: 'limit' });
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByText(t('care.sheet.limit'))).toBeOnTheScreen();
    jest.mocked(saveCareDay).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByText(t('moment.offline'))).toBeOnTheScreen();
    // A failed save leaves the form as it was.
    expect(screen.getByTestId('sheet-ate-well')).toBeChecked();
  });

  test('a sheet inside the editing days can be removed from the form, after asking', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-day-yesterday'));
    await fireEvent.press(screen.getByTestId('sheet-remove'));
    expect(screen.getByText(t('care.sheet.remove.confirm'))).toBeOnTheScreen();
    expect(removeSharedCareDay).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('sheet-remove-confirm'));
    await waitFor(() => {
      expect(removeSharedCareDay).toHaveBeenCalledWith(GRANT, '2026-12-09');
    });
    // A day with no sheet yet offers nothing to remove.
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-day-2'));
    expect(screen.queryByTestId('sheet-remove')).not.toBeOnTheScreen();
  });

  test('a read that fails while the sheet form is open closes it with the record: it showed the record, and the taps are not kept', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('shared-day')).not.toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Mum');

    answer(DAILY);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('shared-sheet'));
    expect(screen.getByTestId('sheet-ate-well')).not.toBeChecked();
  });

  // The owner's midnight passes while the form is open: the days are dates, not places in a row.
  test("answers tapped for the oldest day are dropped when that day closes, never moved onto the day that took its place", async () => {
    jest.mocked(saveCareDay).mockResolvedValue({ ok: true, value: 'closed' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-day-6'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    // The record read again is a day later: 2026-12-04, the day chosen, is no longer offered.
    answer({ ...DAILY, today: '2026-12-11' });
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByTestId('sheet-closed')).toBeOnTheScreen();
    expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-04', ate: 'well' });
    await waitFor(() => {
      expect(screen.getByTestId('sheet-save')).toBeDisabled();
    });
    expect(screen.getByTestId('sheet-ate-well')).not.toBeChecked();
    expect(screen.getByTestId('sheet-day-6')).not.toBeChecked();
    expect(saveCareDay).toHaveBeenCalledTimes(1);
  });

  test("answers tapped for today stay with that date when the owner's day turns: the chip that holds it is now yesterday's", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    answer({ ...DAILY, today: '2026-12-11' });
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByTestId('sheet-day-yesterday')).toBeChecked();
    });
    expect(screen.getByTestId('sheet-ate-well')).toBeChecked();
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenCalledWith(GRANT, { localDate: '2026-12-10', ate: 'well' });
    });
  });

  test('a form left open when the owner lowers the contact goes at the next read', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    answer({ ...DAILY, role: 'viewer', writing: 'no', dailyWriting: 'no' });
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    });
    expect(screen.queryByTestId('shared-sheet')).not.toBeOnTheScreen();
    expect(screen.getAllByTestId('shared-day')).toHaveLength(2);
  });

  test('a save the server would not take reads the record again, so a form opened on an older answer catches up', async () => {
    jest.mocked(saveCareDay).mockResolvedValue({ ok: false, kind: 'unknown' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByText(t('moment.error'))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
    // Offline there is nothing to read again.
    jest.mocked(saveCareDay).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('sheet-save'));
    expect(await screen.findByText(t('moment.offline'))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test('a sheet someone else already removed is not called a failure: the form closes and the record is read again', async () => {
    jest.mocked(removeSharedCareDay).mockResolvedValue({ ok: true, value: false });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-remove'));
    await fireEvent.press(screen.getByTestId('sheet-remove-confirm'));
    await waitFor(() => {
      expect(screen.queryByTestId('sheet-save')).not.toBeOnTheScreen();
    });
    expect(screen.queryByText(t('care.log.remove.error'))).not.toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test('nothing of a sheet being filled reaches this phone\'s storage', async () => {
    const before = kvKeys().sort();
    await open();
    await fireEvent.press(await screen.findByTestId('shared-sheet'));
    await fireEvent.press(screen.getByTestId('sheet-ate-well'));
    await fireEvent.press(screen.getByTestId('sheet-save'));
    await waitFor(() => {
      expect(saveCareDay).toHaveBeenCalled();
    });
    expect(kvKeys().sort()).toEqual(before);
  });
});

describe('the medications on a shared record', () => {
  // The owner's today is 2026-12-10. Two entries on the list, one retired; one answer today and one yesterday.
  const LOSARTAN: SharedCareMedication = { id: 'med-1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retiredOn: null };
  const METFORMIN: SharedCareMedication = { id: 'med-2', name: 'Metformina', doseText: null, sinceMonth: null, retiredOn: null };
  const RETIRED: SharedCareMedication = { id: 'med-3', name: 'Omeprazol', doseText: '20 mg', sinceMonth: null, retiredOn: '2026-12-05' };
  const GIVEN: SharedCareDose = { medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'morning', status: 'given' };
  const REFUSED: SharedCareDose = { medicationId: 'med-1', localDate: '2026-12-09', dayPart: 'night', status: 'refused' };
  const MEDS: SharedRecord = {
    ...RECORD, following: ['care_record'], episodes: null, medications: null, checkins: null, habitDays: null,
    role: 'writer', writing: 'yes', moments: [], dailyWriting: 'yes', careDays: [], careMedications: [LOSARTAN, METFORMIN, RETIRED], careDoses: [GIVEN, REFUSED],
  };
  const VIEWER: SharedRecord = { ...MEDS, role: 'viewer', writing: 'no', dailyWriting: 'no' };
  const FIRST_ID = '20000000-0000-4000-8000-000000000001';
  const line = (date: string, part: 'morning' | 'night', status: 'given' | 'refused'): string =>
    t('care.med.dose.line', { date, part: t(`care.part.${part}`), name: 'Losartán', answer: t(`care.dose.${status}`) });
  const resume = async (): Promise<void> => {
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
  };
  /** Opens the day's medications and picks a part of the day. */
  async function openDay(part = 'morning'): Promise<void> {
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId(`med-part-${part}`));
  }
  const chips = (status: string): ReturnType<typeof screen.getAllByTestId> => screen.getAllByTestId(`med-dose-${status}`);

  beforeEach(() => {
    answer(MEDS);
  });

  test('a viewer whose grant covers it reads the list and each answer, with no author, no delete and no control', async () => {
    answer(VIEWER);
    await open();
    const entries = await screen.findAllByTestId('shared-medications-entry');
    expect(entries).toHaveLength(3);
    expect(entries[0]).toHaveTextContent(`Losartán · 50 mg · ${t('care.med.since', { month: 'Mar 2024' })}`, { exact: false });
    expect(entries[2]).toHaveTextContent(`Omeprazol · 20 mg · ${t('care.med.retired_on', { date: 'Dec 5' })}`, { exact: false });
    const answers = screen.getAllByTestId('shared-dose');
    expect(answers).toHaveLength(2);
    expect(answers[0]).toHaveTextContent(line('Dec 10', 'morning', 'given'), { exact: false });
    expect(answers[1]).toHaveTextContent(line('Dec 9', 'night', 'refused'), { exact: false });
    for (const id of ['shared-meds', 'med-add', 'med-edit', 'med-retire', 'med-restore', 'med-remove', 'care-log-dose-remove', 'med-row']) {
      expect({ id, shown: screen.queryByTestId(id) !== null }).toEqual({ id, shown: false });
    }
  });

  test('a grant from before the daily part shows neither the list nor a way to note', async () => {
    answer({ ...MEDS, dailyWriting: 'no', careDays: null, careMedications: null, careDoses: null });
    await open();
    expect(await screen.findByTestId('shared-daily-ask')).toBeOnTheScreen();
    for (const id of ['shared-meds', 'shared-medications-entry', 'shared-dose']) expect({ id, shown: screen.queryByTestId(id) !== null }).toEqual({ id, shown: false });
  });

  test('a writer who has not agreed to the text is asked first, and then gets the day', async () => {
    answer({ ...MEDS, dailyWriting: 'consent' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    expect(screen.getByText(t('shared.writing.body', { name: 'Mum' }))).toBeOnTheScreen();
    expect(screen.queryByTestId('med-row')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('shared-writing-consent'));
    await fireEvent.press(screen.getByTestId('shared-writing-accept'));
    expect(await screen.findAllByTestId('med-row')).toHaveLength(2);
    expect(acceptWriting).toHaveBeenCalledWith(GRANT, 'en');
  });

  test('each entry on the list shows its three answers once a part of the day is chosen, what that day already has for it, and the fixed line', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    const rows = screen.getAllByTestId('med-row');
    // The retired entry is not offered.
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Losartán · 50 mg', { exact: false });
    expect(rows[1]).toHaveTextContent('Metformina', { exact: false });
    expect(screen.queryByTestId('med-dose-given')).not.toBeOnTheScreen();
    // What the day has, in any part: shown before a part is chosen.
    expect(screen.getAllByTestId('med-noted')).toHaveLength(1);
    expect(screen.getByTestId('med-noted')).toHaveTextContent(t('care.med.noted', { list: `${t('care.part.morning').toLowerCase()}, ${t('care.dose.given').toLowerCase()}` }));
    expect(screen.getByText(t('care.med.fixed'))).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('med-part-morning'));
    expect([chips('given').length, chips('not_given').length, chips('refused').length]).toEqual([2, 2, 2]);
    expect(chips('given')[0]).toBeChecked();
    expect(chips('given')[1]).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('med-part-night'));
    expect(chips('given')[0]).not.toBeChecked();
  });

  test('a tap saves that one answer and reads the record again; a second tap while it is on its way sends nothing more', async () => {
    let settle: (value: { ok: true; value: 'saved' }) => void = () => undefined;
    jest.mocked(logCareDose).mockReturnValue(new Promise((resolve) => { settle = resolve; }));
    await open();
    await openDay();
    await fireEvent.press(chips('refused')[1] as ReturnType<typeof chips>[number]);
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    expect(logCareDose).toHaveBeenCalledTimes(1);
    expect(logCareDose).toHaveBeenCalledWith(GRANT, { medicationId: 'med-2', localDate: '2026-12-10', dayPart: 'morning', status: 'refused' });
    answer({ ...MEDS, careDoses: [GIVEN, { ...GIVEN, medicationId: 'med-2', status: 'refused' }, REFUSED] });
    await act(async () => {
      settle({ ok: true, value: 'saved' });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(chips('refused')[1]).toBeChecked();
    });
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test('answers for two medicines tapped one after the other are both sent, each marked at once; each chip says whose it is', async () => {
    const settle: ((value: { ok: true; value: 'saved' }) => void)[] = [];
    jest.mocked(logCareDose).mockImplementation(() => new Promise((resolve) => { settle.push(resolve); }));
    await open();
    await openDay('evening');
    await fireEvent.press(chips('given')[0] as ReturnType<typeof chips>[number]);
    await fireEvent.press(chips('refused')[1] as ReturnType<typeof chips>[number]);
    expect(logCareDose).toHaveBeenCalledTimes(2);
    expect(logCareDose).toHaveBeenCalledWith(GRANT, { medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'evening', status: 'given' });
    expect(logCareDose).toHaveBeenCalledWith(GRANT, { medicationId: 'med-2', localDate: '2026-12-10', dayPart: 'evening', status: 'refused' });
    // Shown as chosen while they are on their way, so the writer sees each tap took.
    expect(chips('given')[0]).toBeChecked();
    expect(chips('refused')[1]).toBeChecked();
    // A second tap for a medicine whose answer is still on its way sends nothing more.
    await fireEvent.press(chips('not_given')[0] as ReturnType<typeof chips>[number]);
    expect(logCareDose).toHaveBeenCalledTimes(2);
    // A screen reader hears the medicine with the answer: the same three answers repeat on every row.
    expect(screen.getByLabelText(`Losartán, ${t('care.dose.given')}`)).toBe(chips('given')[0]);
    expect(screen.getByLabelText(`Metformina, ${t('care.dose.refused')}`)).toBe(chips('refused')[1]);
    await act(async () => {
      for (const done of settle) done({ ok: true, value: 'saved' });
      await Promise.resolve();
    });
  });

  test('a tap that fails takes its mark back', async () => {
    jest.mocked(logCareDose).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    await openDay('evening');
    await fireEvent.press(chips('given')[0] as ReturnType<typeof chips>[number]);
    expect(await screen.findByText(t('care.med.offline'))).toBeOnTheScreen();
    expect(chips('given')[0]).not.toBeChecked();
  });

  test("a day chosen that the owner's calendar has left behind is not swapped for today: the part of the day is asked again", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-day-6'));
    await fireEvent.press(screen.getByTestId('med-part-morning'));
    expect(chips('given')).toHaveLength(2);
    answer({ ...MEDS, today: '2026-12-11' });
    await resume();
    await waitFor(() => {
      expect(screen.queryByTestId('med-dose-given')).not.toBeOnTheScreen();
    });
    expect(screen.getByTestId('med-day-today')).toBeChecked();
    expect(screen.getByTestId('med-part-morning')).not.toBeChecked();
    expect(logCareDose).not.toHaveBeenCalled();
  });

  test("the days offered are the owner's today and the six before it; an answer goes to the day chosen", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    expect(screen.getByTestId('med-day-today')).toBeChecked();
    expect(screen.getByTestId('med-day-6')).toBeOnTheScreen();
    expect(screen.queryByTestId('med-day-7')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('med-day-1'));
    await fireEvent.press(screen.getByTestId('med-part-night'));
    expect(chips('refused')[0]).toBeChecked();
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    await waitFor(() => {
      expect(logCareDose).toHaveBeenCalledWith(GRANT, { medicationId: 'med-2', localDate: '2026-12-09', dayPart: 'night', status: 'given' });
    });
  });

  test("a day chosen stays with its date when the owner's day turns", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-part-morning'));
    answer({ ...MEDS, today: '2026-12-11' });
    await resume();
    await waitFor(() => {
      expect(screen.getByTestId('med-day-1')).toBeChecked();
    });
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    await waitFor(() => {
      expect(logCareDose).toHaveBeenCalledWith(GRANT, expect.objectContaining({ localDate: '2026-12-10' }));
    });
  });

  test('a tap on the answer already chosen for that part asks first, then removes it and reads the record again', async () => {
    await open();
    await openDay();
    await fireEvent.press(chips('given')[0] as ReturnType<typeof chips>[number]);
    expect(screen.getByText(t('care.med.dose.remove.confirm'))).toBeOnTheScreen();
    expect(logCareDose).not.toHaveBeenCalled();
    expect(removeSharedCareDose).not.toHaveBeenCalled();
    // Already gone since this was read: not a failure, the record is read again.
    jest.mocked(removeSharedCareDose).mockResolvedValue({ ok: true, value: false });
    answer({ ...MEDS, careDoses: [REFUSED] });
    await fireEvent.press(screen.getByTestId('med-dose-remove-confirm'));
    await waitFor(() => {
      expect(chips('given')[0]).not.toBeChecked();
    });
    expect(removeSharedCareDose).toHaveBeenCalledWith(GRANT, { medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'morning' });
    expect(screen.queryByText(t('care.med.dose.remove.confirm'))).not.toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.remove.error'))).not.toBeOnTheScreen();
  });

  test('an answer that could not be removed says so and stays', async () => {
    jest.mocked(removeSharedCareDose).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    await openDay();
    await fireEvent.press(chips('given')[0] as ReturnType<typeof chips>[number]);
    await fireEvent.press(screen.getByTestId('med-dose-remove-confirm'));
    expect(await screen.findByText(t('care.med.offline'))).toBeOnTheScreen();
    expect(chips('given')[0]).toBeChecked();
  });

  test('an entry retired or deleted while the day is open: the tap says it is closed, the record is read again and its row goes', async () => {
    jest.mocked(logCareDose).mockResolvedValue({ ok: true, value: 'closed' });
    await open();
    await openDay();
    answer({ ...MEDS, careMedications: [LOSARTAN, { ...METFORMIN, retiredOn: '2026-12-10' }, RETIRED] });
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    expect(await screen.findByTestId('med-closed')).toHaveTextContent(t('care.med.closed'), { exact: false });
    await waitFor(() => {
      expect(screen.getAllByTestId('med-row')).toHaveLength(1);
    });
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test.each([
    ['refused', 'care.med.refused', 1],
    ['limit', 'care.sheet.limit', 1],
  ] as const)('an answer the server gave as %s says why, and nothing is read again', async (outcome, key, reads) => {
    jest.mocked(logCareDose).mockResolvedValue({ ok: true, value: outcome });
    await open();
    await openDay();
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    expect(await screen.findByText(t(key))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(reads);
  });

  test('a tap that could not be sent says so; one the server would not take reads the record again', async () => {
    jest.mocked(logCareDose).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    await openDay();
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    expect(await screen.findByText(t('care.med.offline'))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(1);
    jest.mocked(logCareDose).mockResolvedValue({ ok: false, kind: 'unknown' });
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    expect(await screen.findByText(t('care.med.error'))).toBeOnTheScreen();
    expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
  });

  test("the list opens from the day: a writer adds and edits through their grant, with their own signs checked, and cannot delete", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-list-open'));
    expect(screen.getAllByTestId('shared-list-entry')).toHaveLength(3);
    expect(screen.queryByTestId('med-remove')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('med-row')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('med-add'));
    // One of the writer's own signs (they follow migraine): checked like every free text, and the entry is still saved.
    await fireEvent.changeText(screen.getByTestId('med-name'), 'worst headache of my life');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveSharedCareMedication).toHaveBeenCalledWith(GRANT, { id: FIRST_ID, name: 'worst headache of my life', doseText: null, sinceMonth: null });
    });
    expect(showUrgentCare).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(fetchSharedRecord).toHaveBeenCalledTimes(2);
    });

    await fireEvent.press(screen.getAllByTestId('med-retire')[0] as ReturnType<typeof screen.getAllByTestId>[number]);
    await waitFor(() => {
      expect(saveSharedCareMedication).toHaveBeenLastCalledWith(GRANT, { id: 'med-1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retired: true });
    });
    // Back to the day.
    await fireEvent.press(screen.getByTestId('med-list-close'));
    expect(screen.getAllByTestId('med-row')).toHaveLength(2);
  });

  // The button sits at the end of the day's card and the list is shorter: left where it was, the page shows what comes after.
  test('opening the list, and going back to the day, takes the page to its top', async () => {
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    scrollTo.mockClear();
    await fireEvent.press(screen.getByTestId('med-list-open'));
    expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: true }]]);
    await fireEvent.press(screen.getByTestId('med-list-close'));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  test('a save that fails from the list says so, keeps what was typed, and a full list says it is full', async () => {
    jest.mocked(saveSharedCareMedication).mockResolvedValueOnce({ ok: false, kind: 'network' }).mockResolvedValueOnce({ ok: true, value: 'full' });
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-list-open'));
    await fireEvent.press(screen.getByTestId('med-add'));
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Aspirina');
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(await screen.findByText(t('care.med.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('med-name').props.value).toBe('Aspirina');
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(await screen.findByTestId('med-full')).toBeOnTheScreen();
    const sent = jest.mocked(saveSharedCareMedication).mock.calls.map(([, draft]) => draft.id);
    expect(sent).toEqual([FIRST_ID, FIRST_ID]);
  });

  // A new entry being typed is the writer's own words: it stays through a read that fails, with nothing of the record
  // around it, and goes with the record when access ended.
  test('a read that fails while a new entry is being typed hides the record and keeps what was typed', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-list-open'));
    await fireEvent.press(screen.getByTestId('med-add'));
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Aspirina');
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await resume();
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('med-name').props.value).toBe('Aspirina');
    for (const id of ['shared-title', 'shared-list-entry', 'shared-medications-entry', 'shared-dose', 'med-row', 'med-list-close']) {
      expect({ id, shown: screen.queryByTestId(id) !== null }).toEqual({ id, shown: false });
    }
    const drawn = JSON.stringify(screen.toJSON());
    expect([drawn.includes('Mum'), drawn.includes('Losartán')]).toEqual([false, false]);

    answer(MEDS);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByTestId('shared-title')).toBeOnTheScreen();
    expect(screen.getByTestId('med-name').props.value).toBe('Aspirina');
    expect(screen.getAllByTestId('shared-list-entry')).toHaveLength(3);
  });

  test('access that ended while a new entry was being typed takes the form away with the record', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-list-open'));
    await fireEvent.press(screen.getByTestId('med-add'));
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Aspirina');
    answer(null);
    await resume();
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByTestId('med-name')).not.toBeOnTheScreen();
  });

  test('an entry being edited shows the record, so a read that fails closes it; so does the day', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-meds'));
    await fireEvent.press(screen.getByTestId('med-list-open'));
    await fireEvent.press(screen.getAllByTestId('med-edit')[0] as ReturnType<typeof screen.getAllByTestId>[number]);
    expect(screen.getByTestId('med-name').props.value).toBe('Losartán');
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await resume();
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('med-name')).not.toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Losartán');

    answer(MEDS);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    await openDay();
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await resume();
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('med-row')).not.toBeOnTheScreen();
  });

  test('the day and the list left open when the owner lowers the contact go at the next read', async () => {
    await open();
    await openDay();
    answer(VIEWER);
    await resume();
    await waitFor(() => {
      expect(screen.queryByTestId('med-row')).not.toBeOnTheScreen();
    });
    expect(screen.queryByTestId('shared-meds')).not.toBeOnTheScreen();
    expect(screen.getAllByTestId('shared-dose')).toHaveLength(2);
  });

  test('past thirty answers the rest come behind one button', async () => {
    const many = Array.from({ length: 31 }, (_, index): SharedCareDose => ({ ...GIVEN, localDate: `2026-11-${String(index < 30 ? index + 1 : 30).padStart(2, '0')}`, dayPart: index < 30 ? 'morning' : 'night' }));
    answer({ ...VIEWER, careDoses: many });
    await open();
    expect(await screen.findAllByTestId('shared-dose')).toHaveLength(30);
    await fireEvent.press(screen.getByTestId('shared-dose-more'));
    expect(screen.getAllByTestId('shared-dose')).toHaveLength(31);
    expect(screen.queryByTestId('shared-dose-more')).not.toBeOnTheScreen();
  });

  test("nothing of an answer or of an entry being written reaches this phone's storage", async () => {
    const before = kvKeys().sort();
    await open();
    await openDay();
    await fireEvent.press(chips('given')[1] as ReturnType<typeof chips>[number]);
    await waitFor(() => {
      expect(logCareDose).toHaveBeenCalled();
    });
    await fireEvent.press(screen.getByTestId('med-list-open'));
    await fireEvent.press(screen.getByTestId('med-add'));
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Aspirina');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveSharedCareMedication).toHaveBeenCalled();
    });
    expect(kvKeys().sort()).toEqual(before);
  });
});

// The owner follows the care record and the grant covers the daily part: the same one-page summary, from the record in
// memory, with the name the owner shares and no file.
describe('the summary on a shared record', () => {
  const calm = (n: number, more: Partial<SharedMoment> = {}): SharedMoment => ({
    id: `m${String(n)}`, localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness'], distress: 2, before: ['tired'], helped: ['calm_voice'], length: null, note: 'A note of hers.', mine: n === 1, ...more,
  });
  const SUMMARY: SharedRecord = {
    ...RECORD, following: ['care_record'], episodes: null, medications: null, checkins: null, habitDays: null,
    moments: [calm(1), calm(2, { distress: 3 }), calm(3, { localDate: '2026-10-01' })],
    careDays: [
      { localDate: '2026-12-10', sleep: 'well', ate: 'little', drank: null, pain: false, fell: true, hitHead: true },
      { localDate: '2026-10-02', sleep: 'well', ate: null, drank: null, pain: null, fell: null, hitHead: null },
    ],
    careMedications: [{ id: 'med-1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retiredOn: null }],
    careDoses: [
      { medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'morning', status: 'given' },
      { medicationId: 'med-1', localDate: '2026-10-03', dayPart: 'morning', status: 'refused' },
    ],
  };
  const counts = (given: number, notGiven: number, refused: number): string =>
    [`${t('care.dose.given')} ${String(given)}`, `${t('care.dose.not_given')} ${String(notGiven)}`, `${t('care.dose.refused')} ${String(refused)}`].join(' · ');

  beforeEach(() => {
    answer(SUMMARY);
  });

  test('a viewer whose grant covers the daily part opens it from the care area, under the name the owner shares, with no way to share it', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-summary'));
    expect(screen.getByRole('header', { name: t('care.summary.title.named', { name: 'Mum' }) })).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.period', { from: 'Nov 11', to: 'Dec 10, 2026' }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.wrote'))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 2 }));
    expect(screen.getByText(t('care.summary.distress', { count: 1, total: 2 }))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-days-written')).toHaveTextContent(t('care.summary.sheet', { count: 1, days: 30 }));
    expect(screen.getByText(t('care.summary.fell', { yes: 1, no: 0, head: 1 }))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-med-row')).toHaveTextContent(counts(1, 0, 0), { exact: false });
    expect(screen.getByText(t('care.summary.made', { date: 'Dec 10, 2026' }))).toBeOnTheScreen();
    for (const id of ['summary-share', 'summary-offline', 'shared-summary', 'shared-write', 'shared-sheet', 'shared-meds']) expect({ id, shown: screen.queryByTestId(id) !== null }).toEqual({ id, shown: false });

    await fireEvent.press(screen.getByTestId('summary-close'));
    expect(screen.queryByTestId('summary-moments-total')).not.toBeOnTheScreen();
    expect(screen.getByTestId('shared-summary')).toBeOnTheScreen();
  });

  test('ninety days count again from the record in memory: nothing is read for it', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-summary'));
    expect(fetchSharedRecord).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('summary-period-90'));
    expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 3 }));
    expect(screen.getByTestId('summary-days-written')).toHaveTextContent(t('care.summary.sheet', { count: 2, days: 90 }));
    expect(screen.getByTestId('summary-med-row')).toHaveTextContent(counts(1, 0, 1), { exact: false });
    expect(fetchSharedRecord).toHaveBeenCalledTimes(1);
  });

  test('a writer opens it too, beside what they can write', async () => {
    answer({ ...SUMMARY, role: 'writer', writing: 'yes', dailyWriting: 'yes' });
    await open();
    expect(await screen.findByTestId('shared-write')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('shared-summary'));
    expect(screen.getByTestId('summary-moments-total')).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-share')).not.toBeOnTheScreen();
  });

  test('a grant from before the daily part has no way to it', async () => {
    answer({ ...SUMMARY, careDays: null, careMedications: null, careDoses: null });
    await open();
    expect(await screen.findByTestId('shared-daily-ask')).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-summary')).not.toBeOnTheScreen();
  });

  test('a record whose owner does not follow the care record has none', async () => {
    answer(RECORD);
    await open();
    expect(await screen.findByText('Sumatriptan · 3 days this month')).toBeOnTheScreen();
    expect(screen.queryByTestId('shared-summary')).not.toBeOnTheScreen();
  });

  test('a read that fails takes it off the screen with the record', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-summary'));
    expect(screen.getByTestId('summary-med-row')).toBeOnTheScreen();
    jest.mocked(fetchSharedRecord).mockResolvedValue({ ok: false, kind: 'network' });
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-moments-total')).not.toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('Losartán');
  });

  test('access that ended takes it away too', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('shared-summary'));
    answer(null);
    await act(async () => {
      mockRoute.resume?.('foreground');
      await Promise.resolve();
    });
    expect(await screen.findByText(t('shared.gone'))).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-moments-total')).not.toBeOnTheScreen();
  });
});
