// The daily quotas (the AI units and the export), counted per user, kind and local day by `public.consume_quota`
// (service role only, so a client can neither spend nor read another user's counter).

import type { SupabaseEnv } from './env.ts';
import { POSTGREST_TIMEOUT_MS, restJson, serviceHeaders } from './rest.ts';

/**
 * `screen` is the companion's input screen (Jev, then Haiku), spent on every message before the others; `export` is
 * `export-data`'s full read, not an AI unit.
 */
export type QuotaKind = 'companion' | 'dictation' | 'screen' | 'export' | 'invite_code' | 'care_moment' | 'care_entry';

// NOTE: one tier; `screen` must stay at or above every tier's companion limit, or the keyword screen alone guards the rest; upgrade: per-tier limits with a test of that order, when premium limits are named.
// `invite_code` is counted in the database by `accept_invite` (wrong invitation codes), `care_moment` by `log_moment`
// (the moments a contact writes in a day) and `care_entry` by `save_care_day` (a caller's saves in a care record's daily
// part), not by a function here.
export const DAILY_LIMITS: Readonly<Record<QuotaKind, number>> = { companion: 40, dictation: 20, screen: 200, export: 5, invite_code: 5, care_moment: 30, care_entry: 200 };

/**
 * Spends one unit of `kind` on `day`, the app's local day (the database counts on the UTC day when
 * it is over a day off). True only when the database answers exactly `true`; throws when the RPC fails
 * or `timeoutMs` passes.
 */
export async function consumeQuota(
  env: SupabaseEnv,
  fetchFn: typeof fetch,
  userId: string,
  kind: QuotaKind,
  limit: number,
  day: string,
  timeoutMs = POSTGREST_TIMEOUT_MS,
): Promise<boolean> {
  const allowed = await restJson(
    fetchFn,
    `${env.supabaseUrl}/rest/v1/rpc/consume_quota`,
    {
      method: 'POST',
      headers: { ...serviceHeaders(env), 'content-type': 'application/json' },
      body: JSON.stringify({ p_user_id: userId, p_kind: kind, p_limit: limit, p_day: day }),
    },
    timeoutMs,
  );
  return allowed === true;
}
