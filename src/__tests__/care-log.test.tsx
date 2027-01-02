// The person's own care log: what their trusted contacts wrote, what repeats, removing an entry, the offline copy, and
// its card on Today.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import CareLog from '../app/care-log';
import CareMedications from '../app/care-medications';
import CareSummary from '../app/care-summary';
import {
  fetchCareDays, fetchCareDoses, fetchCareMedications, removeCareDay, removeCareDose, removeCareMedication, saveCareMedication, writeCachedCareDays, writeCachedCareDoses,
  writeCachedCareMedications,
} from '../care/careDailyRepository';
import type { OwnCareDay, OwnCareDose, OwnCareMedication } from '../care/careDailyRepository';
import { readCachedCareLog, readCareLogSeen, fetchCareLog, writeCachedCareLog, writeCareLogSeen } from '../care/careLogRepository';
import type { OwnMoment } from '../care/careLogRepository';
import { CareLogCard } from '../care/CareLogCard';
import { ConditionProvider } from '../condition/ConditionProvider';
import { fetchContacts, removeMoment } from '../contacts/contactsRepository';
import type { Contact } from '../contacts/contactsRepository';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { translatePlural } from '../i18n/plural';
import { pt } from '../i18n/pt';
import { kvRemove } from '../lib/kv';
import { showUrgentCare } from '../redflags/urgentCare';
import { resetAuth, setAuth } from '../test/authMock';
import { careRecord, migraine } from '../test/conditionFixture';
import { cacheFiles, resetFiles } from '../test/fileSystemMock';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
// The hooks' resume callbacks are kept, so a test can bring the app back to the foreground.
const mockResume = new Set<(reason: 'foreground' | 'online') => void>();
jest.mock('../lib/useOnResume', () => ({
  useOnResume: (callback: (reason: 'foreground' | 'online') => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      mockResume.add(callback);
      return () => {
        mockResume.delete(callback);
      };
    }, [callback]);
  },
}));
jest.mock('../care/careLogRepository', () => ({
  ...jest.requireActual<typeof import('../care/careLogRepository')>('../care/careLogRepository'),
  fetchCareLog: jest.fn(),
}));
jest.mock('../care/careDailyRepository', () => ({
  ...jest.requireActual<typeof import('../care/careDailyRepository')>('../care/careDailyRepository'),
  fetchCareDays: jest.fn(),
  removeCareDay: jest.fn(),
  fetchCareMedications: jest.fn(),
  fetchCareDoses: jest.fn(),
  saveCareMedication: jest.fn(),
  removeCareMedication: jest.fn(),
  removeCareDose: jest.fn(),
}));
jest.mock('../redflags/urgentCare', () => ({ showUrgentCare: jest.fn() }));
// Each new entry draws one id, so a test can tell an entry sent again from a new one.
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => {
    mockIds += 1;
    return `30000000-0000-4000-8000-00000000000${String(mockIds)}`;
  },
}));
jest.mock('../contacts/contactsRepository', () => ({
  ...jest.requireActual<typeof import('../contacts/contactsRepository')>('../contacts/contactsRepository'),
  fetchContacts: jest.fn(),
  removeMoment: jest.fn(),
}));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
const USER = 'user-1';
const TODAY = '2026-12-10';

function moment(n: number, more: Partial<OwnMoment> = {}): OwnMoment {
  return {
    id: `m${String(n)}`, authorLabel: 'My daughter', localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness'], distress: 2,
    before: ['tired'], helped: ['calm_voice'], length: '10_30', note: null, createdAt: `2026-12-09T2${String(n)}:00:00Z`, ...more,
  };
}
const FIVE = [1, 2, 3, 4, 5].map((n) => moment(n)).reverse();
const WRITER: Contact = { id: 'c1', label: 'My daughter', status: 'active', codeExpiresAt: '2026-12-01T00:00:00Z', acceptedAt: '2026-12-01T10:00:00Z', lastViewedAt: null, role: 'writer', current: true, covers: { moments: true, daily: true } };

function answers(moments: OwnMoment[], contacts: Contact[] = [WRITER]): void {
  jest.mocked(fetchCareLog).mockResolvedValue({ ok: true, value: moments });
  jest.mocked(fetchContacts).mockResolvedValue({ ok: true, value: contacts });
}
const followed = ({ children }: { children: React.ReactNode }): React.JSX.Element => <ConditionProvider pack={careRecord}>{children}</ConditionProvider>;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(`${TODAY}T15:00:00`), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  resetAuth();
  kvRemove(`carelog.${USER}`);
  kvRemove(`carelog.seen.${USER}`);
  kvRemove(`careday.${USER}`);
  kvRemove(`caremeds.${USER}`);
  kvRemove(`caredoses.${USER}`);
  mockIds = 0;
  mockResume.clear();
  jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(saveCareMedication).mockResolvedValue({ ok: true, value: 'saved' });
  jest.mocked(removeCareMedication).mockResolvedValue({ ok: true, value: true });
  jest.mocked(removeCareDose).mockResolvedValue({ ok: true, value: true });
  jest.mocked(removeCareDay).mockResolvedValue({ ok: true, value: true });
  jest.mocked(removeMoment).mockResolvedValue({ ok: true, value: true });
  jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [] });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the care log', () => {
  test('reads the last 90 days, and lists each moment with who wrote it and what was answered', async () => {
    answers([moment(1, { kinds: ['restlessness', 'repeated_questions'], note: 'After the visit.' })]);
    await render(<CareLog />, { wrapper: followed });

    expect(await screen.findByTestId('care-log-count')).toHaveTextContent(translatePlural('en', 'care.log.count', 1));
    // Today and the 89 days before it, as the server counts the window.
    expect(fetchCareLog).toHaveBeenCalledWith('2026-09-12');
    expect(screen.getByText(t('care.moment.line', { date: 'Dec 9', part: t('care.part.evening'), kinds: `${t('care.kind.restlessness')}, ${t('care.kind.repeated_questions')}`, distress: t('care.distress.2') }))).toBeOnTheScreen();
    expect(screen.getByText('My daughter')).toBeOnTheScreen();
    expect(screen.getByText(t('care.moment.before', { list: t('care.before.tired') }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.moment.helped', { list: t('care.helped.calm_voice') }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.moment.length', { length: t('care.length.10_30') }))).toBeOnTheScreen();
    expect(screen.getByText('“After the visit.”')).toBeOnTheScreen();
  });

  test('under five moments it says when patterns show', async () => {
    answers(FIVE.slice(0, 4));
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.pattern.wait'))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.pattern.footer.own'))).not.toBeOnTheScreen();
  });

  test('from five moments it counts what repeats, and says what the counts are for', async () => {
    answers(FIVE);
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByTestId('care-log-pattern-dayPart-evening')).toHaveTextContent(t('care.pattern.dayPart', { label: t('care.part.evening'), count: 5, of: 5 }));
    expect(screen.getByTestId('care-log-pattern-kind-restlessness')).toHaveTextContent(t('care.pattern.kind', { label: t('care.kind.restlessness'), count: 5, of: 5 }));
    expect(screen.getByTestId('care-log-pattern-before-tired')).toHaveTextContent(t('care.pattern.before', { label: t('care.before.tired'), count: 5, of: 5 }));
    expect(screen.getByTestId('care-log-pattern-helped-calm_voice')).toHaveTextContent(t('care.pattern.helped', { label: t('care.helped.calm_voice'), count: 5, of: 5 }));
    expect(screen.getByText(t('care.pattern.footer.own'))).toBeOnTheScreen();
  });

  test('five moments with nothing three times says so rather than showing an empty block', async () => {
    const parts = ['morning', 'afternoon', 'evening', 'night', 'morning'];
    const kinds = ['restlessness', 'anger', 'other', 'walking_off', 'refusing_help'];
    answers(parts.map((dayPart, index) => moment(index + 1, { dayPart, kinds: [kinds.at(index) ?? 'other'], before: [], helped: [] })));
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.pattern.none'))).toBeOnTheScreen();
  });

  test('with nothing written it says so, and shows no pattern line', async () => {
    answers([]);
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByTestId('care-log-count')).toHaveTextContent(t('care.log.count.none'));
    expect(screen.queryByTestId('care-log-moment')).not.toBeOnTheScreen();
  });

  test('deleting asks first, removes the entry and reads the log again', async () => {
    answers([moment(1), moment(2)]);
    await render(<CareLog />, { wrapper: followed });
    const [first] = await screen.findAllByTestId('care-log-remove');
    if (first === undefined) throw new Error('no entry');
    await fireEvent.press(first);
    expect(screen.getByText(t('care.log.remove.confirm'))).toBeOnTheScreen();
    expect(removeMoment).not.toHaveBeenCalled();

    answers([moment(2)]);
    await fireEvent.press(screen.getByTestId('care-log-remove-confirm'));
    await waitFor(() => {
      expect(screen.getAllByTestId('care-log-moment')).toHaveLength(1);
    });
    expect(removeMoment).toHaveBeenCalledWith('m1');
  });

  test('a failed delete says so and keeps the entry', async () => {
    answers([moment(1)]);
    jest.mocked(removeMoment).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-log-remove'));
    await fireEvent.press(screen.getByTestId('care-log-remove-confirm'));
    expect(await screen.findByText(t('care.log.remove.error'))).toBeOnTheScreen();
    expect(screen.getByTestId('care-log-moment')).toBeOnTheScreen();
  });

  test('a live read is kept for an offline view, and looking marks the newest as seen', async () => {
    answers([moment(2), moment(1)]);
    await render(<CareLog />, { wrapper: followed });
    await screen.findAllByTestId('care-log-moment');
    await waitFor(() => {
      expect(readCachedCareLog(USER)).toHaveLength(2);
    });
    expect(readCareLogSeen(USER)).toBe('2026-12-09T22:00:00Z');
  });

  test('offline it shows the copy on this phone, says so, and offers no delete', async () => {
    writeCachedCareLog(USER, [moment(1)]);
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.log.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('care-log-moment')).toBeOnTheScreen();
    expect(screen.queryByTestId('care-log-remove')).not.toBeOnTheScreen();
  });

  test('with no copy and no connection it says it could not load', async () => {
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.log.error'))).toBeOnTheScreen();
  });

  test('Back leaves the screen', async () => {
    answers([]);
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-log-back'));
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Today's card", () => {
  const card = (): Promise<unknown> => render(<CareLogCard userId={USER} today={TODAY} />, { wrapper: followed });

  test('counts the moments and how many are new since the log was last looked at, and opens the log', async () => {
    writeCareLogSeen(USER, '2026-12-09T22:30:00Z');
    answers(FIVE);
    await card();
    expect(await screen.findByText(translatePlural('en', 'care.log.count', 5))).toBeOnTheScreen();
    // m3, m4 and m5 were written after 22:30.
    expect(screen.getByText(translatePlural('en', 'care.log.new', 3))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('today-carelog'));
    expect(router.push).toHaveBeenCalledWith('/care-log');
  });

  test('before the first look, every moment is new', async () => {
    answers([moment(1)]);
    await card();
    expect(await screen.findByText(translatePlural('en', 'care.log.new', 1))).toBeOnTheScreen();
  });

  test('with none new it says nothing about it', async () => {
    answers([moment(1)]);
    writeCareLogSeen(USER, '2026-12-09T23:59:00Z');
    await card();
    expect(await screen.findByText(translatePlural('en', 'care.log.count', 1))).toBeOnTheScreen();
    expect(screen.queryByText(translatePlural('en', 'care.log.new', 1))).not.toBeOnTheScreen();
  });

  test('when no contact can write it says so and leads to Trusted contacts', async () => {
    answers([], [{ ...WRITER, role: 'viewer' }]);
    await card();
    expect(await screen.findByText(t('care.log.nobody'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('care.log.nobody.action') }));
    expect(router.push).toHaveBeenCalledWith('/contacts');
  });

  test('a writer whose grant is on the text from before the care log cannot write yet, so it still says nobody can', async () => {
    answers([], [{ ...WRITER, current: false, covers: { moments: false, daily: false } }]);
    await card();
    expect(await screen.findByText(t('care.log.nobody'))).toBeOnTheScreen();
  });

  test('a writer on the text from before the daily sheet still writes moments, so it never says nobody can', async () => {
    answers([moment(1)], [{ ...WRITER, current: false, covers: { moments: true, daily: false } }]);
    await card();
    expect(await screen.findByText(translatePlural('en', 'care.log.count', 1))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.nobody'))).not.toBeOnTheScreen();
  });

  test('offline it does not guess who can write', async () => {
    writeCachedCareLog(USER, [moment(1)]);
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await card();
    expect(await screen.findByText(translatePlural('en', 'care.log.count', 1))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.nobody'))).not.toBeOnTheScreen();
  });
});

const sheet = (localDate: string, more: Partial<OwnCareDay> = {}): OwnCareDay => ({
  localDate, authorLabel: 'My daughter', sleep: 'well', ate: 'little', drank: null, pain: false, fell: true, hitHead: false, ...more,
});

describe('the daily sheets on the care record', () => {
  test('lists each sheet with its answers and who saved it, newest first, and says when there is none', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10'), sheet('2026-12-09', { sleep: null, ate: null, pain: true, fell: false, hitHead: null, authorLabel: 'My son' })] });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByRole('header', { name: t('care.record.title') })).toBeOnTheScreen();
    const rows = await screen.findAllByTestId('care-log-day');
    expect(rows).toHaveLength(2);
    expect(fetchCareDays).toHaveBeenCalledWith('2026-09-12');
    expect(rows[0]).toHaveTextContent(/Dec 10/);
    expect(rows[0]).toHaveTextContent(t('care.sheet.sleep', { answer: t('care.sleep.well') }), { exact: false });
    expect(rows[0]).toHaveTextContent(t('care.sheet.ate', { answer: t('care.intake.little') }), { exact: false });
    expect(rows[0]).not.toHaveTextContent(t('care.sheet.drank', { answer: '' }), { exact: false });
    expect(rows[0]).toHaveTextContent(t('care.sheet.pain.no'), { exact: false });
    expect(rows[0]).toHaveTextContent(`${t('care.sheet.fell.yes')}, ${t('care.sheet.head.no')}`, { exact: false });
    expect(rows[0]).toHaveTextContent(/My daughter/);
    expect(rows[1]).toHaveTextContent(t('care.sheet.pain.yes'), { exact: false });
    expect(rows[1]).toHaveTextContent(t('care.sheet.fell.no'), { exact: false });
    expect(rows[1]).toHaveTextContent(/My son/);
    expect(screen.queryByText(t('care.sheet.none'))).not.toBeOnTheScreen();
  });

  test('with no sheet it says so', async () => {
    answers([]);
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.sheet.none'))).toBeOnTheScreen();
  });

  test('deleting a sheet asks first, removes that day and reads the record again', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10'), sheet('2026-11-01')] });
    await render(<CareLog />, { wrapper: followed });
    const removes = await screen.findAllByTestId('care-log-day-remove');
    await fireEvent.press(removes[1] as (typeof removes)[number]);
    expect(screen.getByText(t('care.sheet.remove.confirm'))).toBeOnTheScreen();
    expect(removeCareDay).not.toHaveBeenCalled();
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10')] });
    await fireEvent.press(screen.getByTestId('care-log-day-remove-confirm'));
    await waitFor(() => {
      expect(screen.getAllByTestId('care-log-day')).toHaveLength(1);
    });
    // A sheet of any age: this one is weeks old.
    expect(removeCareDay).toHaveBeenCalledWith('2026-11-01');
  });

  test('a sheet a contact removed a moment ago is not called a failure: the record is read again and the row goes', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10')] });
    jest.mocked(removeCareDay).mockResolvedValue({ ok: true, value: false });
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-log-day-remove'));
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [] });
    await fireEvent.press(screen.getByTestId('care-log-day-remove-confirm'));
    expect(await screen.findByText(t('care.sheet.none'))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.remove.error'))).not.toBeOnTheScreen();
  });

  test('a delete that could not be sent says so and keeps the sheet', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10')] });
    jest.mocked(removeCareDay).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-log-day-remove'));
    await fireEvent.press(screen.getByTestId('care-log-day-remove-confirm'));
    expect(await screen.findByText(t('care.log.remove.error'))).toBeOnTheScreen();
    expect(screen.getByTestId('care-log-day')).toBeOnTheScreen();
  });

  test('offline it shows the sheets saved on this phone, and offers no delete', async () => {
    writeCachedCareLog(USER, []);
    writeCachedCareDays(USER, [sheet('2026-12-10')]);
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByTestId('care-log-day')).toBeOnTheScreen();
    expect(screen.getByText(t('care.log.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('care-log-day-remove')).not.toBeOnTheScreen();
  });
});

describe("Today's card and the daily sheet", () => {
  const card = (): Promise<unknown> => render(<CareLogCard userId={USER} today={TODAY} />, { wrapper: followed });

  test("says when today's sheet is written", async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet(TODAY)] });
    await card();
    expect(await screen.findByTestId('today-carelog-sheet')).toHaveTextContent(t('today.carelog.sheet.done'));
  });

  test('and when it is not yet, with a sheet from another day', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-09')] });
    await card();
    expect(await screen.findByTestId('today-carelog-sheet')).toHaveTextContent(t('today.carelog.sheet.pending'));
  });

  test('with writers still on the text from before the daily sheet, it says nobody can fill it and leads to the review', async () => {
    answers([], [{ ...WRITER, current: false, covers: { moments: true, daily: false } }]);
    await card();
    expect(await screen.findByText(t('today.carelog.sheet.nobody'))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.nobody'))).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('today-carelog-sheet-nobody'));
    expect(router.push).toHaveBeenCalledWith('/contacts');
  });

  test('with no writer at all it says so once, not twice', async () => {
    answers([], [{ ...WRITER, role: 'viewer' }]);
    await card();
    expect(await screen.findByText(t('care.log.nobody'))).toBeOnTheScreen();
    expect(screen.queryByText(t('today.carelog.sheet.nobody'))).not.toBeOnTheScreen();
  });

  test('offline it does not guess about the sheet', async () => {
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await card();
    await waitFor(() => {
      expect(fetchCareDays).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('today-carelog-sheet')).not.toBeOnTheScreen();
    expect(screen.queryByText(t('today.carelog.sheet.nobody'))).not.toBeOnTheScreen();
  });
});

const entry = (n: number, more: Partial<OwnCareMedication> = {}): OwnCareMedication => ({
  id: `med-${String(n)}`, name: n === 1 ? 'Losartán' : 'Metformina', doseText: n === 1 ? '50 mg' : '850 mg', sinceMonth: '2024-03', retiredOn: null, authorLabel: null, ...more,
});
const noted = (more: Partial<OwnCareDose> = {}): OwnCareDose => ({ medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'morning', status: 'given', authorLabel: 'My daughter', ...more });
const doseLine = (date: string, part: 'morning' | 'afternoon' | 'evening' | 'night', name: string, status: 'given' | 'not_given' | 'refused'): string =>
  t('care.med.dose.line', { date, part: t(`care.part.${part}`), name, answer: t(`care.dose.${status}`) });

describe('the medications on the care record', () => {
  test('lists what was noted in the window, newest day first, with the medicine, the part of the day, the answer and who noted it', async () => {
    answers([]);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2, { retiredOn: '2026-12-09' })] });
    jest.mocked(fetchCareDoses).mockResolvedValue({
      ok: true,
      value: [noted({ dayPart: 'night' }), noted({ medicationId: 'med-2', status: 'refused', authorLabel: 'My son' }), noted({ localDate: '2026-12-09', dayPart: 'evening', status: 'not_given' }), noted()],
    });
    await render(<CareLog />, { wrapper: followed });
    const rows = await screen.findAllByTestId('care-log-dose');
    expect(fetchCareDoses).toHaveBeenCalledWith('2026-09-12');
    expect(rows.map((row) => row).length).toBe(4);
    // Within a day: by the part of the day, then by name.
    expect(rows[0]).toHaveTextContent(doseLine('Dec 10', 'morning', 'Losartán', 'given'), { exact: false });
    expect(rows[1]).toHaveTextContent(doseLine('Dec 10', 'morning', 'Metformina', 'refused'), { exact: false });
    expect(rows[1]).toHaveTextContent(/My son/);
    expect(rows[2]).toHaveTextContent(doseLine('Dec 10', 'night', 'Losartán', 'given'), { exact: false });
    expect(rows[3]).toHaveTextContent(doseLine('Dec 9', 'evening', 'Losartán', 'not_given'), { exact: false });
    expect(rows[3]).toHaveTextContent(/My daughter/);
    expect(screen.getAllByTestId('care-log-dose-remove')).toHaveLength(4);
    expect(screen.queryByText(t('care.med.dose.none'))).not.toBeOnTheScreen();
  });

  test('with nothing noted it says so, and the list opens from there', async () => {
    answers([]);
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByText(t('care.med.dose.none'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('care-meds-open'));
    expect(router.push).toHaveBeenCalledWith('/care-medications');
  });

  test('deleting an answer asks first, removes that one and reads the record again', async () => {
    answers([]);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1)] });
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [noted(), noted({ localDate: '2026-11-01', dayPart: 'evening' })] });
    await render(<CareLog />, { wrapper: followed });
    const removes = await screen.findAllByTestId('care-log-dose-remove');
    await fireEvent.press(removes[1] as (typeof removes)[number]);
    expect(screen.getByText(t('care.med.dose.remove.confirm'))).toBeOnTheScreen();
    expect(removeCareDose).not.toHaveBeenCalled();
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [noted()] });
    await fireEvent.press(screen.getByTestId('care-log-dose-remove-confirm'));
    await waitFor(() => {
      expect(screen.getAllByTestId('care-log-dose')).toHaveLength(1);
    });
    // An answer of any age: this one is weeks old.
    expect(removeCareDose).toHaveBeenCalledWith({ medicationId: 'med-1', localDate: '2026-11-01', dayPart: 'evening' });
  });

  test('an answer a contact removed a moment ago is not called a failure, and one that could not be sent is', async () => {
    answers([]);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1)] });
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [noted()] });
    jest.mocked(removeCareDose).mockResolvedValueOnce({ ok: false, kind: 'network' }).mockResolvedValueOnce({ ok: true, value: false });
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-log-dose-remove'));
    await fireEvent.press(screen.getByTestId('care-log-dose-remove-confirm'));
    expect(await screen.findByText(t('care.log.remove.error'))).toBeOnTheScreen();
    expect(screen.getByTestId('care-log-dose')).toBeOnTheScreen();
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [] });
    await fireEvent.press(screen.getByTestId('care-log-dose-remove-confirm'));
    expect(await screen.findByText(t('care.med.dose.none'))).toBeOnTheScreen();
    expect(screen.queryByText(t('care.log.remove.error'))).not.toBeOnTheScreen();
  });

  test('past thirty answers the rest come thirty at a time', async () => {
    answers([]);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1)] });
    const parts = ['morning', 'afternoon', 'evening', 'night'];
    jest.mocked(fetchCareDoses).mockResolvedValue({
      ok: true,
      value: Array.from({ length: 61 }, (_, index) => noted({ localDate: `2026-11-${String(Math.floor(index / 4) + 1).padStart(2, '0')}`, dayPart: parts[index % 4] ?? 'morning' })),
    });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findAllByTestId('care-log-dose')).toHaveLength(30);
    await fireEvent.press(screen.getByTestId('care-log-dose-more'));
    expect(screen.getAllByTestId('care-log-dose')).toHaveLength(60);
    await fireEvent.press(screen.getByTestId('care-log-dose-more'));
    expect(screen.getAllByTestId('care-log-dose')).toHaveLength(61);
    expect(screen.queryByTestId('care-log-dose-more')).not.toBeOnTheScreen();
  });

  test('offline it shows what was saved on this phone, and offers no delete', async () => {
    writeCachedCareLog(USER, []);
    writeCachedCareMedications(USER, [entry(1)]);
    writeCachedCareDoses(USER, [noted()]);
    answers([]);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<CareLog />, { wrapper: followed });
    expect(await screen.findByTestId('care-log-dose')).toBeOnTheScreen();
    expect(await screen.findByText(t('care.log.offline'))).toBeOnTheScreen();
    expect(screen.queryByTestId('care-log-dose-remove')).not.toBeOnTheScreen();
  });
});

describe('the medication list', () => {
  const NEW_ID = '30000000-0000-4000-8000-000000000001';
  const open = (): Promise<unknown> => render(<CareMedications />, { wrapper: followed });
  const type = async (id: string, text: string): Promise<void> => {
    await fireEvent.changeText(screen.getByTestId(id), text);
  };

  test('shows the entries by name with what is written for each, and the retired ones apart with the day they were retired', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2, { doseText: null, sinceMonth: null, retiredOn: '2026-12-05' })] });
    await open();
    const rows = await screen.findAllByTestId('care-meds-entry');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(`Losartán · 50 mg · ${t('care.med.since', { month: 'Mar 2024' })}`, { exact: false });
    expect(rows[1]).toHaveTextContent(`Metformina · ${t('care.med.retired_on', { date: 'Dec 5' })}`, { exact: false });
    expect(screen.getByRole('header', { name: t('care.med.retired.title') })).toBeOnTheScreen();
    expect([screen.getAllByTestId('med-retire').length, screen.getAllByTestId('med-restore').length, screen.getAllByTestId('med-remove').length]).toEqual([1, 1, 2]);
    expect(screen.queryByText(t('care.med.list.none'))).not.toBeOnTheScreen();
  });

  test('Add needs a name, runs the name and the dose text through the red-flag check, and saves an entry under an id made here', async () => {
    await open();
    expect(await screen.findByText(t('care.med.list.none'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('med-add'));
    // "This one" is an entry: the line about a changed dose waits for an edit.
    expect(screen.queryByText(t('care.med.changed'))).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(screen.getByText(t('care.med.name.error'))).toBeOnTheScreen();
    expect(saveCareMedication).not.toHaveBeenCalled();

    await type('med-name', '  Losartán ');
    // The person's own red flag, in another language than the app's: checked like every free text they enter.
    await type('med-dose-text', 'não quero mais viver');
    await type('med-since-month', '3');
    await type('med-since-year', '2024');
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1)] });
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenCalledWith({ id: NEW_ID, name: 'Losartán', doseText: 'não quero mais viver', sinceMonth: '2024-03' });
    });
    expect(showUrgentCare).toHaveBeenCalledTimes(1);
    // Saved: the list is read again and the form is gone.
    expect(await screen.findByTestId('care-meds-entry')).toBeOnTheScreen();
    expect(screen.queryByTestId('med-name')).not.toBeOnTheScreen();
  });

  test('with no dose text and no month it sends neither, and a save that fails keeps what was typed and its id for the retry', async () => {
    jest.mocked(saveCareMedication).mockResolvedValueOnce({ ok: false, kind: 'network' });
    await open();
    await fireEvent.press(await screen.findByTestId('med-add'));
    await type('med-name', 'Losartán');
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(await screen.findByText(t('care.med.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('med-name')).toHaveProp('value', 'Losartán');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenCalledTimes(2);
    });
    const sent = jest.mocked(saveCareMedication).mock.calls.map(([draft]) => draft);
    expect(sent).toEqual([{ id: NEW_ID, name: 'Losartán', doseText: null, sinceMonth: null }, { id: NEW_ID, name: 'Losartán', doseText: null, sinceMonth: null }]);
  });

  test('a full list says so and keeps the form', async () => {
    jest.mocked(saveCareMedication).mockResolvedValue({ ok: true, value: 'full' });
    await open();
    await fireEvent.press(await screen.findByTestId('med-add'));
    await type('med-name', 'Losartán');
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(await screen.findByTestId('med-full')).toHaveTextContent(t('care.med.full', { max: 30 }), { exact: false });
    expect(screen.getByTestId('med-name')).toBeOnTheScreen();
  });

  test.each([
    ['a thirteenth month', '13', '2024'],
    ['a month with no year', '3', ''],
    ['a year with no month', '', '2024'],
    ['a month after this one', '1', '2027'],
    ['a year that is not one', '3', '24'],
    ['a year before 1900', '3', '0202'],
  ])('"since" refuses %s and sends nothing', async (_name, month, year) => {
    await open();
    await fireEvent.press(await screen.findByTestId('med-add'));
    await type('med-name', 'Losartán');
    await type('med-since-month', month);
    await type('med-since-year', year);
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(screen.getByText(t('care.med.since.error'))).toBeOnTheScreen();
    expect(saveCareMedication).not.toHaveBeenCalled();
  });

  test('"since" takes this very month', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('med-add'));
    await type('med-name', 'Losartán');
    await type('med-since-month', '12');
    await type('med-since-year', '2026');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenCalledWith(expect.objectContaining({ sinceMonth: '2026-12' }));
    });
  });

  test('editing keeps the entry\'s id and says nothing about retired, so a form opened before someone retired it does not put it back; Retire and the way back say it', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2, { retiredOn: '2026-12-05' })] });
    await open();
    await fireEvent.press(await screen.findByTestId('med-edit'));
    expect(screen.getByTestId('med-name')).toHaveProp('value', 'Losartán');
    expect(screen.getByText(t('care.med.changed'))).toBeOnTheScreen();
    expect([screen.getByTestId('med-since-month').props.value, screen.getByTestId('med-since-year').props.value]).toEqual(['3', '2024']);
    await type('med-dose-text', '100 mg');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenLastCalledWith({ id: 'med-1', name: 'Losartán', doseText: '100 mg', sinceMonth: '2024-03' });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('med-name')).not.toBeOnTheScreen();
    });

    await fireEvent.press(screen.getByTestId('med-retire'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenLastCalledWith({ id: 'med-1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retired: true });
    });
    await fireEvent.press(screen.getByTestId('med-restore'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenLastCalledWith({ id: 'med-2', name: 'Metformina', doseText: '850 mg', sinceMonth: '2024-03', retired: false });
    });
    // Each change reads the list again.
    expect(jest.mocked(fetchCareMedications).mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  test('the person sees who saved an entry last, by the label they gave, and the year of a retirement from another year', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1, { authorLabel: 'My daughter' }), entry(2, { retiredOn: '2025-12-05' })] });
    await open();
    const rows = await screen.findAllByTestId('care-meds-entry');
    expect(rows[0]).toHaveTextContent(/My daughter/);
    expect(rows[1]).not.toHaveTextContent(/My daughter/);
    expect(rows[1]).toHaveTextContent(t('care.med.retired_on', { date: 'Dec 5, 2025' }), { exact: false });
  });

  test('a tab or a line break pasted into the name is saved as a space: an entry is one line', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('med-add'));
    await type('med-name', 'Losar\ttán\n');
    await type('med-dose-text', '50 mg\nat night');
    await fireEvent.press(screen.getByTestId('med-save'));
    await waitFor(() => {
      expect(saveCareMedication).toHaveBeenCalledWith(expect.objectContaining({ name: 'Losar tán', doseText: '50 mg at night' }));
    });
  });

  test('an entry being edited that is gone at the next read closes its form: saving it would bring it back empty', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2)] });
    await open();
    await fireEvent.press((await screen.findAllByTestId('med-edit'))[0] as ReturnType<typeof screen.getAllByTestId>[number]);
    expect(screen.getByTestId('med-name')).toBeOnTheScreen();
    // The first entry was deleted from another phone; retiring the second reads the list again, without it.
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(2)] });
    await fireEvent.press(screen.getAllByTestId('med-retire')[1] as ReturnType<typeof screen.getAllByTestId>[number]);
    await waitFor(() => {
      expect(screen.queryByTestId('med-name')).not.toBeOnTheScreen();
    });
    expect(screen.getByTestId('med-add')).toBeOnTheScreen();
  });

  test('putting an entry back onto a full list says the list is full', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(2, { retiredOn: '2026-12-05' })] });
    jest.mocked(saveCareMedication).mockResolvedValue({ ok: true, value: 'full' });
    await open();
    await fireEvent.press(await screen.findByTestId('med-restore'));
    expect(await screen.findByTestId('med-full')).toBeOnTheScreen();
  });

  test('Delete asks first, says what goes with the entry, and deletes it', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2)] });
    await open();
    const removes = await screen.findAllByTestId('med-remove');
    await fireEvent.press(removes[0] as (typeof removes)[number]);
    expect(screen.getByText(t('care.med.remove.confirm', { name: 'Losartán' }))).toBeOnTheScreen();
    expect(removeCareMedication).not.toHaveBeenCalled();
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(2)] });
    await fireEvent.press(screen.getByTestId('med-remove-confirm'));
    await waitFor(() => {
      expect(screen.getAllByTestId('care-meds-entry')).toHaveLength(1);
    });
    expect(removeCareMedication).toHaveBeenCalledWith('med-1');
  });

  test('offline it shows the list saved on this phone with every control off', async () => {
    writeCachedCareMedications(USER, [entry(1), entry(2, { retiredOn: '2026-12-05' })]);
    writeCachedCareDoses(USER, []);
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    expect(await screen.findAllByTestId('care-meds-entry')).toHaveLength(2);
    expect(await screen.findByText(t('care.log.offline'))).toBeOnTheScreen();
    for (const id of ['med-add', 'med-edit', 'med-retire', 'med-restore', 'med-remove']) expect({ id, shown: screen.queryByTestId(id) !== null }).toEqual({ id, shown: false });
  });

  test('with no copy and no connection it says it could not load; Back leaves the screen', async () => {
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    expect(await screen.findByText(t('care.log.error'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('care-meds-back'));
    expect(router.back).toHaveBeenCalled();
  });

  test('someone who does not follow the care record gets nothing from the route', async () => {
    const view = await render(<CareMedications />, { wrapper: ({ children }: { children: React.ReactNode }) => <ConditionProvider pack={migraine}>{children}</ConditionProvider> });
    expect(view.toJSON()).toBeNull();
    expect(fetchCareMedications).not.toHaveBeenCalled();
  });
});

describe('the care summary', () => {
  const open = (): Promise<unknown> => render(<CareSummary />, { wrapper: followed });
  const joined = (...parts: string[]): string => parts.join(' · ');
  /** Today is 2026-12-10, so thirty days start on 11 November; one row of each kind is from early October. */
  function fill(): void {
    answers([
      ...FIVE,
      moment(6, { localDate: '2026-12-01', dayPart: 'night', kinds: ['anger'], distress: 3, before: ['nothing_noticed'], helped: ['music'] }),
      moment(7, { localDate: '2026-10-01' }),
    ]);
    jest.mocked(fetchCareDays).mockResolvedValue({
      ok: true,
      value: [sheet('2026-12-10'), sheet('2026-12-09', { sleep: 'hardly_slept', ate: null, drank: 'well', pain: true, hitHead: true }), sheet('2026-10-02')],
    });
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [entry(1), entry(2, { doseText: null, sinceMonth: null, retiredOn: '2026-12-05' })] });
    jest.mocked(fetchCareDoses).mockResolvedValue({
      ok: true,
      value: [
        noted(),
        noted({ dayPart: 'night' }),
        noted({ localDate: '2026-12-09', status: 'refused' }),
        noted({ medicationId: 'med-2', localDate: '2026-12-01', status: 'not_given' }),
        noted({ localDate: '2026-10-03' }),
      ],
    });
  }
  const doseCounts = (given: number, notGiven: number, refused: number): string =>
    joined(`${t('care.dose.given')} ${String(given)}`, `${t('care.dose.not_given')} ${String(notGiven)}`, `${t('care.dose.refused')} ${String(refused)}`);

  test('shows the last thirty days: the period, who wrote it and that it is no diagnosis, every count of the three parts, and the day it was made', async () => {
    fill();
    await open();
    expect(await screen.findByRole('header', { name: t('care.summary.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.period', { from: 'Nov 11', to: 'Dec 10, 2026' }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.wrote'))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-period-30')).toBeChecked();
    expect(screen.getByTestId('summary-period-90')).not.toBeChecked();

    expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 6 }));
    expect(screen.getByText(joined(`${t('care.kind.restlessness')} 5`, `${t('care.kind.anger')} 1`))).toBeOnTheScreen();
    expect(screen.getByText(joined(`${t('care.part.evening')} 5`, `${t('care.part.night')} 1`))).toBeOnTheScreen();
    // "Nothing I noticed" is an answer, never a line.
    expect(screen.getByText(t('care.summary.before', { list: `${t('care.before.tired')} 5` }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.helped', { list: joined(`${t('care.helped.calm_voice')} 5`, `${t('care.helped.music')} 1`) }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.distress', { count: 1, total: 6 }))).toBeOnTheScreen();

    expect(screen.getByTestId('summary-days-written')).toHaveTextContent(t('care.summary.sheet', { count: 2, days: 30 }));
    expect(screen.getByText(t('care.sheet.sleep', { answer: joined(`${t('care.sleep.well')} 1`, `${t('care.sleep.woke_often')} 0`, `${t('care.sleep.hardly_slept')} 1`) }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.sheet.ate', { answer: joined(`${t('care.intake.well')} 0`, `${t('care.intake.little')} 1`, `${t('care.intake.almost_nothing')} 0`) }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.sheet.drank', { answer: joined(`${t('care.intake.well')} 1`, `${t('care.intake.little')} 0`, `${t('care.intake.almost_nothing')} 0`) }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.pain', { yes: 1, no: 1 }))).toBeOnTheScreen();
    expect(screen.getByText(t('care.summary.fell', { yes: 2, no: 0, head: 1 }))).toBeOnTheScreen();

    const rows = screen.getAllByTestId('summary-med-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(joined('Losartán', '50 mg', t('care.med.since', { month: 'Mar 2024' })), { exact: false });
    expect(rows[0]).toHaveTextContent(doseCounts(2, 0, 1), { exact: false });
    expect(rows[1]).toHaveTextContent(joined('Metformina', t('care.med.retired_on', { date: 'Dec 5' })), { exact: false });
    expect(rows[1]).toHaveTextContent(doseCounts(0, 1, 0), { exact: false });

    expect(screen.getByText(t('care.summary.made', { date: 'Dec 10, 2026' }))).toBeOnTheScreen();
    for (const part of ['moments', 'sheet', 'medications']) expect(screen.queryByTestId(`summary-empty-${part}`)).not.toBeOnTheScreen();
    // Counts and the labels of a catalog: no author, no note, no percentage.
    expect(screen.getByTestId('care-summary')).not.toHaveTextContent(/My daughter|%/);
  });

  test('ninety days count again from what was already read, with no new read', async () => {
    fill();
    await open();
    await screen.findByTestId('summary-moments-total');
    const reads = [fetchCareLog, fetchCareDays, fetchCareMedications, fetchCareDoses].map((read) => jest.mocked(read).mock.calls.length);
    await fireEvent.press(screen.getByTestId('summary-period-90'));
    expect(screen.getByTestId('summary-period-90')).toBeChecked();
    expect(screen.getByText(t('care.summary.period', { from: 'Sep 12', to: 'Dec 10, 2026' }))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 7 }));
    expect(screen.getByTestId('summary-days-written')).toHaveTextContent(t('care.summary.sheet', { count: 3, days: 90 }));
    expect(screen.getAllByTestId('summary-med-row')[0]).toHaveTextContent(doseCounts(3, 0, 1), { exact: false });
    expect([fetchCareLog, fetchCareDays, fetchCareMedications, fetchCareDoses].map((read) => jest.mocked(read).mock.calls.length)).toEqual(reads);
    // The window read is the one the care record reads: the longest period fits in it.
    expect(fetchCareLog).toHaveBeenCalledWith('2026-09-12');
    expect(fetchCareDoses).toHaveBeenCalledWith('2026-09-12');
  });

  test('a part with nothing in the period says so in one line, and the others still show', async () => {
    answers([]);
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [sheet('2026-12-10')] });
    await open();
    expect(await screen.findByTestId('summary-empty-moments')).toHaveTextContent(t('care.summary.moments.none'));
    expect(screen.getByTestId('summary-empty-medications')).toHaveTextContent(t('care.summary.med.none'));
    expect(screen.queryByTestId('summary-empty-sheet')).not.toBeOnTheScreen();
    expect(screen.getByTestId('summary-days-written')).toHaveTextContent(t('care.summary.sheet', { count: 1, days: 30 }));
    expect(screen.queryByText(t('care.summary.distress', { count: 0, total: 0 }))).not.toBeOnTheScreen();
  });

  test('with nothing at all each part says so', async () => {
    answers([]);
    await open();
    for (const part of ['moments', 'sheet', 'medications']) expect(await screen.findByTestId(`summary-empty-${part}`)).toBeOnTheScreen();
  });

  test('offline it shows the copy on this phone, and says so', async () => {
    writeCachedCareLog(USER, FIVE);
    writeCachedCareDays(USER, [sheet('2026-12-10')]);
    writeCachedCareMedications(USER, [entry(1)]);
    writeCachedCareDoses(USER, [noted()]);
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareDays).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareMedications).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchCareDoses).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    expect(await screen.findByText(t('care.log.offline'))).toBeOnTheScreen();
    expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 5 }));
    expect(screen.getByTestId('summary-med-row')).toHaveTextContent(doseCounts(1, 0, 0), { exact: false });
  });

  test('with no copy and no connection it says it could not load, and shows no page; Back leaves the screen', async () => {
    jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await open();
    expect(await screen.findByText(t('care.log.error'))).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-moments-total')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('care-summary-back'));
    expect(router.back).toHaveBeenCalled();
  });

  describe('as a file', () => {
    const FILE = 'nimbo-summary-2026-12-10.pdf';
    const printedHtml = (): string => (jest.mocked(Print.printToFileAsync).mock.calls[0]?.[0] as { html: string }).html;

    beforeEach(() => {
      resetFiles();
      jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
      jest.mocked(Sharing.shareAsync).mockResolvedValue(undefined);
      // Android keeps the file after the share sheet answers; the iPhone's case has its own test.
      jest.replaceProperty(Platform, 'OS', 'android');
    });
    afterEach(() => {
      jest.restoreAllMocks();
    });

    test('back in the app, Share waits for the new read: until it lands the page is the earlier one, under a later date', async () => {
      fill();
      await open();
      await waitFor(() => {
        expect(screen.getByTestId('summary-share')).toBeEnabled();
      });
      const landing: (() => void)[] = [];
      const hang = <T,>(value: T) => (): Promise<T> =>
        new Promise((resolve) => {
          landing.push(() => {
            resolve(value);
          });
        });
      jest.mocked(fetchCareLog).mockImplementation(hang({ ok: true, value: FIVE }));
      jest.mocked(fetchCareDays).mockImplementation(hang({ ok: true, value: [] }));
      jest.mocked(fetchCareMedications).mockImplementation(hang({ ok: true, value: [] }));
      jest.mocked(fetchCareDoses).mockImplementation(hang({ ok: true, value: [] }));
      await act(async () => {
        for (const resume of mockResume) resume('foreground');
        await Promise.resolve();
      });
      expect(landing).toHaveLength(4);
      expect(screen.getByTestId('summary-share')).toBeDisabled();
      await fireEvent.press(screen.getByTestId('summary-share'));
      expect(Print.printToFileAsync).not.toHaveBeenCalled();
      // Not the line about the copy on this phone: nothing failed.
      expect(screen.queryByTestId('summary-offline')).not.toBeOnTheScreen();

      await act(async () => {
        for (const land of landing) land();
        await Promise.resolve();
      });
      await waitFor(() => {
        expect(screen.getByTestId('summary-share')).toBeEnabled();
      });
      expect(screen.getByTestId('summary-moments-total')).toHaveTextContent(t('care.summary.moments', { count: 5 }));
    });

    test('on an iPhone the file goes when the share sheet closes', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      fill();
      await open();
      await fireEvent.press(await screen.findByTestId('summary-share'));
      await waitFor(() => {
        expect(Sharing.shareAsync).toHaveBeenCalledWith(`${Paths.cache.uri}${FILE}`, expect.anything());
      });
      await waitFor(() => {
        expect(cacheFiles()).toEqual([]);
      });
      expect(screen.queryByText(t('care.summary.share.failed'))).not.toBeOnTheScreen();
    });

    test('Share makes a PDF of the page that is shown, from this visit\'s read, and opens the share sheet', async () => {
      fill();
      await open();
      await fireEvent.press(await screen.findByTestId('summary-period-90'));
      expect(screen.getByText(t('care.summary.share.note'))).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('summary-share'));
      await waitFor(() => {
        expect(Sharing.shareAsync).toHaveBeenCalledWith(`${Paths.cache.uri}${FILE}`, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: t('care.summary.title') });
      });
      // The ninety days on screen, not the default thirty.
      expect(printedHtml()).toContain(t('care.summary.period', { from: 'Sep 12', to: 'Dec 10, 2026' }));
      expect(printedHtml()).toContain(t('care.summary.moments', { count: 7 }));
      expect(printedHtml()).toContain('Losartán · 50 mg');
      expect(printedHtml()).not.toContain('My daughter');
      expect(cacheFiles()).toEqual([FILE]);
      expect(screen.queryByText(t('care.summary.share.failed'))).not.toBeOnTheScreen();
    });

    test('a second tap while the file is being made makes no second file', async () => {
      fill();
      let release: () => void = () => undefined;
      jest.mocked(Sharing.shareAsync).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      await open();
      await fireEvent.press(await screen.findByTestId('summary-share'));
      await fireEvent.press(screen.getByTestId('summary-share'));
      await waitFor(() => {
        expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
      });
      await act(async () => {
        release();
        await Promise.resolve();
      });
      expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
    });

    test('with nothing in the period there is no Share', async () => {
      answers([]);
      await open();
      expect(await screen.findByTestId('summary-empty-moments')).toBeOnTheScreen();
      expect(screen.queryByTestId('summary-share')).not.toBeOnTheScreen();
      // Ninety days of nothing either.
      await fireEvent.press(screen.getByTestId('summary-period-90'));
      expect(screen.queryByTestId('summary-share')).not.toBeOnTheScreen();
    });

    test('from the copy on this phone Share is off, with a line that says why: a page made days after the last read would show them as not written', async () => {
      writeCachedCareLog(USER, FIVE);
      writeCachedCareDays(USER, [sheet('2026-12-10')]);
      writeCachedCareMedications(USER, [entry(1)]);
      writeCachedCareDoses(USER, [noted()]);
      jest.mocked(fetchCareLog).mockResolvedValue({ ok: false, kind: 'network' });
      jest.mocked(fetchCareDays).mockResolvedValue({ ok: false, kind: 'network' });
      jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
      await open();
      expect(await screen.findByTestId('summary-offline')).toHaveTextContent(t('care.summary.share.offline'));
      expect(screen.getByTestId('summary-share')).toBeDisabled();
      await fireEvent.press(screen.getByTestId('summary-share'));
      expect(Print.printToFileAsync).not.toHaveBeenCalled();
      expect(cacheFiles()).toEqual([]);
    });

    test('one read of the two failing is enough to keep Share off', async () => {
      fill();
      writeCachedCareMedications(USER, [entry(1)]);
      writeCachedCareDoses(USER, [noted()]);
      jest.mocked(fetchCareDoses).mockResolvedValue({ ok: false, kind: 'network' });
      await open();
      expect(await screen.findByTestId('summary-offline')).toBeOnTheScreen();
      expect(screen.getByTestId('summary-share')).toBeDisabled();
    });

    test('a file that could not be made says so, and leaves none', async () => {
      fill();
      jest.mocked(Print.printToFileAsync).mockRejectedValueOnce(new Error('no printer'));
      await open();
      await fireEvent.press(await screen.findByTestId('summary-share'));
      expect(await screen.findByText(t('care.summary.share.failed'))).toBeOnTheScreen();
      expect(cacheFiles()).toEqual([]);
      // The next try works and takes the message away.
      await fireEvent.press(screen.getByTestId('summary-share'));
      await waitFor(() => {
        expect(cacheFiles()).toEqual([FILE]);
      });
      expect(screen.queryByText(t('care.summary.share.failed'))).not.toBeOnTheScreen();
    });

    test('a phone that cannot share says so', async () => {
      fill();
      jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
      await open();
      await fireEvent.press(await screen.findByTestId('summary-share'));
      expect(await screen.findByText(t('care.summary.share.unavailable'))).toBeOnTheScreen();
      expect(cacheFiles()).toEqual([]);
    });

    test('opening the summary removes the file an earlier visit left', async () => {
      await new File(Paths.cache, 'nimbo-summary-2026-12-01.pdf').write('pdf');
      await new File(Paths.cache, 'nimbo-data-2026-12-01.json').write('{}');
      fill();
      await open();
      await screen.findByTestId('summary-share');
      expect(cacheFiles()).toEqual(['nimbo-data-2026-12-01.json']);
    });

    test('an account that left while the file was being made keeps none', async () => {
      fill();
      await open();
      jest.mocked(Sharing.shareAsync).mockImplementationOnce(() => {
        setAuth({ status: 'signedOut', userId: null });
        return Promise.resolve();
      });
      await fireEvent.press(await screen.findByTestId('summary-share'));
      await waitFor(() => {
        expect(Sharing.shareAsync).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(cacheFiles()).toEqual([]);
      });
    });
  });

  test('it opens from the care record', async () => {
    answers([]);
    await render(<CareLog />, { wrapper: followed });
    await fireEvent.press(await screen.findByTestId('care-summary-open'));
    expect(router.push).toHaveBeenCalledWith('/care-summary');
  });

  test('someone who does not follow the care record gets nothing from the route', async () => {
    const view = await render(<CareSummary />, { wrapper: ({ children }: { children: React.ReactNode }) => <ConditionProvider pack={migraine}>{children}</ConditionProvider> });
    expect(view.toJSON()).toBeNull();
    expect(fetchCareLog).not.toHaveBeenCalled();
  });
});

// A record, never advice: nothing about a medicine or a sheet says when, how much, or how well.
test.each(Object.entries({ en, es, pt }))('%s: the care record never says a dose is due or late, never says should or must, and never grades', (_locale, catalog) => {
  const banned = /\b(due|overdue|late|should|must|better|improv\w*|adherence|compliance|atrasad\w*|vencid\w*|deber\w*|debes?|mejor\w*|adherencia|cumplimiento|deve\w*|melhor\w*|adesão|aderência|cumprimento)\b/i;
  const lines = Object.entries(catalog).filter(([key]) => /^(care\.|today\.carelog\.|contacts\.role\.)/.test(key) && !/^care\.sign\./.test(key));
  for (const [key, text] of lines) expect({ key, banned: banned.test(text) }).toEqual({ key, banned: false });
});

// What a person reads about the care log is counts and plain words: no cause, no prediction, no trend, no percentage.
test.each(Object.entries({ en, es, pt }))('%s: the care log never speaks of causes, risk, prediction or getting worse, and shows no percentage', (_locale, catalog) => {
  const banned = /\b(causes?|caused|risk|likely|predict\w*|worse|worsen\w*|progress\w*|causa|causas|riesgo|probable|predice|predecir|peor|empeor\w*|progres\w*|risco|provável|prevê|prever|pior|piora\w*)\b/i;
  const lines = Object.entries(catalog).filter(([key]) => /^(care\.|today\.carelog\.|contacts\.role\.)/.test(key) && !/^care\.sign\./.test(key));
  expect(lines.length).toBeGreaterThanOrEqual(70);
  for (const [key, text] of lines) {
    expect({ key, banned: banned.test(text) }).toEqual({ key, banned: false });
    expect({ key, percent: text.includes('%') }).toEqual({ key, percent: false });
  }
});
