// export-data and delete-account on the local stack: two users with rows in every user table (tracking rows through the
// app's RPCs, the server-only ones through the service client), A's export, paging, the daily export limit, the gateway's
// JWT check, and A's deletion cascading through all 22 tables. Needs `pnpm db:start` and `pnpm env:local`.

import { randomBytes, randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';

import { signInWithEmail } from '../src/auth/emailAuth';
import type { Database } from '../src/lib/database.types';
import { EXCLUDED_TABLES, EXPORTED_TABLES } from '../supabase/functions/export-data/handler.ts';
import { ageSignIn, anonClient, createUser, deleteUser, latestEmail, latestEmailCode, loadIntegrationEnv, serviceClient, uniqueEmail } from './helpers';

loadIntegrationEnv();

const PASSWORD = 'Password123!';
const USER_TABLES = [...EXPORTED_TABLES, ...EXCLUDED_TABLES];

type Seeded = { id: string; email: string; client: SupabaseClient<Database>; token: string; rowIds: string[]; pushToken: string };

const users: string[] = [];
let a: Seeded;
let b: Seeded;

function call(name: 'export-data' | 'delete-account', authorization: string, body: unknown = {}): Promise<Response> {
  return fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/functions/v1/${name}`, {
    method: 'POST',
    headers: { authorization, apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const today = (): string => new Date().toISOString().slice(0, 10);

/** A signed-in user with a row in every one of the 22 user tables. */
async function seed(label: string): Promise<Seeded> {
  const email = uniqueEmail(label);
  const id = await createUser(email, PASSWORD);
  users.push(id);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
  const token = (await client.auth.getSession()).data.session?.access_token ?? '';
  expect(token).not.toBe('');

  const medicationId = randomUUID();
  const episodeId = randomUUID();
  const doseIds = [randomUUID(), randomUUID()];
  const pushToken = `ExponentPushToken[int-account-${randomUUID()}]`;
  const steps = [
    () => client.rpc('accept_terms', { p_adult: true, p_boundary: true, p_health: true, p_version: '2026-12-27', p_locale: 'en' }),
    () => client.rpc('set_ai_consent', { p_enabled: true, p_version: '2026-12-01', p_locale: 'en' }),
    () => client.rpc('save_medication', { p_id: medicationId, p_fields: { name: 'Ibuprofen', kind: 'acute', form: 'oral', class: 'simple_analgesic' } }),
    () => client.rpc('log_episode', { p_id: episodeId, p_started_at: minutesAgo(120), p_fields: { intensity: 6 } }),
    () => client.rpc('log_dose', { p_id: doseIds[0] ?? '', p_medication_id: medicationId, p_taken_at: minutesAgo(90), p_episode_id: episodeId }),
    () => client.rpc('log_dose', { p_id: doseIds[1] ?? '', p_medication_id: medicationId, p_taken_at: minutesAgo(30) }),
    () => client.rpc('save_checkin', { p_local_date: today(), p_fields: { sleep_band: '6_7' } }),
    () => client.rpc('save_habit_day', { p_local_date: today(), p_fields: { activity_minutes: 30, social: true } }),
    () => client.rpc('save_agent_note', { p_text: 'Prefers short answers' }),
    () => client.rpc('register_push_token', { p_token: pushToken, p_platform: 'android', p_device_secret: randomBytes(32).toString('hex') }),
  ];
  for (const step of steps) expect((await step()).error).toBeNull();

  const service = serviceClient();
  const signalId = randomUUID();
  const writes = await Promise.all([
    service.from('signals').insert({ id: signalId, user_id: id, kind: 'long_attack', cause: 'attack', cause_key: `long_attack:${episodeId}`, local_date: today(), evidence: {} }),
    service.from('usage_counters').insert({ user_id: id, day: today(), kind: 'companion', count: 2 }),
    service.from('entitlements').upsert({ user_id: id, granted: true }),
    service.from('push_tickets').insert({ ticket_id: `int-account-${randomUUID()}`, token: pushToken, user_id: id }),
    service.from('push_claims').insert({
      token: `ExponentPushToken[int-claim-${randomUUID()}]`,
      user_id: id,
      code_hash: 'c'.repeat(64),
      nonce_hash: 'd'.repeat(64),
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    }),
    service.from('push_claim_starts').insert({ token: pushToken, user_id: id }),
  ]);
  // An invitation nobody accepted yet, with a day in its log: one user's deletion leaves the other's rows.
  const contactId = randomUUID();
  const contact = await service.from('care_contacts').insert({
    id: contactId,
    user_id: id,
    owner_label: 'A friend',
    code_hash: randomBytes(32).toString('hex'),
    code_expires_at: new Date(Date.now() + 600_000).toISOString(),
    owner_consent_version: '2026-12-11',
    owner_locale: 'en',
  });
  expect(contact.error).toBeNull();
  expect((await service.from('care_access_log').insert({ contact_id: contactId, viewed_on: today(), user_id: id })).error).toBeNull();
  // A moment that grant wrote in the user's care record.
  expect(
    (await service.from('care_moments').insert({ id: randomUUID(), user_id: id, author_contact_id: contactId, author_label: 'A friend', local_date: today(), day_part: 'evening', kinds: ['restlessness'], distress: 2 })).error,
  ).toBeNull();
  // Their own weekly check as someone who accompanies another person (2026-12-07 is a Monday).
  expect((await service.from('carer_checks').insert({ user_id: id, local_date: '2026-12-07', sleep: 1, own_time: 2, overwhelmed: 1, health: 0 })).error).toBeNull();
  // A daily sheet that grant saved in the user's care record.
  expect((await service.from('care_days').insert({ user_id: id, local_date: today(), author_contact_id: contactId, author_label: 'A friend', sleep: 'well' })).error).toBeNull();
  // An entry of the care record's medication list and an answer noted for it, both saved through that grant.
  const careMedicationId = randomUUID();
  expect((await service.from('care_medications').insert({ id: careMedicationId, user_id: id, author_contact_id: contactId, author_label: 'A friend', name: 'Losartan', dose_text: '50 mg' })).error).toBeNull();
  expect(
    (await service.from('care_doses').insert({ medication_id: careMedicationId, local_date: today(), day_part: 'morning', user_id: id, status: 'given', author_contact_id: contactId, author_label: 'A friend' })).error,
  ).toBeNull();
  for (const { error } of writes) expect(error).toBeNull();
  return { id, email, client, token, rowIds: [id, medicationId, episodeId, signalId, ...doseIds], pushToken };
}

async function rowCount(table: (typeof USER_TABLES)[number], userId: string): Promise<number> {
  const { count, error } = await serviceClient().from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId);
  expect(error).toBeNull();
  return count ?? -1;
}

beforeAll(async () => {
  a = await seed('account-a');
  b = await seed('account-b');
}, 30_000);

afterAll(async () => {
  for (const id of users) await deleteUser(id);
});

type Exported = Record<string, unknown> & { schemaVersion: number; termsVersion: string | null; account: { email: string; providers: string[] }; episodes: unknown[] };

test('both users start with a row in each of the 22 user tables', async () => {
  for (const user of [a, b]) {
    for (const table of USER_TABLES) expect([table, await rowCount(table, user.id)]).not.toEqual([table, 0]);
  }
});

test('A’s export has every section filled, the versions and the account, and nothing of B', async () => {
  const response = await call('export-data', `Bearer ${a.token}`);
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = JSON.parse(text) as Exported;

  expect(body.schemaVersion).toBe(1);
  expect(body.termsVersion).toBe('2026-12-27');
  expect(body.aiConsentVersion).toBe('2026-12-01');
  expect(body.account.email).toBe(a.email);
  expect(body.account.providers).toContain('email');
  const sections = new Map(Object.entries(body));
  for (const section of ['episodes', 'medications', 'doses', 'checkins', 'habitDays', 'agentNotes', 'signals', 'usageCounters', 'consentEvents', 'pushDevices', 'trustedContacts', 'contactAccessLog', 'careMoments', 'careDays', 'careMedications', 'careDoses', 'carerChecks']) {
    const rows = sections.get(section);
    expect([section, Array.isArray(rows) && rows.length > 0]).toEqual([section, true]);
  }
  expect(body.profile).not.toBeNull();
  expect(body.entitlement).not.toBeNull();
  expect(body.doses).toHaveLength(2);
  expect(body.consentEvents).toHaveLength(2);
  // The unit is spent before the reads, so the file already counts this export.
  expect(body.usageCounters).toEqual(
    expect.arrayContaining([expect.objectContaining({ kind: 'companion', count: 2 }), expect.objectContaining({ kind: 'export', day: today(), count: 1 })]),
  );
  for (const id of b.rowIds) expect(text).not.toContain(id);
  expect(text).not.toContain('ExponentPushToken');
  expect(text).not.toContain('device_secret_hash');
});

test('1001 episodes inserted for A export completely', async () => {
  const rows = Array.from({ length: 1001 }, (_, n) => ({ id: randomUUID(), user_id: a.id, started_at: minutesAgo(10_000 + n), ended_at: minutesAgo(9_000 + n) }));
  const { error } = await serviceClient().from('episodes').insert(rows);
  expect(error).toBeNull();

  const response = await call('export-data', `Bearer ${a.token}`);
  expect(response.status).toBe(200);
  const body = (await response.json()) as Exported;
  expect(body.episodes).toHaveLength(1002);
}, 20_000);

test('a fresh user’s sixth export of the day answers 429 over_quota, counted on the day the phone sends', async () => {
  const email = uniqueEmail('account-export-limit');
  const id = await createUser(email, PASSWORD);
  users.push(id);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
  const token = (await client.auth.getSession()).data.session?.access_token ?? '';
  // A phone ahead of UTC: its day is the counter's key, as for the companion's units.
  const localDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  for (let n = 1; n <= 5; n += 1) expect([n, (await call('export-data', `Bearer ${token}`, { localDate })).status]).toEqual([n, 200]);
  const sixth = await call('export-data', `Bearer ${token}`, { localDate });
  expect([sixth.status, (await sixth.json()) as unknown]).toEqual([429, { error: 'over_quota', quota: 'export', limit: 5 }]);

  const { data, error } = await serviceClient().from('usage_counters').select('day,kind,count').eq('user_id', id);
  expect(error).toBeNull();
  expect(data).toEqual([{ day: localDate, kind: 'export', count: 5 }]);
}, 30_000);

test('a garbage bearer gets 401 from both functions', async () => {
  for (const name of ['export-data', 'delete-account'] as const) {
    expect([name, (await call(name, 'Bearer not.a.jwt')).status]).toEqual([name, 401]);
  }
});

test('A’s delete removes the account and every row of A in the 22 tables, and leaves B alone', async () => {
  const response = await call('delete-account', `Bearer ${a.token}`);
  expect([response.status, await response.json()]).toEqual([200, { outcome: 'deleted' }]);

  for (const table of USER_TABLES) expect([table, await rowCount(table, a.id)]).toEqual([table, 0]);
  for (const table of USER_TABLES) expect([table, await rowCount(table, b.id)]).not.toEqual([table, 0]);
  expect((await serviceClient().auth.admin.getUserById(a.id)).error).not.toBeNull();
});

test('a second delete with A’s old token answers deleted', async () => {
  const response = await call('delete-account', `Bearer ${a.token}`);
  expect([response.status, await response.json()]).toEqual([200, { outcome: 'deleted' }]);
});

/** An access token's payload, unverified (the test only reads what Auth wrote). */
const claimsOf = (token: string): Record<string, unknown> => JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;

/** The token's `amr` entries, as Auth stamps them per session. */
const amrOf = (token: string): { method: unknown; timestamp: unknown }[] => {
  const { amr } = claimsOf(token);
  expect(Array.isArray(amr)).toBe(true);
  return amr as { method: unknown; timestamp: unknown }[];
};

/** The largest `amr` timestamp, in Unix seconds. */
const newestAmrAt = (token: string): number => Math.max(...amrOf(token).map(({ timestamp }) => (typeof timestamp === 'number' ? timestamp : Number.NaN)));

const accessToken = async (client: SupabaseClient<Database>): Promise<string> => (await client.auth.getSession()).data.session?.access_token ?? '';

describe('the sign-in time Auth stamps in the access token (`amr`), which delete-account reads', () => {
  test('a password sign-in token carries amr with a fresh timestamp, and a refresh keeps it', async () => {
    const email = uniqueEmail('amr-password');
    users.push(await createUser(email, PASSWORD));
    const client = anonClient();
    expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
    const token = await accessToken(client);

    const password = amrOf(token).find(({ method }) => method === 'password');
    expect(typeof password?.timestamp).toBe('number');
    expect(Math.abs(Number(password?.timestamp) - Date.now() / 1000)).toBeLessThan(60);

    // A refresh within the same second would mint the same token; wait so the new one is distinct.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const { data, error } = await client.auth.refreshSession();
    expect(error).toBeNull();
    const refreshed = data.session?.access_token ?? '';
    expect(refreshed).not.toBe(token);
    expect(newestAmrAt(refreshed)).toBe(newestAmrAt(token));
  });

  test('a sign-up code confirmation stamps amr', async () => {
    const email = uniqueEmail('amr-signup');
    const client = anonClient();
    expect((await client.auth.signUp({ email, password: PASSWORD })).error).toBeNull();
    const code = await latestEmailCode(email);
    const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'signup' });
    expect(error).toBeNull();
    if (data.user !== null) users.push(data.user.id);
    const token = data.session?.access_token ?? '';

    expect(Math.abs(newestAmrAt(token) - Date.now() / 1000)).toBeLessThan(60);
    for (const { method } of amrOf(token)) expect(typeof method === 'string' && method !== '').toBe(true);
  });

  /** A signed-in client whose session's sign-in is 11 minutes old, and that aged access token. */
  async function agedSession(label: string): Promise<{ email: string; client: SupabaseClient<Database>; token: string }> {
    const email = uniqueEmail(label);
    users.push(await createUser(email, PASSWORD));
    const client = anonClient();
    expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
    ageSignIn(await accessToken(client), 11);
    const { data, error } = await client.auth.refreshSession();
    expect(error).toBeNull();
    const token = data.session?.access_token ?? '';
    expect(Date.now() / 1000 - newestAmrAt(token)).toBeGreaterThan(600);
    return { email, client, token };
  }

  test('a password sign-in on a second, non-persisting client stamps a fresh amr and leaves the first session as it was', async () => {
    const first = await agedSession('amr-second-password');
    const second = anonClient();
    const { data, error } = await second.auth.signInWithPassword({ email: first.email, password: PASSWORD });
    expect(error).toBeNull();
    const fresh = data.session?.access_token ?? '';
    expect(Math.abs(newestAmrAt(fresh) - Date.now() / 1000)).toBeLessThan(60);

    expect(await accessToken(first.client)).toBe(first.token);
    expect(Date.now() / 1000 - newestAmrAt(first.token)).toBeGreaterThan(600);
  });

  test('an emailed code on a second client (signInWithOtp, shouldCreateUser false, then verifyOtp type email) stamps a fresh amr', async () => {
    const first = await agedSession('amr-second-code');
    const second = anonClient();
    const sent = await second.auth.signInWithOtp({ email: first.email, options: { shouldCreateUser: false } });
    expect(sent.error).toBeNull();
    // The `magic_link` template (no `locale` in this user's metadata, so the English branch) prints the code.
    expect((await latestEmail(first.email)).subject).toBe("Your Nimbo code to confirm it's you");
    const code = await latestEmailCode(first.email);
    const { data, error } = await second.auth.verifyOtp({ email: first.email, token: code, type: 'email' });
    expect(error).toBeNull();
    const fresh = data.session?.access_token ?? '';
    expect(Math.abs(newestAmrAt(fresh) - Date.now() / 1000)).toBeLessThan(60);
    const newest = amrOf(fresh).find(({ timestamp }) => timestamp === newestAmrAt(fresh));
    expect(newest?.method).toBe('otp');

    expect(await accessToken(first.client)).toBe(first.token);
  });

  test('signInWithOtp with shouldCreateUser false creates no user for an unknown email', async () => {
    const email = uniqueEmail('amr-unknown-otp');
    const { error } = await anonClient().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    expect(error).not.toBeNull();
    const listed = await serviceClient().auth.admin.listUsers({ perPage: 1000 });
    expect(listed.error).toBeNull();
    expect(listed.data.users.some((user) => user.email === email)).toBe(false);
  });

  test('reauthenticate() stamps no amr: after it and a refresh the newest timestamp is unchanged', async () => {
    const { client, token } = await agedSession('amr-reauthenticate');
    expect((await client.auth.reauthenticate()).error).toBeNull();
    // A refresh within the same second would mint the same token; wait so the new one is distinct.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const { data, error } = await client.auth.refreshSession();
    expect(error).toBeNull();
    expect(newestAmrAt(data.session?.access_token ?? '')).toBe(newestAmrAt(token));
  });
});

test('a session whose sign-in is 11 minutes old gets reauth_required, and a fresh sign-in deletes', async () => {
  const email = uniqueEmail('amr-aged');
  const id = await createUser(email, PASSWORD);
  users.push(id);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });

  ageSignIn(await accessToken(client), 11);
  const { data, error } = await client.auth.refreshSession();
  expect(error).toBeNull();
  const aged = data.session?.access_token ?? '';
  expect(Date.now() / 1000 - newestAmrAt(aged)).toBeGreaterThan(600);

  const refused = await call('delete-account', `Bearer ${aged}`);
  expect([refused.status, await refused.json()]).toEqual([401, { error: 'reauth_required' }]);
  expect((await serviceClient().auth.admin.getUserById(id)).error).toBeNull();

  const fresh = anonClient();
  expect(await signInWithEmail(email, PASSWORD, fresh)).toEqual({ ok: true });
  const deleted = await call('delete-account', `Bearer ${await accessToken(fresh)}`);
  expect([deleted.status, await deleted.json()]).toEqual([200, { outcome: 'deleted' }]);
  expect((await serviceClient().auth.admin.getUserById(id)).error).not.toBeNull();
});
