/** @jest-environment node */
// `companion` by what the caller follows: nothing with the companion is refused before any provider hears the message,
// nothing known is a server error and never a migraine answer, and migraine is served as before.
import { json } from '../../_shared/__tests__/fakeFetch.ts';
import { fakePostgrest, SUPABASE_URL } from '../../_shared/companion/__tests__/fakePostgrest.ts';
import { companionTools } from '../../_shared/companion/tools.ts';
import { MODULE_NEEDS, packFor, requireModules } from '../../_shared/condition/index.ts';
import { checkinOnly } from '../../_shared/condition/__tests__/fixtureCondition.ts';
import { COMPANION_MODEL } from '../../_shared/models.ts';
import { type CompanionDeps, handleCompanion } from '../handler.ts';
import { jevAnswersWith } from '../../../../integration/mockServices.ts';

const { jest } = import.meta;
const USER_ID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-11-27T17:00:00.000Z');
const migraine = requireModules(packFor('migraine'), ...MODULE_NEEDS.companion, 'companion');

const base64url = (text: string): string => Buffer.from(text).toString('base64url');
const bearer = `Bearer ${base64url('{"alg":"HS256"}')}.${base64url(JSON.stringify({ sub: USER_ID }))}.sig`;

const message = (content: unknown[], stopReason: string) => ({ type: 'message', role: 'assistant', stop_reason: stopReason, content, usage: { input_tokens: 10, output_tokens: 5 } });
const SONNET = [
  message([{ type: 'tool_use', id: 'toolu_1', name: 'get_cabinet', input: {} }], 'tool_use'),
  message([{ type: 'text', text: 'Your cabinet has one medication.' }], 'end_turn'),
];

/** The neighbouring handler tests' world, cut to one cabinet question: the calls it gets, by kind. */
function world(following: readonly string[] = ['migraine']) {
  const quotaCalls: string[] = [];
  const sonnetBodies: Record<string, unknown>[] = [];
  const sonnet = [...SONNET];
  const tables = {
    profiles: [{ user_id: USER_ID, timezone: 'America/Bogota', ai_enabled: true, ai_consent_version: '2026-12-01', following }],
    consent_texts: [{ kind: 'ai', version: '2026-12-01' }],
    episodes: [],
    medications: [
      { id: '00000000-0000-4000-8000-000000000101', name: 'Sumatriptan', kind: 'acute', form: 'oral', class: 'triptan', dose_text: '50 mg', min_interval_minutes: 120, archived_at: null, created_at: '2026-01-01T00:00:00Z' },
    ],
    doses: [],
    agent_notes: [],
  };
  const { fetch, calls } = fakePostgrest(
    tables,
    {
      has_premium: () => json(200, false),
      consume_quota: (args) => {
        quotaCalls.push(String(args.p_kind));
        return json(200, true);
      },
    },
    (url, init) => {
      const body = JSON.parse(typeof init.body === 'string' ? init.body : 'null') as Record<string, unknown>;
      if (url.host === 'typesafe.test') return json(200, jevAnswersWith(body, {}));
      if (body.model !== COMPANION_MODEL) return json(500, {});
      sonnetBodies.push(body);
      const next = sonnet.shift();
      return next === undefined ? json(500, {}) : json(200, next);
    },
  );
  const deps: CompanionDeps = {
    env: {
      supabaseUrl: SUPABASE_URL,
      anonKey: 'anon-key',
      serviceRoleKey: 'service-key',
      typesafeApiKey: 'typesafe-key',
      typesafeBaseUrl: 'http://typesafe.test',
      anthropicApiKey: 'anthropic-key',
      anthropicBaseUrl: 'http://anthropic.test',
    },
    fetch,
    now: () => NOW,
    rand: () => 0.5,
  };
  return { deps, calls, quotaCalls, sonnetBodies };
}

async function ask(deps: CompanionDeps) {
  const request = new Request('http://functions.test/companion', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: bearer },
    body: JSON.stringify({ mode: 'chat', locale: 'en', localDate: '2026-11-27', input: 'text', messages: [{ role: 'user', text: 'What is in my cabinet?' }] }),
  });
  const response = await handleCompanion(request, deps);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

let logged: Record<string, string>[] = [];
beforeEach(() => {
  logged = [];
  jest.spyOn(console, 'info').mockImplementation((line: unknown) => {
    logged.push(JSON.parse(String(line)) as Record<string, string>);
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

/** Neither TypeSafe nor Anthropic got a request: the person's text went nowhere. */
const providersCalled = (calls: readonly { url: URL }[]): string[] => calls.map((call) => call.url.host).filter((host) => host === 'typesafe.test' || host === 'anthropic.test');

test('following nothing with the companion gets 403 ai_off and no model call', async () => {
  const w = world([checkinOnly.id]);
  w.deps.resolvePack = (following) => (following.includes(checkinOnly.id) ? checkinOnly : null);
  expect(await ask(w.deps)).toEqual({ status: 403, body: { error: 'ai_off' } });
  // The screening unit is spent beside the profile read, as for any refused request.
  expect(w.quotaCalls).toEqual(['screen']);
  expect(providersCalled(w.calls)).toEqual([]);
});

test.each([[['alzheimer']], [[]]])('following %j, nothing this code knows, is a server error, never a migraine answer', async (following) => {
  const w = world(following);
  expect(await ask(w.deps)).toEqual({ status: 503, body: { error: 'unavailable' } });
  // The screening unit is spent beside the profile read, as for any refused request.
  expect(w.quotaCalls).toEqual(['screen']);
  expect(providersCalled(w.calls)).toEqual([]);
  // The outcome and the stage only: never what the person follows.
  expect(logged).toEqual([{ outcome: 'unavailable', stage: 'condition' }]);
});

test('an id from a newer app beside migraine does not cost the person the companion', async () => {
  expect((await ask(world(['a_newer_condition', 'migraine']).deps)).status).toBe(200);
});

test('migraine is served as before', async () => {
  const w = world();
  const result = await ask(w.deps);
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({ reply: 'Your cabinet has one medication.', guard: 'ok', replaced: null, redFlags: [], drafts: [] });
  expect(w.quotaCalls).toEqual(['screen', 'companion']);
  expect(w.sonnetBodies).toHaveLength(2);
  for (const body of w.sonnetBodies) expect(body.tools).toEqual(companionTools(migraine));
  expect(logged.at(-1)).toMatchObject({ outcome: 'answered', rounds: '1', guard_source: 'jev' });
});

// The second registered condition, through the registry itself.
test('following brain health alone has no companion: 403 ai_off, and the text goes to no provider', async () => {
  const w = world(['brain_health']);
  expect(await ask(w.deps)).toEqual({ status: 403, body: { error: 'ai_off' } });
  expect(providersCalled(w.calls)).toEqual([]);
});

// Neither the care record nor caring for someone brings the companion: alone or together, no provider hears a word.
test.each([[['care_record']], [['caregiving']], [['care_record', 'caregiving', 'brain_health']]])('following %j has no companion: 403 ai_off, and the text goes to no provider', async (following) => {
  const w = world(following);
  expect(await ask(w.deps)).toEqual({ status: 403, body: { error: 'ai_off' } });
  expect(providersCalled(w.calls)).toEqual([]);
});

test('following migraine and brain health is served as migraine is, with the same tool list byte for byte', async () => {
  const w = world(['brain_health', 'migraine']);
  const result = await ask(w.deps);
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({ reply: 'Your cabinet has one medication.', guard: 'ok', redFlags: [] });
  expect(w.sonnetBodies).toHaveLength(2);
  for (const body of w.sonnetBodies) expect(JSON.stringify(body.tools)).toBe(JSON.stringify(companionTools(migraine)));
});
