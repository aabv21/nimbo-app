import type { Client } from '../../auth/emailAuth';
import { acceptInvite, acceptWriting, endContact, fetchContacts, fetchSharedRecord, fetchSharedWithMe, inviteContact, logMoment, logCareDose, removeMoment, removeSharedCareDay, removeSharedCareDose, saveCareDay, saveSharedCareMedication, setContactRole } from '../contactsRepository';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));

type Answer = { data: unknown; error: { code?: string } | null; status: number };
const ok = (data: unknown): Answer => ({ data, error: null, status: 200 });
const NOW = Date.parse('2026-12-10T12:00:00Z');

/** A client whose `rpc` and `from(...)` chain answer what the test gives, recording the calls. */
function fakeClient(answer: Answer): { client: Client; rpc: jest.Mock; from: jest.Mock; filters: unknown[][] } {
  const filters: unknown[][] = [];
  const chain = {
    select: (...args: unknown[]) => (filters.push(['select', ...args]), chain),
    in: (...args: unknown[]) => (filters.push(['in', ...args]), chain),
    order: (...args: unknown[]) => (filters.push(['order', ...args]), Promise.resolve(answer)),
  };
  const rpc = jest.fn(() => Promise.resolve(answer));
  const from = jest.fn(() => chain);
  return { client: { rpc, from } as unknown as Client, rpc, from, filters };
}

test('the list reads only the columns the owner is granted, and shows live contacts and unexpired invitations', async () => {
  const rows = [
    { id: 'c1', owner_label: 'Ana', status: 'active', code_expires_at: '2026-12-01T00:00:00Z', accepted_at: '2026-12-01T10:00:00Z', last_viewed_at: '2026-12-09T08:00:00Z', role: 'writer', owner_consent_version: '2026-12-27' },
    { id: 'c2', owner_label: 'Luis', status: 'invited', code_expires_at: '2026-12-11T00:00:00Z', accepted_at: null, last_viewed_at: null, role: 'viewer', owner_consent_version: '2026-12-11' },
    { id: 'c3', owner_label: 'Old', status: 'invited', code_expires_at: '2026-12-09T00:00:00Z', accepted_at: null, last_viewed_at: null, role: 'viewer', owner_consent_version: '2026-12-11' },
  ];
  const { client, from, filters } = fakeClient(ok(rows));
  const result = await fetchContacts(client, () => NOW);
  expect(from).toHaveBeenCalledWith('care_contacts');
  expect(filters[0]).toEqual(['select', 'id,owner_label,status,code_expires_at,accepted_at,last_viewed_at,role,owner_consent_version']);
  expect(filters[1]).toEqual(['in', 'status', ['invited', 'active']]);
  expect(result).toEqual({
    ok: true,
    value: [
      // `current`: the grant is on this build's share text, so it shows everything that text names.
      { id: 'c1', label: 'Ana', status: 'active', codeExpiresAt: '2026-12-01T00:00:00Z', acceptedAt: '2026-12-01T10:00:00Z', lastViewedAt: '2026-12-09T08:00:00Z', role: 'writer', current: true, covers: { moments: true, daily: true } },
      { id: 'c2', label: 'Luis', status: 'invited', codeExpiresAt: '2026-12-11T00:00:00Z', acceptedAt: null, lastViewedAt: null, role: 'viewer', current: false, covers: { moments: false, daily: false } },
    ],
  });
});

test('inviting sends the two names with this build\'s share version and the language, and answers the code', async () => {
  const { client, rpc } = fakeClient(ok({ id: 'c1', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' }));
  expect(await inviteContact('My daughter', 'Mum', 'writer', 'es', client)).toEqual({ ok: true, value: { id: 'c1', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' } });
  expect(rpc).toHaveBeenCalledWith('invite_contact', { p_label: 'My daughter', p_shared_name: 'Mum', p_version: '2026-12-27', p_locale: 'es', p_role: 'writer' });
});

test('the limit, the daily cap, a rejected value, no connection and an answer of another shape each read as what they are', async () => {
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient({ data: null, error: { code: 'P0003' }, status: 400 }).client)).toEqual({ ok: false, kind: 'limit' });
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient({ data: null, error: { code: 'P0004' }, status: 400 }).client)).toEqual({ ok: false, kind: 'daily' });
  // A code that is no refusal of this call is never looked up as one.
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient({ data: null, error: { code: 'toString' }, status: 400 }).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient({ data: null, error: { code: '22023' }, status: 400 }).client)).toEqual({ ok: false, kind: 'invalid' });
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient({ data: null, error: {}, status: 0 }).client)).toEqual({ ok: false, kind: 'network' });
  expect(await inviteContact('a', 'b', 'viewer', 'en', fakeClient(ok({ id: 'c1' })).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('accepting sends the code as typed with the contact\'s version, and answers one of the three outcomes', async () => {
  const { client, rpc } = fakeClient(ok('accepted'));
  expect(await acceptInvite(' k7qm-2xrd ', 'pt', client)).toEqual({ ok: true, value: 'accepted' });
  expect(rpc).toHaveBeenCalledWith('accept_invite', { p_code: ' k7qm-2xrd ', p_version: '2026-12-27', p_locale: 'pt' });
  expect(await acceptInvite('x', 'en', fakeClient(ok('refused')).client)).toEqual({ ok: true, value: 'refused' });
  expect(await acceptInvite('x', 'en', fakeClient(ok('locked')).client)).toEqual({ ok: true, value: 'locked' });
  expect(await acceptInvite('x', 'en', fakeClient(ok('whatever')).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('ending names the grant by its id only', async () => {
  const { client, rpc } = fakeClient(ok(null));
  expect(await endContact('c1', client)).toEqual({ ok: true, value: undefined });
  expect(rpc).toHaveBeenCalledWith('end_contact', { p_id: 'c1' });
});

test('what is shared with the user is the grant and the name the owner chose', async () => {
  const { client } = fakeClient(ok([{ id: 'c9', shared_name: 'Mum', since: '2026-12-01T10:00:00Z' }]));
  expect(await fetchSharedWithMe(client)).toEqual({ ok: true, value: [{ id: 'c9', sharedName: 'Mum', since: '2026-12-01T10:00:00Z' }] });
});

test('a shared record: null is "no access", a record of another shape is a failure, never half a record', async () => {
  expect(await fetchSharedRecord('c9', fakeClient(ok(null)).client)).toEqual({ ok: true, value: null });
  expect(await fetchSharedRecord('c9', fakeClient(ok({ sharedName: 'Mum' })).client)).toEqual({ ok: false, kind: 'unknown' });
  const record = { sharedName: 'Mum', following: ['brain_health'], today: '2026-12-10', episodes: null, medications: null, checkins: null, habitDays: [], role: 'viewer', writing: 'no', moments: null, dailyWriting: 'no', careDays: null, careMedications: null, careDoses: null };
  const { client, rpc } = fakeClient(ok(record));
  expect(await fetchSharedRecord('c9', client)).toEqual({ ok: true, value: record });
  expect(rpc).toHaveBeenCalledWith('shared_record', { p_id: 'c9' });
});

test('a call that throws is a network failure when fetch rejected, unknown otherwise', async () => {
  const rejecting = { rpc: () => Promise.reject(new TypeError('Network request failed')) } as unknown as Client;
  expect(await fetchSharedRecord('c9', rejecting)).toEqual({ ok: false, kind: 'network' });
  const broken = { rpc: () => Promise.reject(new Error('boom')) } as unknown as Client;
  expect(await endContact('c1', broken)).toEqual({ ok: false, kind: 'unknown' });
});

const DRAFT = { id: '10000000-0000-4000-8000-000000000001', localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness'], distress: 2 as const, before: ['tired'], helped: [], length: null, note: 'After the visit.' };

test("setting a role sends the grant, the role and this build's share version, in the owner's language", async () => {
  const { client, rpc } = fakeClient(ok(null));
  expect(await setContactRole('c1', 'writer', 'es', client)).toEqual({ ok: true, value: undefined });
  expect(rpc).toHaveBeenCalledWith('set_contact_role', { p_id: 'c1', p_role: 'writer', p_version: '2026-12-27', p_locale: 'es' });
  expect(await setContactRole('c1', 'viewer', 'en', fakeClient({ data: null, error: { code: 'P0002' }, status: 400 }).client)).toMatchObject({ ok: false });
});

test("agreeing to write sends the grant with the contact's version", async () => {
  const { client, rpc } = fakeClient(ok(null));
  expect(await acceptWriting('c9', 'pt', client)).toEqual({ ok: true, value: undefined });
  expect(rpc).toHaveBeenCalledWith('accept_writing', { p_id: 'c9', p_version: '2026-12-27', p_locale: 'pt' });
});

test('a moment is sent under its own id with the server\'s key names, and answers one of the three outcomes', async () => {
  const { client, rpc } = fakeClient(ok('saved'));
  expect(await logMoment('c9', DRAFT, client)).toEqual({ ok: true, value: 'saved' });
  expect(rpc).toHaveBeenCalledWith('log_moment', {
    p_id: 'c9',
    p_moment: { id: DRAFT.id, local_date: '2026-12-09', day_part: 'evening', kinds: ['restlessness'], distress: 2, before: ['tired'], helped: [], length: null, note: 'After the visit.' },
  });
  expect(await logMoment('c9', DRAFT, fakeClient(ok('refused')).client)).toEqual({ ok: true, value: 'refused' });
  expect(await logMoment('c9', DRAFT, fakeClient(ok('limit')).client)).toEqual({ ok: true, value: 'limit' });
  expect(await logMoment('c9', DRAFT, fakeClient(ok('whatever')).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await logMoment('c9', DRAFT, fakeClient({ data: null, error: {}, status: 0 }).client)).toEqual({ ok: false, kind: 'network' });
});

test('removing names the moment by its id, and says whether anything was removed', async () => {
  const { client, rpc } = fakeClient(ok(true));
  expect(await removeMoment('m1', client)).toEqual({ ok: true, value: true });
  expect(rpc).toHaveBeenCalledWith('remove_moment', { p_moment_id: 'm1' });
  expect(await removeMoment('m1', fakeClient(ok(false)).client)).toEqual({ ok: true, value: false });
  expect(await removeMoment('m1', fakeClient(ok('yes')).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('a grant covers a part when its text is the one that brought it, or a later one', async () => {
  const row = (version: string): Record<string, unknown> => ({ id: 'c1', owner_label: 'Ana', status: 'active', code_expires_at: '2026-12-01T00:00:00Z', accepted_at: null, last_viewed_at: null, role: 'writer', owner_consent_version: version });
  const covers = async (version: string): Promise<unknown> => {
    const result = await fetchContacts(fakeClient(ok([row(version)])).client, () => NOW);
    return result.ok ? [result.value[0]?.current, result.value[0]?.covers] : null;
  };
  expect(await covers('2026-12-11')).toEqual([false, { moments: false, daily: false }]);
  // Still a writer of moments after the build that brought the daily part: only the review is pending.
  expect(await covers('2026-12-12')).toEqual([false, { moments: true, daily: false }]);
  expect(await covers('2026-12-27')).toEqual([true, { moments: true, daily: true }]);
});

test('a sheet is sent with only the answers that changed, under the server\'s key names, and answers one of the four outcomes', async () => {
  const { client, rpc } = fakeClient(ok('saved'));
  expect(await saveCareDay('c9', { localDate: '2026-12-09', ate: 'little', hitHead: null }, client)).toEqual({ ok: true, value: 'saved' });
  expect(rpc).toHaveBeenCalledWith('save_care_day', { p_id: 'c9', p_day: { local_date: '2026-12-09', ate: 'little', hit_head: null } });
  for (const outcome of ['refused', 'limit', 'closed'] as const) {
    expect(await saveCareDay('c9', { localDate: '2026-12-09', sleep: 'well' }, fakeClient(ok(outcome)).client)).toEqual({ ok: true, value: outcome });
  }
  expect(await saveCareDay('c9', { localDate: '2026-12-09', sleep: 'well' }, fakeClient(ok('whatever')).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await saveCareDay('c9', { localDate: '2026-12-09', sleep: 'well' }, fakeClient({ data: null, error: {}, status: 0 }).client)).toEqual({ ok: false, kind: 'network' });
});

test('a contact removes a sheet by its day through their grant, and hears whether anything was removed', async () => {
  const { client, rpc } = fakeClient(ok(true));
  expect(await removeSharedCareDay('c9', '2026-12-09', client)).toEqual({ ok: true, value: true });
  expect(rpc).toHaveBeenCalledWith('remove_care_day', { p_local_date: '2026-12-09', p_id: 'c9' });
  expect(await removeSharedCareDay('c9', '2026-12-09', fakeClient(ok(false)).client)).toEqual({ ok: true, value: false });
  expect(await removeSharedCareDay('c9', '2026-12-09', fakeClient(ok('yes')).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('an entry of the list is sent whole through the grant, under the server\'s key names, and answers one of the four outcomes', async () => {
  const entry = { id: 'm1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retired: false };
  const { client, rpc } = fakeClient(ok('saved'));
  expect(await saveSharedCareMedication('c9', entry, client)).toEqual({ ok: true, value: 'saved' });
  expect(rpc).toHaveBeenCalledWith('save_care_medication', { p_id: 'c9', p_medication: { id: 'm1', name: 'Losartán', dose_text: '50 mg', since_month: '2024-03', retired: false } });
  const cleared = fakeClient(ok('saved'));
  await saveSharedCareMedication('c9', { ...entry, doseText: null, sinceMonth: null, retired: true }, cleared.client);
  expect(cleared.rpc).toHaveBeenCalledWith('save_care_medication', { p_id: 'c9', p_medication: { id: 'm1', name: 'Losartán', dose_text: null, since_month: null, retired: true } });
  // The form's save says nothing about retired, so the server leaves the entry on the list or off it.
  const edited = fakeClient(ok('saved'));
  await saveSharedCareMedication('c9', { id: 'm1', name: 'Losartán', doseText: null, sinceMonth: null }, edited.client);
  expect(edited.rpc).toHaveBeenCalledWith('save_care_medication', { p_id: 'c9', p_medication: { id: 'm1', name: 'Losartán', dose_text: null, since_month: null } });
  for (const outcome of ['refused', 'limit', 'full'] as const) {
    expect(await saveSharedCareMedication('c9', entry, fakeClient(ok(outcome)).client)).toEqual({ ok: true, value: outcome });
  }
  expect(await saveSharedCareMedication('c9', entry, fakeClient(ok('closed')).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await saveSharedCareMedication('c9', entry, fakeClient({ data: null, error: {}, status: 0 }).client)).toEqual({ ok: false, kind: 'network' });
});

test('an answer is sent for one medicine, day and part of the day, and answers one of the four outcomes', async () => {
  const dose = { medicationId: 'm1', localDate: '2026-12-09', dayPart: 'morning', status: 'given' };
  const { client, rpc } = fakeClient(ok('saved'));
  expect(await logCareDose('c9', dose, client)).toEqual({ ok: true, value: 'saved' });
  expect(rpc).toHaveBeenCalledWith('log_care_dose', { p_id: 'c9', p_dose: { medication_id: 'm1', local_date: '2026-12-09', day_part: 'morning', status: 'given' } });
  for (const outcome of ['refused', 'limit', 'closed'] as const) {
    expect(await logCareDose('c9', dose, fakeClient(ok(outcome)).client)).toEqual({ ok: true, value: outcome });
  }
  expect(await logCareDose('c9', dose, fakeClient(ok('full')).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('a contact removes an answer by its medicine, day and part through their grant, and hears whether anything was removed', async () => {
  const key = { medicationId: 'm1', localDate: '2026-12-09', dayPart: 'morning' };
  const { client, rpc } = fakeClient(ok(true));
  expect(await removeSharedCareDose('c9', key, client)).toEqual({ ok: true, value: true });
  expect(rpc).toHaveBeenCalledWith('remove_care_dose', { p_medication_id: 'm1', p_local_date: '2026-12-09', p_day_part: 'morning', p_id: 'c9' });
  expect(await removeSharedCareDose('c9', key, fakeClient(ok(false)).client)).toEqual({ ok: true, value: false });
  expect(await removeSharedCareDose('c9', key, fakeClient(ok('yes')).client)).toEqual({ ok: false, kind: 'unknown' });
});
