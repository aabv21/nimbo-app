// The account's data rights: thin wrappers over the `export-data` and `delete-account` functions (docs/api.md) that map
// every failure to a small error union the screens translate. Never throw.
import { FunctionsFetchError, FunctionsHttpError, isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

import type { Client } from '../auth/emailAuth';
import { canVerifyInPlace } from '../auth/reverify';
import type { VerifiedSession } from '../auth/reverify';
import { isRecord } from '../lib/guards';
import { localDate } from '../lib/localDate';
import { supabase } from '../lib/supabase';

export type AccountError = 'network' | 'unknown';

/**
 * `reauth`: this session can't make or confirm the deletion (no session, or a 401 Auth doesn't explain as a deleted
 * user), so the user signs in again and retries for a definite answer. `recent_sign_in`: the server wants a sign-in
 * newer than its window before it deletes. `verify`: the same, for an account that can confirm in place.
 */
export type DeleteFailure = { ok: false; error: AccountError | 'verify' | 'reauth' | 'recent_sign_in' };

function errorFrom(error: unknown): AccountError {
  if (error instanceof FunctionsFetchError || error instanceof TypeError || isAuthRetryableFetchError(error)) {
    return 'network';
  }
  return 'unknown';
}

function statusOf(error: unknown): number | undefined {
  return error instanceof FunctionsHttpError && error.context instanceof Response ? error.context.status : undefined;
}

/** The `error` word of a function's error body, or null when the body isn't one. */
async function errorWordOf(error: unknown): Promise<string | null> {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) return null;
  try {
    const body: unknown = await error.context.clone().json();
    return isRecord(body) && typeof body.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

/**
 * What Auth says about this very token (`GET /auth/v1/user`, no refresh): `gone` only for `user_not_found`, `exists`
 * for the session's own user, `network` when Auth can't be reached, `other` for anything else (an expired token, a
 * revoked session, another user).
 */
async function tokenUser(client: Client, session: VerifiedSession): Promise<'gone' | 'exists' | 'network' | 'other'> {
  const { data, error } = await client.auth.getUser(session.access_token);
  if (error === null) return data.user.id === session.user.id ? 'exists' : 'other';
  if (isAuthApiError(error) && error.code === 'user_not_found') return 'gone';
  return isAuthRetryableFetchError(error) ? 'network' : 'other';
}

/**
 * Which answers count as deleted: docs/app.md#account-deletion-on-the-phone. The token is read once and sent explicitly,
 * so a 401 and the Auth check are about the same token. `verified` is a fresh sign-in's session, sent instead of the
 * stored one; if even it is refused as stale, the sign-out path follows, so the user is never asked again in a loop.
 */
export async function deleteAccount(client: Client = supabase, verified?: VerifiedSession): Promise<{ ok: true } | DeleteFailure> {
  try {
    let session: VerifiedSession;
    let inPlace = false;
    if (verified === undefined) {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError !== null && isAuthRetryableFetchError(sessionError)) return { ok: false, error: 'network' };
      if (sessionData.session === null) return { ok: false, error: 'reauth' };
      session = sessionData.session;
      inPlace = canVerifyInPlace(sessionData.session.user);
    } else {
      session = verified;
    }
    const response = await client.functions.invoke<unknown>('delete-account', {
      body: {},
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (response.error === null) {
      return isRecord(response.data) && response.data.outcome === 'deleted' ? { ok: true } : { ok: false, error: 'unknown' };
    }
    if (statusOf(response.error) !== 401) return { ok: false, error: errorFrom(response.error) };
    if ((await errorWordOf(response.error)) === 'reauth_required') return { ok: false, error: inPlace ? 'verify' : 'recent_sign_in' };
    const status = await tokenUser(client, session);
    if (status === 'gone') return { ok: true };
    return { ok: false, error: status === 'network' ? 'network' : 'reauth' };
  } catch (error) {
    return { ok: false, error: errorFrom(error) };
  }
}

/**
 * Verify only, for a deletion whose answer never arrived: `gone` on `user_not_found`, `exists` for this same user,
 * `unknown` otherwise (no session, another user, Auth unreachable, an expired token).
 */
export async function verifyAccount(userId: string, client: Client = supabase): Promise<'gone' | 'exists' | 'unknown'> {
  try {
    const { session } = (await client.auth.getSession()).data;
    if (session === null || session.user.id !== userId) return 'unknown';
    const status = await tokenUser(client, session);
    return status === 'gone' || status === 'exists' ? status : 'unknown';
  } catch {
    return 'unknown';
  }
}

export type ExportFailure = { ok: false; error: AccountError | 'reauth' | 'over_quota' };

/**
 * The signed-in account's server data as the file's text. Only a version 1 document is written: anything else (a newer
 * function's answer, an error body) is `unknown`, never a file; a 401 is `reauth`, as for a deletion, and a 429 is
 * `over_quota` (the day's exports, counted on the device's local day, are spent).
 */
export async function exportData(client: Client = supabase, now: Date = new Date()): Promise<{ ok: true; json: string } | ExportFailure> {
  try {
    const response = await client.functions.invoke<unknown>('export-data', { body: { localDate: localDate(now) } });
    if (response.error !== null) {
      const status = statusOf(response.error);
      // A 401 is a session Auth refused (signed out elsewhere, expired, revoked): only signing in again helps.
      if (status === 401) return { ok: false, error: 'reauth' };
      if (status === 429) return { ok: false, error: 'over_quota' };
      return { ok: false, error: errorFrom(response.error) };
    }
    const body = response.data;
    if (!isRecord(body) || body.schemaVersion !== 1) return { ok: false, error: 'unknown' };
    // NOTE: the parsed body and its text are both in memory, fine up to a few MB of records; upgrade: write the response's raw text to the file (or stream it) once an export nears that.
    return { ok: true, json: JSON.stringify(body, null, 2) };
  } catch (error) {
    return { ok: false, error: errorFrom(error) };
  }
}

/** `nimbo-data-YYYY-MM-DD.json`, named after the device's local day. */
export function exportFileName(now: Date = new Date()): string {
  return `nimbo-data-${localDate(now)}.json`;
}
