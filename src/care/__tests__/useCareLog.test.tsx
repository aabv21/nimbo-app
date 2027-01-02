// The hook behind the person's care log: the moments and the sheets together, and who can write what.
import { renderHook, waitFor } from '@testing-library/react-native';

import { fetchContacts } from '../../contacts/contactsRepository';
import type { Contact } from '../../contacts/contactsRepository';
import { kvRemove } from '../../lib/kv';
import { fetchCareDays, readCachedCareDays, writeCachedCareDays } from '../careDailyRepository';
import type { OwnCareDay } from '../careDailyRepository';
import { fetchCareLog } from '../careLogRepository';
import { useCareLog } from '../useCareLog';

jest.mock('../../auth/currentUser', () => ({ currentUserId: () => 'user-1' }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('../careLogRepository', () => ({ ...jest.requireActual<typeof import('../careLogRepository')>('../careLogRepository'), fetchCareLog: jest.fn() }));
jest.mock('../careDailyRepository', () => ({ ...jest.requireActual<typeof import('../careDailyRepository')>('../careDailyRepository'), fetchCareDays: jest.fn() }));
jest.mock('../../contacts/contactsRepository', () => ({
  ...jest.requireActual<typeof import('../../contacts/contactsRepository')>('../../contacts/contactsRepository'),
  fetchContacts: jest.fn(),
}));

const USER = 'user-1';
const DAY: OwnCareDay = { localDate: '2026-12-10', authorLabel: 'Ana', sleep: 'well', ate: null, drank: null, pain: null, fell: null, hitHead: null };
const contact = (covers: Contact['covers'], more: Partial<Contact> = {}): Contact => ({
  id: 'c1', label: 'Ana', status: 'active', codeExpiresAt: '2026-12-01T00:00:00Z', acceptedAt: '2026-12-01T10:00:00Z', lastViewedAt: null, role: 'writer', current: covers.daily, covers, ...more,
});

beforeEach(() => {
  jest.clearAllMocks();
  kvRemove(`carelog.${USER}`);
  kvRemove(`careday.${USER}`);
  jest.mocked(fetchCareLog).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(fetchCareDays).mockResolvedValue({ ok: true, value: [DAY] });
});

test('a writer on the text from before the daily sheet counts for moments and not for the sheet', async () => {
  jest.mocked(fetchContacts).mockResolvedValue({ ok: true, value: [contact({ moments: true, daily: false })] });
  const { result } = await renderHook(() => useCareLog(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.live).toBe(true); });
  expect([result.current.writers, result.current.dailyWriters]).toEqual([1, 0]);
});

test('a writer on the new text counts for both; a viewer and an invitation for neither', async () => {
  jest.mocked(fetchContacts).mockResolvedValue({
    ok: true,
    value: [contact({ moments: true, daily: true }), contact({ moments: true, daily: true }, { id: 'c2', role: 'viewer' }), contact({ moments: true, daily: true }, { id: 'c3', status: 'invited' })],
  });
  const { result } = await renderHook(() => useCareLog(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.live).toBe(true); });
  expect([result.current.writers, result.current.dailyWriters]).toEqual([1, 1]);
});

test('the sheets are read from the same first day as the moments, shown live and kept for an offline view', async () => {
  jest.mocked(fetchContacts).mockResolvedValue({ ok: true, value: [] });
  const { result } = await renderHook(() => useCareLog(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.days).toEqual([DAY]); });
  expect(fetchCareDays).toHaveBeenCalledWith('2026-09-12');
  expect(fetchCareLog).toHaveBeenCalledWith('2026-09-12');
  await waitFor(() => { expect(readCachedCareDays(USER)).toEqual([DAY]); });
});

test('when a read fails the copy on this phone stays, nothing is live, and who can write is not guessed', async () => {
  writeCachedCareDays(USER, [DAY]);
  jest.mocked(fetchCareDays).mockResolvedValue({ ok: false, kind: 'network' });
  jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
  const { result } = await renderHook(() => useCareLog(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.readError).toBe('network'); });
  expect(result.current).toMatchObject({ days: [DAY], live: false, writers: null, dailyWriters: null });
});
