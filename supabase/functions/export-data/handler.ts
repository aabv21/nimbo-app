// Everything the server keeps about the caller as one JSON document, one `export` unit per export, five a day (docs/api.md#export-data).
// Reads with the caller's token (RLS applies), except usage_counters and the unit; logs carry only an outcome word.

import { isLocalDate } from '../_shared/companion/contract.ts';
import type { SupabaseEnv } from '../_shared/env.ts';
import { isRecord } from '../_shared/guards.ts';
import { bodyProblemReply, callerOf, fetchWithDeadline, readBodyCapped, reply } from '../_shared/http.ts';
import { consumeQuota, DAILY_LIMITS } from '../_shared/quota.ts';
import { POSTGREST_TIMEOUT_MS, RefusedSession, restJson, serviceHeaders, sessionRefused, UpstreamError, userHeaders } from '../_shared/rest.ts';

export type ExportDataDeps = { env: SupabaseEnv; fetch: typeof fetch; now?: () => number };

/** PostgREST's `max_rows` (1000 here); paging by rows received still reads all under a smaller hosted cap. */
export const PAGE = 1000;
/** The phone sends at most `{ "localDate": "YYYY-MM-DD" }`; anything past this is refused unread. */
export const MAX_BODY_BYTES = 256;
/** The file holds health data: no cache on the way may keep a copy. */
export const NO_STORE = { 'cache-control': 'no-store' } as const;

/** With EXCLUDED_TABLES, every `public` table with a `user_id`: the unit test checks they equal account.test.sql's pinned list. */
export const EXPORTED_TABLES = [
  'profiles',
  'episodes',
  'medications',
  'doses',
  'checkins',
  'habit_days',
  'agent_notes',
  'entitlements',
  'usage_counters',
  'signals',
  'push_tokens',
  'consent_events',
  'care_contacts',
  'care_access_log',
  'care_moments',
  'carer_checks',
  'care_days',
  'care_medications',
  'care_doses',
] as const;
/** Transient security and delivery data (an hour, or two days): not the user's records. */
export const EXCLUDED_TABLES = ['push_claims', 'push_claim_starts', 'push_tickets'] as const;

type Table = (typeof EXPORTED_TABLES)[number];
type Row = Record<string, unknown>;

export interface DataExport {
  schemaVersion: 1;
  exportedAt: string;
  termsVersion: string | null;
  aiConsentVersion: string | null;
  account: { email: string | null; createdAt: string | null; lastSignInAt: string | null; providers: string[] };
  profile: Row | null;
  episodes: Row[];
  medications: Row[];
  doses: Row[];
  checkins: Row[];
  habitDays: Row[];
  agentNotes: Row[];
  signals: Row[];
  entitlement: Row | null;
  usageCounters: Row[];
  consentEvents: Row[];
  /** Each registered phone without its push token or device secret hash, which are delivery credentials. */
  pushDevices: Row[];
  /** Who the user shares their record with, by the label they gave; never the contact's id or the code. */
  trustedContacts: Row[];
  /** The days each trusted contact read the record. */
  contactAccessLog: Row[];
  /** The difficult moments trusted contacts wrote in the user's care record, by the label of who wrote each. */
  careMoments: Row[];
  careDays: Row[];
  /** The care record's medication list and the answers noted for it, by the label of who saved each last. */
  careMedications: Row[];
  careDoses: Row[];
  /** The user's own weekly checks as someone who accompanies another person. */
  carerChecks: Row[];
  /** The records others share with the user, by the name each owner chose to show; none of their data. */
  sharedWithMe: Row[];
}

// The select string never names `token` or `device_secret_hash`, so neither leaves the database.
const PUSH_DEVICE_COLUMNS = 'user_id,platform,updated_at';
// The columns the owner is granted: neither the code's hash nor what is the contact's own (their id, their language).
const CONTACT_COLUMNS =
  'id,user_id,owner_label,status,role,code_expires_at,invited_at,accepted_at,ended_at,last_viewed_at,owner_consent_version,owner_locale,member_consent_version';

// The columns the owner is granted: every one but the grant that wrote the moment.
const MOMENT_COLUMNS = 'id,user_id,author_label,local_date,day_part,kinds,distress,before,helped,length,note,created_at';
// Likewise for a daily sheet: every column but the grant that saved it last.
const DAY_COLUMNS = 'user_id,local_date,author_label,sleep,ate,drank,pain,fell,hit_head,updated_at';
// And for the care record's list and its answers.
const CARE_MEDICATION_COLUMNS = 'id,user_id,author_label,name,dose_text,since_month,retired_on,created_at,updated_at';
const CARE_DOSE_COLUMNS = 'medication_id,local_date,day_part,user_id,status,author_label,updated_at';

/** Each table's columns and stable order; `usage_counters` is the one read with the service role. */
const READS = new Map<Table, { select: string; order: string; service?: true }>([
  ['profiles', { select: '*', order: 'user_id' }],
  ['episodes', { select: '*', order: 'started_at,id' }],
  ['medications', { select: '*', order: 'created_at,id' }],
  ['doses', { select: '*', order: 'taken_at,id' }],
  ['checkins', { select: '*', order: 'local_date' }],
  ['habit_days', { select: '*', order: 'local_date' }],
  ['agent_notes', { select: '*', order: 'created_at,id' }],
  ['entitlements', { select: '*', order: 'user_id' }],
  ['usage_counters', { select: '*', order: 'day,kind', service: true }],
  ['signals', { select: '*', order: 'computed_at,id' }],
  // `token` only orders (unique per user), so paging is stable; it is never selected.
  ['push_tokens', { select: PUSH_DEVICE_COLUMNS, order: 'updated_at,platform,token' }],
  ['consent_events', { select: '*', order: 'created_at,id' }],
  ['care_contacts', { select: CONTACT_COLUMNS, order: 'invited_at,id' }],
  ['care_access_log', { select: '*', order: 'viewed_on,contact_id' }],
  ['care_moments', { select: MOMENT_COLUMNS, order: 'local_date,created_at,id' }],
  ['carer_checks', { select: '*', order: 'local_date' }],
  ['care_days', { select: DAY_COLUMNS, order: 'local_date' }],
  ['care_medications', { select: CARE_MEDICATION_COLUMNS, order: 'created_at,id' }],
  ['care_doses', { select: CARE_DOSE_COLUMNS, order: 'local_date,day_part,medication_id' }],
]);

type Context = { env: SupabaseEnv; fetchFn: typeof fetch; auth: string; userId: string };

/** Every row of `table` with `user_id = caller`, in a stable order, page by page until an empty page. */
async function readAll(context: Context, table: Table): Promise<Row[]> {
  const { env, fetchFn, auth, userId } = context;
  const read = READS.get(table);
  if (read === undefined) throw new UpstreamError(`${table}: no read`);
  const { select, order, service } = read;
  const headers = service === true ? serviceHeaders(env) : userHeaders(env, auth);
  const base = `${env.supabaseUrl}/rest/v1/${table}?select=${encodeURIComponent(select)}&user_id=eq.${userId}&order=${order}`;
  const rows: Row[] = [];
  for (let offset = 0; ; ) {
    const page = await restJson(fetchFn, `${base}&limit=${String(PAGE)}&offset=${String(offset)}`, { headers });
    if (!Array.isArray(page)) throw new UpstreamError(`${table}: not a list`);
    if (page.length === 0) return rows;
    for (const row of page as unknown[]) {
      // RLS (or the filter, for the service read) already scopes every read; this keeps a mistake out of the file.
      if (isRecord(row) && row.user_id === userId) rows.push(row);
    }
    offset += page.length;
  }
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/**
 * The records shared with the caller, as `shared_with_me()` answers their own token: the grant's id, the name the
 * owner chose and since when. The caller cannot select those rows, and nothing of the owner's record is read.
 */
async function readSharedWithMe(context: Context): Promise<Row[]> {
  const rows = await restJson(context.fetchFn, `${context.env.supabaseUrl}/rest/v1/rpc/shared_with_me`, {
    method: 'POST',
    headers: { ...userHeaders(context.env, context.auth), 'content-type': 'application/json' },
    body: '{}',
  });
  if (!Array.isArray(rows)) throw new UpstreamError('shared_with_me: not a list');
  return (rows as unknown[]).filter(isRecord).map((row) => ({ id: row.id, shared_name: row.shared_name, since: row.since }));
}

/** The caller's auth record, as Auth answers it for their own token; `RefusedSession` when Auth refuses that session. */
async function accountOf(context: Context): Promise<DataExport['account']> {
  const response = await fetchWithDeadline(
    context.fetchFn,
    `${context.env.supabaseUrl}/auth/v1/user`,
    { headers: userHeaders(context.env, context.auth) },
    POSTGREST_TIMEOUT_MS,
  );
  let user: unknown = null;
  try {
    user = await response.json();
  } catch {
    user = null;
  }
  if (sessionRefused(response.status, user)) throw new RefusedSession();
  if (!response.ok) throw new UpstreamError(`auth user: HTTP ${String(response.status)}`);
  if (!isRecord(user) || typeof user.id !== 'string' || user.id.toLowerCase() !== context.userId) {
    throw new UpstreamError('auth user: not the caller');
  }
  const providers = isRecord(user.app_metadata) && Array.isArray(user.app_metadata.providers) ? (user.app_metadata.providers as unknown[]) : [];
  return {
    email: textOrNull(user.email),
    createdAt: textOrNull(user.created_at),
    lastSignInAt: textOrNull(user.last_sign_in_at),
    providers: providers.filter((provider): provider is string => typeof provider === 'string'),
  };
}

/**
 * The day the unit counts on: the phone's local day, as for the companion's units, else the UTC day (an older build
 * sends `{}`). `consume_quota` itself moves a day over one off the UTC date to the UTC day.
 */
function quotaDayOf(text: string, now: number): string {
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return isRecord(body) && isLocalDate(body.localDate) ? body.localDate : new Date(now).toISOString().slice(0, 10);
}

export async function handleExportData(request: Request, deps: ExportDataDeps): Promise<Response> {
  const now = deps.now ?? Date.now;
  if (request.method !== 'POST') return reply('invalid', 405, { error: 'method_not_allowed' });
  const caller = callerOf(request);
  if (caller === null) return reply('invalid', 401, { error: 'unauthorized' });
  const body = await readBodyCapped(request, MAX_BODY_BYTES);
  if (!body.ok) return bodyProblemReply(body.reason);

  const context: Context = { env: deps.env, fetchFn: deps.fetch, auth: caller.auth, userId: caller.userId };
  try {
    // Auth first, so a refused session spends nothing; then the unit, so a refused one reads nothing.
    const account = await accountOf(context);
    if (!(await consumeQuota(deps.env, deps.fetch, caller.userId, 'export', DAILY_LIMITS.export, quotaDayOf(body.text, now())))) {
      const kind = 'export';
      const limit = DAILY_LIMITS.export;
      return reply('over_quota', 429, { error: 'over_quota', quota: kind, limit });
    }
    const tables = await Promise.all(EXPORTED_TABLES.map(async (table) => [table, await readAll(context, table)] as const));
    const sharedWithMe = await readSharedWithMe(context);
    const rows = new Map<Table, Row[]>(tables);
    const of = (table: Table): Row[] => rows.get(table) ?? [];
    const profile = of('profiles')[0] ?? null;
    const exported: DataExport = {
      schemaVersion: 1,
      exportedAt: new Date(now()).toISOString(),
      termsVersion: textOrNull(profile?.terms_version),
      aiConsentVersion: textOrNull(profile?.ai_consent_version),
      account,
      profile,
      episodes: of('episodes'),
      medications: of('medications'),
      doses: of('doses'),
      checkins: of('checkins'),
      habitDays: of('habit_days'),
      agentNotes: of('agent_notes'),
      signals: of('signals'),
      entitlement: of('entitlements')[0] ?? null,
      usageCounters: of('usage_counters'),
      consentEvents: of('consent_events'),
      pushDevices: of('push_tokens'),
      trustedContacts: of('care_contacts'),
      contactAccessLog: of('care_access_log'),
      careMoments: of('care_moments'),
      carerChecks: of('carer_checks'),
      careDays: of('care_days'),
      careMedications: of('care_medications'),
      careDoses: of('care_doses'),
      sharedWithMe,
    };
    return reply('exported', 200, exported, {}, NO_STORE);
  } catch (error) {
    if (error instanceof RefusedSession) return reply('refused', 401, { error: 'unauthorized' });
    return reply('error', 500, { error: 'internal' });
  }
}
