// `companion`'s call: the answered turns that fit its limits, the body checked with `isCompanionResponse`, and each
// error mapped to what the tab shows (docs/app.md#companion-srccompanion).
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../lib/database.types';
import { functionResponse } from '../lib/functionResponse';
import type { FunctionResponse } from '../lib/functionResponse';
import { deviceTimeZone } from '../lib/localDate';
import { supabase } from '../lib/supabase';
import type { ChatMessage } from './chatStore';
import { isCompanionResponse, isRecord, MAX_TURNS, RED_FLAG_KEYS, TOTAL_MAX_CHARS, TURN_MAX_CHARS } from './contract';
import type { ClientQuotaKind, CompanionRequest, CompanionResponse, Turn } from './contract';

type Client = SupabaseClient<Database>;

export type CompanionError = 'network' | 'over_quota' | 'unavailable' | 'ai_off' | 'consent_required' | 'unknown';

export type CompanionOutcome =
  /** `unchecked`: the body failed this version's checks but named red flags, so only those were kept and urgent care opens. */
  | { ok: true; result: CompanionResponse; unchecked?: true }
  | { ok: false; error: Exclude<CompanionError, 'over_quota'> }
  | { ok: false; error: 'over_quota'; quota: ClientQuotaKind; limit: number };

const chars = (text: string): string[] => Array.from(text);

/** A turn the model saw and answered, or the message being sent; a template line is the app's own words. */
function isTurn(message: ChatMessage): boolean {
  return message.template === null && (message.status === 'answered' || message.status === 'sent') && message.text.trim() !== '';
}

/**
 * The newest turns within the function's limits (12 turns, 500 characters each, 4,000 in all), starting with a user
 * turn. Red-flag, unsent and replaced exchanges never go back to the model.
 */
export function historyForRequest(chat: readonly ChatMessage[]): Turn[] {
  const kept: Turn[] = [];
  let total = 0;
  for (let index = chat.length - 1; index >= 0 && kept.length < MAX_TURNS; index -= 1) {
    const message = chat.at(index);
    if (message === undefined || !isTurn(message)) continue;
    const text = chars(message.text.trim()).slice(0, TURN_MAX_CHARS).join('');
    total += chars(text).length;
    if (total > TOTAL_MAX_CHARS) break;
    kept.unshift({ role: message.role, text });
  }
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
}

async function quotaOf(response: FunctionResponse): Promise<{ quota: ClientQuotaKind; limit: number } | null> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return null;
  }
  if (!isRecord(body) || (body.quota !== 'companion' && body.quota !== 'dictation')) return null;
  const { limit } = body;
  return typeof limit === 'number' && Number.isInteger(limit) && limit > 0 ? { quota: body.quota, limit } : null;
}

/** A 403's word: `consent_required` when the server says this build's AI consent is behind, else `ai_off` (an older server sends no body word). */
async function refusalOf(response: FunctionResponse): Promise<'ai_off' | 'consent_required'> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && body.error === 'consent_required' ? 'consent_required' : 'ai_off';
  } catch {
    return 'ai_off';
  }
}

async function failure(error: unknown): Promise<Extract<CompanionOutcome, { ok: false }>> {
  if (error instanceof FunctionsHttpError) {
    const response = functionResponse(error);
    switch (response?.status) {
      case 429: {
        const over = await quotaOf(response);
        return over === null ? { ok: false, error: 'unknown' } : { ok: false, error: 'over_quota', ...over };
      }
      case 403:
        return { ok: false, error: await refusalOf(response) };
      default:
        // A server-side failure is the companion being down; any other 4xx is a request this app got wrong.
        return { ok: false, error: response !== null && response.status >= 500 ? 'unavailable' : 'unknown' };
    }
  }
  // The gateway failed in front of the function.
  if (error instanceof FunctionsRelayError) return { ok: false, error: 'unavailable' };
  // An aborted request (the client's 45 s deadline) surfaces as a fetch error too.
  if (error instanceof FunctionsFetchError || error instanceof TypeError) return { ok: false, error: 'network' };
  return { ok: false, error: 'unknown' };
}

const isFlagKey = (value: string): value is CompanionResponse['redFlags'][number] => (RED_FLAG_KEYS as readonly string[]).includes(value);

/**
 * Safety under version skew: a body that fails the checks (a newer server's draft kind, intent or flag key) but names
 * red flags still opens urgent care, with the keys this version knows; null when it names none.
 */
function redFlagsOnly(body: unknown): CompanionOutcome | null {
  if (!isRecord(body) || !Array.isArray(body.redFlags) || body.redFlags.length === 0) return null;
  const flags: unknown[] = body.redFlags;
  if (!flags.every((flag): flag is string => typeof flag === 'string')) return null;
  const result: CompanionResponse = { reply: null, drafts: [], evidence: [], redFlags: flags.filter(isFlagKey), intent: 'other', guard: 'ok', replaced: null };
  return { ok: true, unchecked: true, result };
}

/** Never throws: every failure is an outcome, and a body this app version cannot check is `unknown` unless it names red flags. */
export async function askCompanion(input: CompanionRequest, client: Client = supabase): Promise<CompanionOutcome> {
  try {
    // NOTE: no idempotency key, so a reply lost on the way back costs the retry one more quota unit; upgrade: a request id the function remembers for a minute, if quota complaints show it.
    // The phone's zone rides along, so the server's "today" and the drafts follow the phone, not a stale profile.
    const response = await client.functions.invoke<unknown>('companion', { body: { ...input, timeZone: input.timeZone ?? deviceTimeZone() } });
    if (response.error !== null) return await failure(response.error);
    if (isCompanionResponse(response.data)) return { ok: true, result: response.data };
    return redFlagsOnly(response.data) ?? { ok: false, error: 'unknown' };
  } catch (error) {
    return failure(error);
  }
}
