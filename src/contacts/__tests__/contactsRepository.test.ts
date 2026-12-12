import type { Client } from '../../auth/emailAuth';
import { acceptInvite, endContact, fetchContacts, fetchSharedRecord, fetchSharedWithMe, inviteContact } from '../contactsRepository';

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
    { id: 'c1', owner_label: 'Ana', status: 'active', code_expires_at: '2026-12-01T00:00:00Z', accepted_at: '2026-12-01T10:00:00Z', last_viewed_at: '2026-12-09T08:00:00Z' },
    { id: 'c2', owner_label: 'Luis', status: 'invited', code_expires_at: '2026-12-11T00:00:00Z', accepted_at: null, last_viewed_at: null },
    { id: 'c3', owner_label: 'Old', status: 'invited', code_expires_at: '2026-12-09T00:00:00Z', accepted_at: null, last_viewed_at: null },
  ];
  const { client, from, filters } = fakeClient(ok(rows));
  const result = await fetchContacts(client, () => NOW);
  expect(from).toHaveBeenCalledWith('care_contacts');
  expect(filters[0]).toEqual(['select', 'id,owner_label,status,code_expires_at,accepted_at,last_viewed_at']);
  expect(filters[1]).toEqual(['in', 'status', ['invited', 'active']]);
  expect(result).toEqual({
    ok: true,
    value: [
      { id: 'c1', label: 'Ana', status: 'active', codeExpiresAt: '2026-12-01T00:00:00Z', acceptedAt: '2026-12-01T10:00:00Z', lastViewedAt: '2026-12-09T08:00:00Z' },
      { id: 'c2', label: 'Luis', status: 'invited', codeExpiresAt: '2026-12-11T00:00:00Z', acceptedAt: null, lastViewedAt: null },
    ],
  });
});

test('inviting sends the two names with this build\'s share version and the language, and answers the code', async () => {
  const { client, rpc } = fakeClient(ok({ id: 'c1', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' }));
  expect(await inviteContact('My daughter', 'Mum', 'es', client)).toEqual({ ok: true, value: { id: 'c1', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' } });
  expect(rpc).toHaveBeenCalledWith('invite_contact', { p_label: 'My daughter', p_shared_name: 'Mum', p_version: '2026-12-11', p_locale: 'es' });
});

test('the limit, the daily cap, a rejected value, no connection and an answer of another shape each read as what they are', async () => {
  expect(await inviteContact('a', 'b', 'en', fakeClient({ data: null, error: { code: 'P0003' }, status: 400 }).client)).toEqual({ ok: false, kind: 'limit' });
  expect(await inviteContact('a', 'b', 'en', fakeClient({ data: null, error: { code: 'P0004' }, status: 400 }).client)).toEqual({ ok: false, kind: 'daily' });
  // A code that is no refusal of this call is never looked up as one.
  expect(await inviteContact('a', 'b', 'en', fakeClient({ data: null, error: { code: 'toString' }, status: 400 }).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await inviteContact('a', 'b', 'en', fakeClient({ data: null, error: { code: '22023' }, status: 400 }).client)).toEqual({ ok: false, kind: 'invalid' });
  expect(await inviteContact('a', 'b', 'en', fakeClient({ data: null, error: {}, status: 0 }).client)).toEqual({ ok: false, kind: 'network' });
  expect(await inviteContact('a', 'b', 'en', fakeClient(ok({ id: 'c1' })).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('accepting sends the code as typed with the contact\'s version, and answers one of the three outcomes', async () => {
  const { client, rpc } = fakeClient(ok('accepted'));
  expect(await acceptInvite(' k7qm-2xrd ', 'pt', client)).toEqual({ ok: true, value: 'accepted' });
  expect(rpc).toHaveBeenCalledWith('accept_invite', { p_code: ' k7qm-2xrd ', p_version: '2026-12-11', p_locale: 'pt' });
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
  const record = { sharedName: 'Mum', following: ['brain_health'], today: '2026-12-10', episodes: null, medications: null, checkins: null, habitDays: [] };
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
