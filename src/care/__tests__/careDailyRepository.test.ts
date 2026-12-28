// The owner's own daily sheets against a real supabase-js client with a fake fetch, so the assertions are on the request sent.
jest.mock('../../lib/supabase', () => ({ supabase: {} }));

import { createClient } from '@supabase/supabase-js';

import type { Client } from '../../auth/emailAuth';
import type { Database } from '../../lib/database.types';
import { kvGet, kvSet } from '../../lib/kv';
import { fetchCareDays, readCachedCareDays, removeCachedCareDays, removeCareDay, writeCachedCareDays } from '../careDailyRepository';
import type { OwnCareDay } from '../careDailyRepository';

const USER = '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const OTHER = '9b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e';

function clientAnswering(status: number, body: unknown): { client: Client; sent: { url: URL; body: unknown }[] } {
  const sent: { url: URL; body: unknown }[] = [];
  const fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    sent.push({ url, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined });
    return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  };
  const client = createClient<Database, 'public'>('http://127.0.0.1:54521', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch },
  });
  return { client, sent };
}

const ROW = { local_date: '2026-12-09', author_label: 'Ana', sleep: 'well', ate: null, drank: 'little', pain: false, fell: true, hit_head: false };
const DAY: OwnCareDay = { localDate: '2026-12-09', authorLabel: 'Ana', sleep: 'well', ate: null, drank: 'little', pain: false, fell: true, hitHead: false };

test("the sheets are read with an explicit column list that leaves out the grant, from the window's first day, newest first", async () => {
  const { client, sent } = clientAnswering(200, [ROW]);

  const result = await fetchCareDays('2026-09-12', client);

  expect(sent).toHaveLength(1);
  const url = sent[0]?.url;
  expect(url?.pathname).toBe('/rest/v1/care_days');
  expect(url?.searchParams.get('select')).toBe('local_date,author_label,sleep,ate,drank,pain,fell,hit_head');
  expect(url?.searchParams.get('local_date')).toBe('gte.2026-09-12');
  expect(url?.searchParams.get('order')).toBe('local_date.desc');
  expect(result).toEqual({ ok: true, value: [DAY] });
});

test('a row of another shape fails the read rather than showing half a sheet', async () => {
  expect(await fetchCareDays('2026-09-12', clientAnswering(200, [{ ...ROW, pain: 'yes' }]).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await fetchCareDays('2026-09-12', clientAnswering(200, [{ ...ROW, author_label: null }]).client)).toEqual({ ok: false, kind: 'unknown' });
});

test('a failed read says why', async () => {
  expect(await fetchCareDays('2026-09-12', clientAnswering(500, { message: 'boom' }).client)).toMatchObject({ ok: false });
});

test('the owner removes a sheet by its day, with no grant, and hears whether anything was removed', async () => {
  const { client, sent } = clientAnswering(200, true);
  expect(await removeCareDay('2026-12-09', client)).toEqual({ ok: true, value: true });
  expect(sent[0]?.url.pathname).toBe('/rest/v1/rpc/remove_care_day');
  expect(sent[0]?.body).toEqual({ p_local_date: '2026-12-09' });
  expect(await removeCareDay('2026-12-09', clientAnswering(200, 'yes').client)).toEqual({ ok: false, kind: 'unknown' });
});

test('the offline copy is kept per account, and an unreadable one reads as none', () => {
  writeCachedCareDays(USER, [DAY]);
  expect(readCachedCareDays(USER)).toEqual([DAY]);
  expect(readCachedCareDays(OTHER)).toBeNull();
  expect(kvGet(`careday.${USER}`)).not.toBeNull();
  kvSet(`careday.${USER}`, JSON.stringify([{ ...DAY, pain: 'yes' }]));
  expect(readCachedCareDays(USER)).toBeNull();
  writeCachedCareDays(USER, [DAY]);
  removeCachedCareDays(USER);
  expect(kvGet(`careday.${USER}`)).toBeNull();
});
