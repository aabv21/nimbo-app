/** @jest-environment node */
// The monitor per user's `following`: someone with nothing that declares signals gets nothing, a user with nothing known
// fails alone, and a run with no signals to compute asks for no forecast.
import { readCases } from '../../_shared/__tests__/cases.ts';
import { type Call, fakeFetch, json } from '../../_shared/__tests__/fakeFetch.ts';
import { type ConditionPack, followedPack } from '../../_shared/condition/index.ts';
import { checkinOnly } from '../../_shared/condition/__tests__/fixtureCondition.ts';
import { handleMonitor, type MonitorEnv } from '../handler.ts';

const { jest } = import.meta;
const SECRET = 'monitor-secret-monitor-secret-monitor';
const ENV: MonitorEnv = {
  supabaseUrl: 'http://supabase.test',
  anonKey: 'anon-test',
  serviceRoleKey: 'service-role-test',
  openMeteoUrl: 'http://meteo.test',
  openMeteoApiKey: '',
  expoPushUrl: 'http://expo.test/--/api/v2/push',
  expoAccessToken: '',
  monitorSecret: SECRET,
};
const NOW = Date.parse('2026-11-27T13:05:00Z');
const USER_A = '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41';
const USER_B = '8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c42';
const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Fixture S01: Bogota at 08:05, weather a known trigger, a 6.5 hPa drop to the same hour tomorrow; a pressure signal for both users.
type S01 = { id: string; input: { user: { onboardedAt: string; checkins: unknown[]; pressure: { hours: string[]; hPa: number[] } } } };
const s01 = readCases<S01>('signals-cases.json').cases.find((entry) => entry.id.startsWith('S01'));
if (s01 === undefined) throw new Error('fixture S01 is missing');
const S01_USER = s01.input.user;

const target = (userId: string, following: string[]) => ({
  user_id: userId,
  timezone: 'America/Bogota',
  notify_start: '08:00:00',
  notify_end: '21:00:00',
  notify_daily_cap: 2,
  lock_screen_detail: false,
  language: null,
  coarse_lat: 4.6,
  coarse_lon: -74.1,
  known_triggers: ['weather'],
  following,
});
const inputs = {
  timeZone: 'America/Bogota',
  knownTriggers: ['weather'],
  onboardedAt: S01_USER.onboardedAt,
  hasLocation: true,
  episodes: [],
  checkins: S01_USER.checkins,
  doses: [],
  medications: [],
};
const forecast = { utc_offset_seconds: 0, hourly: { time: S01_USER.pressure.hours.map((hour) => hour.slice(0, 16)), pressure_msl: S01_USER.pressure.hPa } };

const bodyOf = (call: Call): Record<string, unknown> => JSON.parse(call.body ?? '{}') as Record<string, unknown>;

/** The neighbouring handler tests' world, cut to two due users who both raise S01's pressure signal. */
function world(following: Record<string, string[]>) {
  const { fetch, calls } = fakeFetch((call) => {
    const { host, pathname, searchParams } = call.url;
    if (host === 'meteo.test') return json(200, forecast);
    if (host === 'expo.test') return json(200, { data: (JSON.parse(call.body ?? '[]') as unknown[]).map((_, index) => ({ status: 'ok', id: `ticket-${String(index)}` })) });
    if (pathname === '/rest/v1/weather_cache') return call.method === 'GET' ? json(200, []) : new Response(null, { status: 201 });
    const userId = String(bodyOf(call).p_user_id);
    switch (pathname.replace('/rest/v1/rpc/', '')) {
      case 'push_receipts_due':
        return json(200, []);
      case 'monitor_targets':
        return json(200, searchParams.get('offset') === '0' ? Object.entries(following).map(([userId, ids]) => target(userId, ids)) : []);
      case 'record_inputs':
        return json(200, inputs);
      case 'save_signals':
        return json(200, []);
      case 'claim_signal_push':
        return json(200, [{ signal_id: '5e1a0000-0000-4000-8000-000000000001', token: `ExponentPushToken[${userId === USER_A ? 'a' : 'b'}]`, language: 'en' }]);
      case 'save_push_tickets':
        return new Response(null, { status: 204 });
      default:
        return json(404, { message: 'no route' });
    }
  });
  return { fetch, calls };
}

/** The registry, plus the fixture pack under its own id. */
const resolvePack = (following: readonly string[]): ConditionPack | null => (following.includes(checkinOnly.id) ? checkinOnly : followedPack(following));

async function run(a: string[], b: string[]) {
  const { fetch, calls } = world({ [USER_A]: a, [USER_B]: b });
  const request = new Request('http://functions.test/monitor', { method: 'POST', headers: { 'x-webhook-secret': SECRET }, body: '{}' });
  const response = await handleMonitor(request, { env: ENV, fetch, now: () => NOW, resolvePack });
  return { status: response.status, body: (await response.json()) as Record<string, number>, calls };
}

/** The users each service-role RPC named, by RPC. */
const usersOf = (calls: Call[], name: string): unknown[] => calls.filter((call) => call.url.pathname === `/rest/v1/rpc/${name}`).map((call) => bodyOf(call).p_user_id);
const sends = (calls: Call[]): unknown[] => calls.filter((call) => call.url.pathname.endsWith('/send')).map((call) => JSON.parse(call.body ?? '[]') as unknown);
const weatherCalls = (calls: Call[]): Call[] => calls.filter((call) => call.url.host === 'meteo.test' || call.url.pathname === '/rest/v1/weather_cache');

let logged: string[];
beforeEach(() => {
  logged = [];
  const capture = (...args: unknown[]): void => {
    logged.push(args.map(String).join(' '));
  };
  jest.spyOn(console, 'info').mockImplementation(capture);
  jest.spyOn(console, 'warn').mockImplementation(capture);
});
afterEach(() => {
  jest.restoreAllMocks();
});

test('a user whose condition declares no signals gets no signal and no push', async () => {
  const { status, body, calls } = await run([checkinOnly.id], ['migraine']);
  expect(status).toBe(200);
  // A appears in `targets` only: `skipped` stays the budget and zone count a later run picks up.
  expect(body).toEqual({ outcome: 'done', targets: 2, evaluated: 1, skipped: 0, failed: 0, signals: 1, pushed: 1, weather_fetches: 1, receipts_checked: 0, tokens_removed: 0 });
  for (const name of ['record_inputs', 'save_signals', 'claim_signal_push', 'save_push_tickets']) expect(usersOf(calls, name)).toEqual([USER_B]);
  expect(sends(calls)).toEqual([[{ to: 'ExponentPushToken[b]', title: 'You have a note from Nimbo', data: { url: '/today' }, channelId: 'signals', sound: 'default' }]]);
});

test('a user with nothing this code knows fails alone and is never served as migraine', async () => {
  const { status, body, calls } = await run(['alzheimer'], ['migraine']);
  expect(status).toBe(200);
  expect(body).toMatchObject({ targets: 2, evaluated: 1, skipped: 0, failed: 1, pushed: 1 });
  expect(usersOf(calls, 'record_inputs')).toEqual([USER_B]);
  expect(usersOf(calls, 'claim_signal_push')).toEqual([USER_B]);
  // The run's log line counts the failed user, with no user id and no condition id.
  expect(JSON.parse(logged.at(-1) ?? '{}')).toMatchObject({ outcome: 'done', failed: '1', evaluated: '1' });
  for (const line of logged) expect(line).not.toMatch(/alzheimer/);
  for (const line of logged) expect(line).not.toMatch(UUID_ANYWHERE);
});

test('an id from a newer app beside a known one does not cost the user their signals', async () => {
  const { body } = await run(['a_newer_condition', 'migraine'], ['migraine']);
  expect(body).toMatchObject({ targets: 2, evaluated: 2, failed: 0, pushed: 2 });
});

test('users with nothing that declares signals fetch no weather while migraine stays registered', async () => {
  const { body, calls } = await run([checkinOnly.id], [checkinOnly.id]);
  expect(body).toEqual({ outcome: 'done', targets: 2, evaluated: 0, skipped: 0, failed: 0, signals: 0, pushed: 0, weather_fetches: 0, receipts_checked: 0, tokens_removed: 0 });
  expect(weatherCalls(calls)).toEqual([]);
  expect(usersOf(calls, 'record_inputs')).toEqual([]);
});

// The second registered condition, through the registry itself.
test('someone who follows brain health alone gets no signal, no forecast and no push', async () => {
  const { status, body, calls } = await run(['brain_health'], ['migraine']);
  expect(status).toBe(200);
  expect(body).toMatchObject({ targets: 2, evaluated: 1, skipped: 0, failed: 0, pushed: 1 });
  for (const name of ['record_inputs', 'save_signals', 'claim_signal_push', 'save_push_tickets']) expect(usersOf(calls, name)).toEqual([USER_B]);
});

test.each([[['care_record']], [['caregiving']], [['care_record', 'caregiving']]])('someone who follows %j is a target with nothing computed, stored or pushed', async (following) => {
  const { status, body, calls } = await run(following, ['migraine']);
  expect(status).toBe(200);
  expect(body).toMatchObject({ targets: 2, evaluated: 1, skipped: 0, failed: 0, pushed: 1 });
  for (const name of ['record_inputs', 'save_signals', 'claim_signal_push', 'save_push_tickets']) expect(usersOf(calls, name)).toEqual([USER_B]);
});

test('following brain health as well as migraine costs nobody their signals', async () => {
  const { body } = await run(['migraine', 'brain_health'], ['brain_health', 'migraine']);
  expect(body).toMatchObject({ targets: 2, evaluated: 2, failed: 0, pushed: 2 });
});
