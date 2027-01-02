// The owner's own daily sheets against a real supabase-js client with a fake fetch, so the assertions are on the request sent.
jest.mock('../../lib/supabase', () => ({ supabase: {} }));

import { createClient } from '@supabase/supabase-js';

import type { Client } from '../../auth/emailAuth';
import type { Database } from '../../lib/database.types';
import { kvGet, kvSet } from '../../lib/kv';
import {
  fetchCareDays, fetchCareDoses, fetchCareMedications, readCachedCareDays, readCachedCareDoses, readCachedCareMedications, removeCachedCareDays, removeCachedCareMedications,
  removeCareDay, removeCareDose, removeCareMedication, saveCareMedication, writeCachedCareDays, writeCachedCareDoses, writeCachedCareMedications,
} from '../careDailyRepository';
import type { OwnCareDay, OwnCareDose, OwnCareMedication } from '../careDailyRepository';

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

test('a sheet with no fall has no word on the head, and reads as that: the usual row', async () => {
  const result = await fetchCareDays('2026-09-12', clientAnswering(200, [{ ...ROW, fell: false, hit_head: null }]).client);
  expect(result).toEqual({ ok: true, value: [{ ...DAY, fell: false, hitHead: null }] });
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

const ENTRY_ROW = { id: 'm1', name: 'Losartán', dose_text: '50 mg', since_month: '2024-03', retired_on: null, author_label: null };
const ENTRY: OwnCareMedication = { id: 'm1', name: 'Losartán', doseText: '50 mg', sinceMonth: '2024-03', retiredOn: null, authorLabel: null };
const DOSE_ROW = { medication_id: 'm1', local_date: '2026-12-09', day_part: 'morning', status: 'given', author_label: 'Ana' };
const DOSE: OwnCareDose = { medicationId: 'm1', localDate: '2026-12-09', dayPart: 'morning', status: 'given', authorLabel: 'Ana' };

test('the list is read whole, by name, with an explicit column list that leaves out the grant', async () => {
  const { client, sent } = clientAnswering(200, [ENTRY_ROW, { ...ENTRY_ROW, id: 'm2', name: 'Omeprazol', retired_on: '2026-12-05', author_label: 'Ana' }]);

  const result = await fetchCareMedications(client);

  expect(sent).toHaveLength(1);
  const url = sent[0]?.url;
  expect(url?.pathname).toBe('/rest/v1/care_medications');
  expect(url?.searchParams.get('select')).toBe('id,name,dose_text,since_month,retired_on,author_label');
  expect(url?.searchParams.get('order')).toBe('name.asc,id.asc');
  expect(result).toEqual({ ok: true, value: [ENTRY, { ...ENTRY, id: 'm2', name: 'Omeprazol', retiredOn: '2026-12-05', authorLabel: 'Ana' }] });
  expect(await fetchCareMedications(clientAnswering(200, [{ ...ENTRY_ROW, name: '' }]).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await fetchCareMedications(clientAnswering(500, { message: 'boom' }).client)).toMatchObject({ ok: false });
});

/** A client that answers `care_doses` page by page from `rows`, as PostgREST does with offset and limit. */
function clientPaging(rows: readonly unknown[], cap = 1000): { client: Client; pages: URL[] } {
  const pages: URL[] = [];
  const fetch = (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    pages.push(url);
    const offset = Number(url.searchParams.get('offset') ?? '0');
    // `cap`: the most rows the server gives in one answer, whatever is asked for.
    const limit = Math.min(cap, Number(url.searchParams.get('limit') ?? '1000'));
    return Promise.resolve(new Response(JSON.stringify(rows.slice(offset, offset + limit)), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
  const client = createClient<Database, 'public'>('http://127.0.0.1:54521', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch },
  });
  return { client, pages };
}

test('the answers are read page by page in one stable order until an empty page, so a window of 2,500 is counted whole', async () => {
  const rows = Array.from({ length: 2500 }, (_, index) => ({ ...DOSE_ROW, medication_id: `m${String(index)}` }));
  const { client, pages } = clientPaging(rows);

  const result = await fetchCareDoses('2026-09-12', client);

  expect(pages.map((url) => [url.pathname, url.searchParams.get('offset'), url.searchParams.get('limit')])).toEqual([
    ['/rest/v1/care_doses', '0', '1000'], ['/rest/v1/care_doses', '1000', '1000'], ['/rest/v1/care_doses', '2000', '1000'], ['/rest/v1/care_doses', '2500', '1000'],
  ]);
  for (const url of pages) {
    expect(url.searchParams.get('select')).toBe('medication_id,local_date,day_part,status,author_label');
    expect(url.searchParams.get('local_date')).toBe('gte.2026-09-12');
    // Every column of the key: a page boundary never splits or repeats a row.
    expect(url.searchParams.get('order')).toBe('local_date.desc,day_part.asc,medication_id.asc');
  }
  expect(result.ok && result.value.length).toBe(2500);
  expect(result.ok && result.value[2499]).toEqual({ ...DOSE, medicationId: 'm2499' });
});

test('a server that gives fewer rows than asked is still read whole, and a row met twice across pages is kept once', async () => {
  const rows = Array.from({ length: 1200 }, (_, index) => ({ ...DOSE_ROW, medication_id: `m${String(index)}` }));
  const capped = clientPaging(rows, 500);
  const result = await fetchCareDoses('2026-09-12', capped.client);
  expect(result.ok && result.value.length).toBe(1200);
  expect(capped.pages.map((url) => url.searchParams.get('offset'))).toEqual(['0', '500', '1000', '1200']);
  // Someone wrote between two pages, so a row slid onto the next one.
  const slid = clientPaging([...rows.slice(0, 1000), ...rows.slice(999)]);
  const twice = await fetchCareDoses('2026-09-12', slid.client);
  expect(twice.ok && twice.value.length).toBe(1200);
});

test('a bad row or a failed page fails the whole read', async () => {
  expect(await fetchCareDoses('2026-09-12', clientPaging([DOSE_ROW, { ...DOSE_ROW, author_label: null }]).client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await fetchCareDoses('2026-09-12', clientAnswering(500, { message: 'boom' }).client)).toMatchObject({ ok: false });
});

test('the owner saves an entry of their own list with no grant, and hears one of the four outcomes', async () => {
  const entry = { id: 'm1', name: 'Losartán', doseText: null, sinceMonth: '2024-03', retired: true };
  const { client, sent } = clientAnswering(200, 'saved');
  expect(await saveCareMedication(entry, client)).toEqual({ ok: true, value: 'saved' });
  expect(sent[0]?.url.pathname).toBe('/rest/v1/rpc/save_care_medication');
  expect(sent[0]?.body).toEqual({ p_medication: { id: 'm1', name: 'Losartán', dose_text: null, since_month: '2024-03', retired: true } });
  expect(await saveCareMedication(entry, clientAnswering(200, 'full').client)).toEqual({ ok: true, value: 'full' });
  expect(await saveCareMedication(entry, clientAnswering(200, 'closed').client)).toEqual({ ok: false, kind: 'unknown' });
});

test('the owner deletes an entry by its id and removes an answer by its key, with no grant', async () => {
  const entry = clientAnswering(200, true);
  expect(await removeCareMedication('m1', entry.client)).toEqual({ ok: true, value: true });
  expect(entry.sent[0]?.url.pathname).toBe('/rest/v1/rpc/remove_care_medication');
  expect(entry.sent[0]?.body).toEqual({ p_medication_id: 'm1' });
  const dose = clientAnswering(200, false);
  expect(await removeCareDose({ medicationId: 'm1', localDate: '2026-12-09', dayPart: 'morning' }, dose.client)).toEqual({ ok: true, value: false });
  expect(dose.sent[0]?.url.pathname).toBe('/rest/v1/rpc/remove_care_dose');
  expect(dose.sent[0]?.body).toEqual({ p_medication_id: 'm1', p_local_date: '2026-12-09', p_day_part: 'morning' });
  expect(await removeCareMedication('m1', clientAnswering(200, 'yes').client)).toEqual({ ok: false, kind: 'unknown' });
  expect(await removeCareDose({ medicationId: 'm1', localDate: '2026-12-09', dayPart: 'morning' }, clientAnswering(200, 'yes').client)).toEqual({ ok: false, kind: 'unknown' });
});

test('the list and the answers keep an offline copy per account, removed together; an unreadable one reads as none', () => {
  writeCachedCareMedications(USER, [ENTRY]);
  writeCachedCareDoses(USER, [DOSE]);
  expect(readCachedCareMedications(USER)).toEqual([ENTRY]);
  expect(readCachedCareDoses(USER)).toEqual([DOSE]);
  expect([readCachedCareMedications(OTHER), readCachedCareDoses(OTHER)]).toEqual([null, null]);
  expect([kvGet(`caremeds.${USER}`), kvGet(`caredoses.${USER}`)]).not.toContain(null);
  kvSet(`caremeds.${USER}`, JSON.stringify([{ ...ENTRY, name: 7 }]));
  kvSet(`caredoses.${USER}`, JSON.stringify([{ ...DOSE, authorLabel: null }]));
  expect([readCachedCareMedications(USER), readCachedCareDoses(USER)]).toEqual([null, null]);
  removeCachedCareMedications(USER);
  expect([kvGet(`caremeds.${USER}`), kvGet(`caredoses.${USER}`)]).toEqual([null, null]);
});
