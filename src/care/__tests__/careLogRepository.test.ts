// The owner's care log against a real supabase-js client with a fake fetch, so the assertions are on the request sent.
jest.mock('../../lib/supabase', () => ({ supabase: {} }));

import { createClient } from '@supabase/supabase-js';

import type { Client } from '../../auth/emailAuth';
import type { Database } from '../../lib/database.types';
import { kvGet, kvSet } from '../../lib/kv';
import { fetchCareLog, readCachedCareLog, readCareLogSeen, removeCachedCareLog, writeCachedCareLog, writeCareLogSeen } from '../careLogRepository';
import type { OwnMoment } from '../careLogRepository';

const USER = '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const OTHER = '9b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e';

function clientAnswering(status: number, body: unknown): { client: Client; sent: URL[] } {
  const sent: URL[] = [];
  const fetch = (input: RequestInfo | URL): Promise<Response> => {
    sent.push(new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url));
    return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  };
  const client = createClient<Database, 'public'>('http://127.0.0.1:54521', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch },
  });
  return { client, sent };
}

const ROW = {
  id: 'm1', author_label: 'Ana', local_date: '2026-12-09', day_part: 'evening', kinds: ['restlessness'], distress: 2,
  before: ['tired'], helped: [], length: null, note: 'After the visit.', created_at: '2026-12-09T23:10:00Z',
};
const MOMENT: OwnMoment = {
  id: 'm1', authorLabel: 'Ana', localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness'], distress: 2,
  before: ['tired'], helped: [], length: null, note: 'After the visit.', createdAt: '2026-12-09T23:10:00Z',
};

test("the log is read with an explicit column list that leaves out the grant, from the window's first day, newest first", async () => {
  const { client, sent } = clientAnswering(200, [ROW]);

  const result = await fetchCareLog('2026-09-12', client);

  expect(sent).toHaveLength(1);
  const url = sent[0];
  expect(url?.pathname).toBe('/rest/v1/care_moments');
  expect(url?.searchParams.get('select')).toBe('id,author_label,local_date,day_part,kinds,distress,before,helped,length,note,created_at');
  expect(url?.searchParams.get('select')).not.toContain('author_contact_id');
  expect(url?.searchParams.get('local_date')).toBe('gte.2026-09-12');
  expect(url?.searchParams.get('order')).toBe('local_date.desc,created_at.desc');
  expect(result).toEqual({ ok: true, value: [MOMENT] });
});

test('a row of another shape fails the read rather than showing half a moment', async () => {
  expect(await fetchCareLog('2026-09-12', clientAnswering(200, [{ ...ROW, distress: 7 }]).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await fetchCareLog('2026-09-12', clientAnswering(200, [{ ...ROW, kinds: [] }]).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('a refused read is a failure the screen can show', async () => {
  expect(await fetchCareLog('2026-09-12', clientAnswering(401, { code: '42501', message: 'no' }).client)).toMatchObject({ ok: false });
});

test('the cache is per account, and an unreadable one reads as none', () => {
  writeCachedCareLog(USER, [MOMENT]);
  expect(readCachedCareLog(USER)).toEqual([MOMENT]);
  expect(readCachedCareLog(OTHER)).toBeNull();
  expect(kvGet(`carelog.${USER}`)).not.toBeNull();
  kvSet(`carelog.${USER}`, JSON.stringify([{ id: 'm1' }]));
  expect(readCachedCareLog(USER)).toBeNull();
  writeCachedCareLog(USER, [MOMENT]);
  removeCachedCareLog(USER);
  expect(readCachedCareLog(USER)).toBeNull();
});

test('when the log was last looked at is kept per account, and goes with the cache', () => {
  expect(readCareLogSeen(USER)).toBeNull();
  writeCareLogSeen(USER, '2026-12-09T23:10:00Z');
  expect(readCareLogSeen(USER)).toBe('2026-12-09T23:10:00Z');
  expect(readCareLogSeen(OTHER)).toBeNull();
  expect(kvGet(`carelog.seen.${USER}`)).toBe('2026-12-09T23:10:00Z');
  removeCachedCareLog(USER);
  expect(readCareLogSeen(USER)).toBeNull();
});

test('the sign-out cleanup takes the sheets, the medication list and its answers with the log', () => {
  for (const key of ['careday', 'caremeds', 'caredoses']) kvSet(`${key}.${USER}`, '[]');
  removeCachedCareLog(USER);
  expect(['careday', 'caremeds', 'caredoses'].map((key) => kvGet(`${key}.${USER}`))).toEqual([null, null, null]);
});
