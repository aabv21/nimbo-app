// Trusted contacts: who the user shares their record with, and the records others share with them. Online only: a
// grant is the server's to say, and nothing of another person is kept on this phone.
import { SHARE_MEMBER_VERSION, SHARE_PARTS, SHARE_VERSION } from '../account/consent';
import type { SharePart } from '../account/consent';
import type { Client } from '../auth/emailAuth';
import type { Locale } from '../i18n';
import { isRecord } from '../lib/guards';
import { toRequestErrorKind, toThrownErrorKind } from '../lib/requestResult';
import type { RequestErrorKind, RequestResult } from '../lib/requestResult';
import { supabase } from '../lib/supabase';
import { parseSharedRecord } from './sharedRecord';
import type { SharedCareDay, SharedCareDose, SharedCareMedication, SharedMoment, SharedRecord } from './sharedRecord';

/** The longest label and shared name the server takes. */
export const LABEL_MAX = 40;

/** `writer` also logs difficult moments in the care record, once both sides agreed to the text that says so. */
export type ContactRole = 'viewer' | 'writer';

export interface Contact {
  id: string;
  /** What the user calls this contact. */
  label: string;
  /** `invited`: the code is out and not used yet. */
  status: 'invited' | 'active';
  codeExpiresAt: string;
  acceptedAt: string | null;
  lastViewedAt: string | null;
  role: ContactRole;
  /** The grant is on this build's share text: it shows everything that text names. False for one made under an earlier text. */
  current: boolean;
  /** The parts this grant's text covers: a grant keeps what its own text named, so an earlier one still covers the earlier parts. */
  covers: Readonly<Record<SharePart, boolean>>;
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
const CONTACT_COLUMNS = 'id,owner_label,status,code_expires_at,accepted_at,last_viewed_at,role,owner_consent_version';

/** The user's live contacts and unexpired invitations, newest first. Ended ones are history the export keeps. */
export async function fetchContacts(client: Client = supabase, now: () => number = Date.now): Promise<RequestResult<Contact[]>> {
  try {
    const { data, error, status } = await client.from('care_contacts').select(CONTACT_COLUMNS).in('status', ['invited', 'active']).order('invited_at', { ascending: false });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    const contacts = data.flatMap((row): Contact[] => {
      if (row.status !== 'invited' && row.status !== 'active') return [];
      if (row.status === 'invited' && new Date(row.code_expires_at).getTime() <= now()) return [];
      return [
        {
          id: row.id,
          label: row.owner_label,
          status: row.status,
          codeExpiresAt: row.code_expires_at,
          acceptedAt: row.accepted_at,
          lastViewedAt: row.last_viewed_at,
          role: row.role === 'writer' ? 'writer' : 'viewer',
          // Versions are ISO dates, so they compare as text.
          current: row.owner_consent_version >= SHARE_VERSION,
          covers: { moments: row.owner_consent_version >= SHARE_PARTS.moments, daily: row.owner_consent_version >= SHARE_PARTS.daily },
        },
      ];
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
export async function inviteContact(label: string, sharedName: string, role: ContactRole, locale: Locale, client: Client = supabase): Promise<InviteResult> {
  try {
    const { data, error, status } = await client.rpc('invite_contact', { p_label: label, p_shared_name: sharedName, p_version: SHARE_VERSION, p_locale: locale, p_role: role });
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

/**
 * The owner sets what a contact can do, which records their consent to this build's share text for that contact: it is
 * also how a grant made under an earlier text gains what the new one names.
 */
export async function setContactRole(id: string, role: ContactRole, locale: Locale, client: Client = supabase): Promise<RequestResult<void>> {
  try {
    const { error, status } = await client.rpc('set_contact_role', { p_id: id, p_role: role, p_version: SHARE_VERSION, p_locale: locale });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return { ok: true, value: undefined };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The contact agrees to the text that says what writing in another person's record means. */
export async function acceptWriting(id: string, locale: Locale, client: Client = supabase): Promise<RequestResult<void>> {
  try {
    const { error, status } = await client.rpc('accept_writing', { p_id: id, p_version: SHARE_MEMBER_VERSION, p_locale: locale });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return { ok: true, value: undefined };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** A moment as the form holds it. The id is made on the phone, so the same moment sent again is saved once. */
export type MomentDraft = Omit<SharedMoment, 'mine'>;

/** `refused`: this grant cannot write (any more). `limit`: as many moments as one day allows. */
export type LogOutcome = 'saved' | 'refused' | 'limit';

/** Writes one moment in the record `grantId` shares. Online only: nothing is queued, so a failure leaves it with the caller. */
export async function logMoment(grantId: string, moment: MomentDraft, client: Client = supabase): Promise<RequestResult<LogOutcome>> {
  try {
    const { data, error, status } = await client.rpc('log_moment', {
      p_id: grantId,
      p_moment: {
        id: moment.id,
        local_date: moment.localDate,
        day_part: moment.dayPart,
        kinds: [...moment.kinds],
        distress: moment.distress,
        before: [...moment.before],
        helped: [...moment.helped],
        length: moment.length,
        note: moment.note,
      },
    });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (data !== 'saved' && data !== 'refused' && data !== 'limit') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** The owner removes any moment of their record, its author their own. False when nothing was removed. */
export async function removeMoment(momentId: string, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_moment', { p_moment_id: momentId });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** `closed`: the day is past the days a writer can still change. The other three are a moment's. */
export type DailyOutcome = LogOutcome | 'closed';

/** A day and the answers that changed: an answer left out stays as it is in the record, and null clears one. */
export type CareDayChange = { localDate: string } & Partial<Omit<SharedCareDay, 'localDate'>>;

/** Sets, on one day's sheet of the record `grantId` shares, only the answers `change` carries. Online only, like a moment. */
export async function saveCareDay(grantId: string, change: CareDayChange, client: Client = supabase): Promise<RequestResult<DailyOutcome>> {
  try {
    const day = {
      local_date: change.localDate,
      ...(change.sleep === undefined ? {} : { sleep: change.sleep }),
      ...(change.ate === undefined ? {} : { ate: change.ate }),
      ...(change.drank === undefined ? {} : { drank: change.drank }),
      ...(change.pain === undefined ? {} : { pain: change.pain }),
      ...(change.fell === undefined ? {} : { fell: change.fell }),
      ...(change.hitHead === undefined ? {} : { hit_head: change.hitHead }),
    };
    const { data, error, status } = await client.rpc('save_care_day', { p_id: grantId, p_day: day });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (data !== 'saved' && data !== 'refused' && data !== 'limit' && data !== 'closed') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** A writer removes a day's sheet while the day can still be changed. False when nothing was removed. */
export async function removeSharedCareDay(grantId: string, localDate: string, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_care_day', { p_local_date: localDate, p_id: grantId });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/**
 * An entry as the list sends it: its name, dose text and month replace what the record had. `id` is made on the phone.
 * `retired` is sent only by the two controls that move an entry off the list or back: a save without it leaves the entry
 * where it is, so a form opened before someone retired it does not put it back.
 */
export type CareMedicationDraft = Pick<SharedCareMedication, 'id' | 'name' | 'doseText' | 'sinceMonth'> & { retired?: boolean };

/** `full`: the list already holds its entries not retired. */
export type ListOutcome = LogOutcome | 'full';

export type DoseKey = Pick<SharedCareDose, 'medicationId' | 'localDate' | 'dayPart'>;

/** The body `save_care_medication` takes, for the owner's call and a contact's. */
export function medicationBody(entry: CareMedicationDraft): { id: string; name: string; dose_text: string | null; since_month: string | null; retired?: boolean } {
  return { id: entry.id, name: entry.name, dose_text: entry.doseText, since_month: entry.sinceMonth, ...(entry.retired === undefined ? {} : { retired: entry.retired }) };
}

export const isListOutcome = (value: unknown): value is ListOutcome => value === 'saved' || value === 'refused' || value === 'limit' || value === 'full';

/** Adds or replaces one entry of the list in the record `grantId` shares. Online only, like a moment. */
export async function saveSharedCareMedication(grantId: string, entry: CareMedicationDraft, client: Client = supabase): Promise<RequestResult<ListOutcome>> {
  try {
    const { data, error, status } = await client.rpc('save_care_medication', { p_medication: medicationBody(entry), p_id: grantId });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    return isListOutcome(data) ? { ok: true, value: data } : { ok: false, kind: 'unknown' };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** Sets the answer for one medicine, day and part of the day. `closed`: the day, or the entry, can no longer be noted. */
export async function logCareDose(grantId: string, dose: SharedCareDose, client: Client = supabase): Promise<RequestResult<DailyOutcome>> {
  try {
    const body = { medication_id: dose.medicationId, local_date: dose.localDate, day_part: dose.dayPart, status: dose.status };
    const { data, error, status } = await client.rpc('log_care_dose', { p_id: grantId, p_dose: body });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (data !== 'saved' && data !== 'refused' && data !== 'limit' && data !== 'closed') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}

/** A writer removes an answer while its day can still be changed. False when nothing was removed. */
export async function removeSharedCareDose(grantId: string, dose: DoseKey, client: Client = supabase): Promise<RequestResult<boolean>> {
  try {
    const { data, error, status } = await client.rpc('remove_care_dose', { p_medication_id: dose.medicationId, p_local_date: dose.localDate, p_day_part: dose.dayPart, p_id: grantId });
    if (error !== null) return { ok: false, kind: toRequestErrorKind(error, status) };
    if (typeof data !== 'boolean') return { ok: false, kind: 'unknown' };
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, kind: toThrownErrorKind(error) };
  }
}
