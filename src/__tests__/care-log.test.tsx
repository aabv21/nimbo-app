// The person's own care log: what their trusted contacts wrote, what repeats, removing an entry, the offline copy, and
// its card on Today.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import CareLog from '../app/care-log';
import { fetchCareDays, removeCareDay, writeCachedCareDays } from '../care/careDailyRepository';
import type { OwnCareDay } from '../care/careDailyRepository';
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
import { resetAuth } from '../test/authMock';
import { careRecord } from '../test/conditionFixture';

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
jest.mock('../care/careLogRepository', () => ({
  ...jest.requireActual<typeof import('../care/careLogRepository')>('../care/careLogRepository'),
  fetchCareLog: jest.fn(),
}));
jest.mock('../care/careDailyRepository', () => ({
  ...jest.requireActual<typeof import('../care/careDailyRepository')>('../care/careDailyRepository'),
  fetchCareDays: jest.fn(),
  removeCareDay: jest.fn(),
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
