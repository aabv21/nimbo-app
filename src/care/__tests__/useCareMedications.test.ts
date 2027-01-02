// The hook behind the person's medication list and what was noted for it: the copy on this phone first, then the server's.
import { renderHook, waitFor } from '@testing-library/react-native';

import { kvRemove } from '../../lib/kv';
import { fetchCareDoses, fetchCareMedications, readCachedCareDoses, readCachedCareMedications, writeCachedCareDoses, writeCachedCareMedications } from '../careDailyRepository';
import type { OwnCareDose, OwnCareMedication } from '../careDailyRepository';
import { useCareMedications } from '../useCareMedications';

const mockUser = { id: 'user-1' };
jest.mock('../../auth/currentUser', () => ({ currentUserId: () => mockUser.id }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('../careDailyRepository', () => ({
  ...jest.requireActual<typeof import('../careDailyRepository')>('../careDailyRepository'),
  fetchCareMedications: jest.fn(),
  fetchCareDoses: jest.fn(),
}));

const USER = 'user-1';
const ENTRY: OwnCareMedication = { id: 'm1', name: 'Losartán', doseText: '50 mg', sinceMonth: null, retiredOn: null, authorLabel: null };
const OLDER: OwnCareMedication = { ...ENTRY, name: 'As it was last week' };
const DOSE: OwnCareDose = { medicationId: 'm1', localDate: '2026-12-10', dayPart: 'morning', status: 'given', authorLabel: 'Ana' };

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.id = USER;
  kvRemove(`caremeds.${USER}`);
  kvRemove(`caredoses.${USER}`);
  jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [ENTRY] });
  jest.mocked(fetchCareDoses).mockResolvedValue({ ok: true, value: [DOSE] });
});

test('the copy on this phone shows at once and is not live; the server\'s answer replaces it and is kept', async () => {
  writeCachedCareMedications(USER, [OLDER]);
  writeCachedCareDoses(USER, []);
  const { result } = await renderHook(() => useCareMedications(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.live).toBe(true); });
  expect(result.current).toMatchObject({ medications: [ENTRY], doses: [DOSE], readError: undefined });
  // The answers come from the window's first day, the same as the moments and the sheets.
  expect(fetchCareDoses).toHaveBeenCalledWith('2026-09-12');
  await waitFor(() => { expect([readCachedCareMedications(USER), readCachedCareDoses(USER)]).toEqual([[ENTRY], [DOSE]]); });
});

test('with neither a copy nor an answer yet there is nothing to show', async () => {
  jest.mocked(fetchCareMedications).mockReturnValue(new Promise(() => undefined));
  const { result } = await renderHook(() => useCareMedications(USER, '2026-12-10', 90));
  expect(result.current).toMatchObject({ medications: null, doses: null, live: false });
});

test('when either read fails the copy stays, nothing is live, and nothing is cached', async () => {
  writeCachedCareMedications(USER, [OLDER]);
  writeCachedCareDoses(USER, []);
  jest.mocked(fetchCareDoses).mockResolvedValue({ ok: false, kind: 'network' });
  const { result } = await renderHook(() => useCareMedications(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.readError).toBe('network'); });
  expect(result.current).toMatchObject({ medications: [OLDER], doses: [], live: false });
  expect(readCachedCareMedications(USER)).toEqual([OLDER]);
});

test('an answer that settles after the account changed is dropped: never shown, never cached', async () => {
  let settle: (value: { ok: true; value: OwnCareMedication[] }) => void = () => undefined;
  jest.mocked(fetchCareMedications).mockReturnValue(new Promise((resolve) => { settle = resolve; }));
  const { result } = await renderHook(() => useCareMedications(USER, '2026-12-10', 90));
  mockUser.id = 'user-2';
  settle({ ok: true, value: [ENTRY] });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(result.current).toMatchObject({ medications: null, live: false });
  expect(readCachedCareMedications(USER)).toBeNull();
});

test('refresh reads again, and only the last read asked for is shown', async () => {
  const { result } = await renderHook(() => useCareMedications(USER, '2026-12-10', 90));
  await waitFor(() => { expect(result.current.live).toBe(true); });
  jest.mocked(fetchCareMedications).mockResolvedValue({ ok: true, value: [] });
  result.current.refresh();
  await waitFor(() => { expect(result.current.medications).toEqual([]); });
  expect(fetchCareMedications).toHaveBeenCalledTimes(2);
});
