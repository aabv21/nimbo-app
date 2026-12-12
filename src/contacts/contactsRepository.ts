// Trusted contacts: who the user shares their record with, and the records others share with them. Online only: a
// grant is the server's to say, and nothing of another person is kept on this phone.
import { SHARE_MEMBER_VERSION, SHARE_VERSION } from '../account/consent';
import type { Client } from '../auth/emailAuth';
import type { Locale } from '../i18n';
import { isRecord } from '../lib/guards';
import { toRequestErrorKind, toThrownErrorKind } from '../lib/requestResult';
import type { RequestErrorKind, RequestResult } from '../lib/requestResult';
import { supabase } from '../lib/supabase';
import { parseSharedRecord } from './sharedRecord';
import type { SharedRecord } from './sharedRecord';

/** The longest label and shared name the server takes. */
export const LABEL_MAX = 40;

export interface Contact {
  id: string;
  /** What the user calls this contact. */
  label: string;
  /** `invited`: the code is out and not used yet. */
  status: 'invited' | 'active';
  codeExpiresAt: string;
  acceptedAt: string | null;
  lastViewedAt: string | null;
}

export interface Invitation {
  id: string;
  /** Shown once: the server keeps only its hash. */
  code: string;
  expiresAt: string;
}

export interface SharedWithMe {
  id: string;
  /** The name the owner chose to show. */
  sharedName: string;
  since: string;
}

// The columns the owner is granted; row-level security scopes the read to their own rows.
const CONTACT_COLUMNS = 'id,owner_label,status,code_expires_at,accepted_at,last_viewed_at';

/** The user's live contacts and unexpired invitations, newest first. Ended ones are history the export keeps. */
export async function fetchContacts(client: Client = supabase, now: () => number = Date.now): Promise<RequestResult<Contact[]>> {
  try {
    const { data, error, status } = await client.from('care_contacts').select(CONTACT_COLUMNS).in('status', ['invited', 'active']).order('invited_at', { ascending: false });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    const contacts = data.flatMap((row): Contact[] => {
      if (row.status !== 'invited' && row.status !== 'active') return [];
      if (row.status === 'invited' && new Date(row.code_expires_at).getTime() <= now()) return [];
      return [{ id: row.id, label: row.owner_label, status: row.status, codeExpiresAt: row.code_expires_at, acceptedAt: row.accepted_at, lastViewedAt: row.last_viewed_at }];
    });
    return { ok: true, value: contacts };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `limit`: as many contacts and invitations as the server allows at once. `daily`: as many invitations as it allows in a day. */
export type InviteResult = { ok: true; value: Invitation } | { ok: false; kind: RequestErrorKind | 'limit' | 'daily' };

// The two refusals of `invite_contact` that are not failures.
const INVITE_REFUSALS: ReadonlyMap<string, 'limit' | 'daily'> = new Map([
  ['P0003', 'limit'],
  ['P0004', 'daily'],
]);

/** Records the user's consent to share, in `locale`, and answers the code to hand over. */
export async function inviteContact(label: string, sharedName: string, locale: Locale, client: Client = supabase): Promise<InviteResult> {
  try {
    const { data, error, status } = await client.rpc('invite_contact', { p_label: label, p_shared_name: sharedName, p_version: SHARE_VERSION, p_locale: locale });
    if (error !== null) return { ok: false, kind: INVITE_REFUSALS.get(error.code) ?? toRequestErrorKind(error, status) };
    if (!isRecord(data) || typeof data.id !== 'string' || typeof data.code !== 'string' || typeof data.expiresAt !== 'string') return { ok: false, kind: 'unknown' };
    return { ok: true, value: { id: data.id, code: data.code, expiresAt: data.expiresAt } };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner cancels an invitation or revokes; the contact leaves. Which one follows from who asks. A repeat succeeds. */
export async function endContact(id: string, client: Client = supabase): Promise<RequestResult<void>> {
  try {
    const { error, status } = await client.rpc('end_contact', { p_id: id });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return { ok: true, value: undefined };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `refused`: wrong, used, expired or the user's own code. `locked`: too many wrong codes today. */
export type AcceptOutcome = 'accepted' | 'refused' | 'locked';

/** Records the contact's consent, in `locale`, and takes the code as typed: any case, with or without its hyphen. */
export async function acceptInvite(code: string, locale: Locale, client: Client = supabase): Promise<RequestResult<AcceptOutcome>> {
  try {
    const { data, error, status } = await client.rpc('accept_invite', { p_code: code, p_version: SHARE_MEMBER_VERSION, p_locale: locale });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (data !== 'accepted' && data !== 'refused' && data !== 'locked') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

export async function fetchSharedWithMe(client: Client = supabase): Promise<RequestResult<SharedWithMe[]>> {
  try {
    const { data, error, status } = await client.rpc('shared_with_me');
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return { ok: true, value: data.map((row) => ({ id: row.id, sharedName: row.shared_name, since: row.since })) };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/**
 * The read-only summary of a record shared with the user; `null` when the grant is gone (revoked, left or never
 * theirs). Never cached: a revocation holds from the next read.
 */
export async function fetchSharedRecord(id: string, client: Client = supabase): Promise<RequestResult<SharedRecord | null>> {
  try {
    const { data, error, status } = await client.rpc('shared_record', { p_id: id });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (data === null) return { ok: true, value: null };
    const record = parseSharedRecord(data);
    return record === null ? { ok: false, kind: 'unknown' } : { ok: true, value: record };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}
