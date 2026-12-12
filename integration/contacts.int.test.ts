// The trusted-contacts repository against the running local stack, with two real sessions: invite, accept, read the
// summary, see the look on the owner's side, and lose access the moment it is removed.

import { signInWithEmail } from '../src/auth/emailAuth';
import { fetchCareLog } from '../src/care/careLogRepository';
import { acceptInvite, acceptWriting, endContact, fetchContacts, fetchSharedRecord, fetchSharedWithMe, inviteContact, logMoment, removeMoment, setContactRole } from '../src/contacts/contactsRepository';
import type { MomentDraft } from '../src/contacts/contactsRepository';
import { anonClient, createUser, deleteUser, loadIntegrationEnv, serviceClient, uniqueEmail } from './helpers';

loadIntegrationEnv();

const PASSWORD = 'Password123!';
const users: string[] = [];

type Session = { client: ReturnType<typeof anonClient>; id: string };

/** A signed-in, onboarded user who follows `following`. */
async function onboarded(label: string, following: string[]): Promise<Session> {
  const email = uniqueEmail(label);
  const id = await createUser(email, PASSWORD);
  users.push(id);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
  expect((await client.rpc('accept_terms', { p_adult: true, p_boundary: true, p_health: true, p_version: '2026-12-01', p_locale: 'en' })).error).toBeNull();
  expect((await client.from('profiles').update({ following }).eq('user_id', id)).error).toBeNull();
  expect((await client.rpc('complete_onboarding')).error).toBeNull();
  return { client, id };
}

afterAll(async () => {
  await Promise.all(users.map((id) => deleteUser(id)));
});

test('an owner shares their record with a contact, sees them look, and removes the access', async () => {
  const owner = await onboarded('contacts-owner', ['migraine', 'brain_health']);
  const contact = await onboarded('contacts-member', ['brain_health']);
  const today = new Date().toISOString().slice(0, 10);
  expect((await owner.client.rpc('save_medication', { p_id: crypto.randomUUID(), p_fields: { name: 'Sumatriptan', kind: 'acute', form: 'oral', class: 'triptan', dose_text: 'half a tablet' } })).error).toBeNull();
  expect((await owner.client.rpc('save_habit_day', { p_local_date: today, p_fields: { activity_minutes: 30, social: true, alcohol: true } })).error).toBeNull();

  // Invite: the code comes back once, and the owner's list shows it pending.
  const invited = await inviteContact('My daughter', 'Mum', 'viewer', 'es', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);
  expect(invited.value.code).toMatch(/^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{8}$/);
  const pending = await fetchContacts(owner.client);
  expect(pending.ok && pending.value).toEqual([expect.objectContaining({ id: invited.value.id, label: 'My daughter', status: 'invited', lastViewedAt: null })]);

  // Before accepting, the contact has nothing and reads nothing.
  expect(await fetchSharedWithMe(contact.client)).toEqual({ ok: true, value: [] });
  expect(await fetchSharedRecord(invited.value.id, contact.client)).toEqual({ ok: true, value: null });

  // A wrong code is refused; the right one, typed in lower case with a hyphen, is accepted once.
  expect(await acceptInvite('ZZZZ-ZZZZ', 'pt', contact.client)).toEqual({ ok: true, value: 'refused' });
  const typed = `${invited.value.code.slice(0, 4).toLowerCase()}-${invited.value.code.slice(4).toLowerCase()}`;
  expect(await acceptInvite(typed, 'pt', contact.client)).toEqual({ ok: true, value: 'accepted' });
  expect(await acceptInvite(typed, 'pt', contact.client)).toEqual({ ok: true, value: 'refused' });

  // The contact sees the record by the owner's chosen name, and the summary carries the listed fields only.
  const shared = await fetchSharedWithMe(contact.client);
  expect(shared.ok && shared.value).toEqual([expect.objectContaining({ id: invited.value.id, sharedName: 'Mum' })]);
  const record = await fetchSharedRecord(invited.value.id, contact.client);
  if (!record.ok || record.value === null) throw new Error('the contact could not read the shared record');
  expect(record.value).toMatchObject({ sharedName: 'Mum', following: ['migraine', 'brain_health'], episodes: [], checkins: [] });
  expect(record.value.medications).toEqual([{ name: 'Sumatriptan', doseDaysThisMonth: 0 }]);
  expect(record.value.habitDays).toEqual([{ localDate: today, activityMinutes: 30, vigorous: false, social: true, mental: false }]);
  expect(JSON.stringify(record.value)).not.toMatch(/half a tablet|alcohol|smoked|timeZone|acute/);

  // The tables still give the contact nothing of the owner, and no id of the owner reached them.
  expect((await contact.client.from('medications').select('id')).data).toEqual([]);
  expect((await contact.client.from('habit_days').select('local_date').eq('user_id', owner.id)).data).toEqual([]);
  expect((await contact.client.from('care_contacts').select('id')).data).toEqual([]);
  expect(JSON.stringify([shared, record])).not.toContain(owner.id);

  // The owner sees that the contact looked, and the day is in their log.
  const active = await fetchContacts(owner.client);
  expect(active.ok && active.value[0]).toMatchObject({ status: 'active' });
  expect(active.ok && active.value[0]?.lastViewedAt).not.toBeNull();
  expect((await owner.client.from('care_access_log').select('viewed_on')).data).toHaveLength(1);

  // What the owner stops following stops being shared.
  expect((await owner.client.from('profiles').update({ following: ['brain_health'] }).eq('user_id', owner.id)).error).toBeNull();
  const narrowed = await fetchSharedRecord(invited.value.id, contact.client);
  expect(narrowed.ok && narrowed.value).toMatchObject({ medications: null, episodes: null, checkins: null });

  // Removing access ends it from the next read, on both sides.
  expect(await endContact(invited.value.id, owner.client)).toEqual({ ok: true, value: undefined });
  expect(await fetchSharedRecord(invited.value.id, contact.client)).toEqual({ ok: true, value: null });
  expect(await fetchSharedWithMe(contact.client)).toEqual({ ok: true, value: [] });
  expect(await fetchContacts(owner.client)).toEqual({ ok: true, value: [] });

  // Both consents and the withdrawal are on record, each for its own account.
  const events = await serviceClient().from('consent_events').select('user_id,kind,granted,locale').in('kind', ['share', 'share_member']).in('user_id', [owner.id, contact.id]);
  expect(events.data).toEqual(
    expect.arrayContaining([
      { user_id: owner.id, kind: 'share', granted: true, locale: 'es' },
      { user_id: contact.id, kind: 'share_member', granted: true, locale: 'pt' },
      { user_id: owner.id, kind: 'share', granted: false, locale: 'es' },
    ]),
  );
});

test('a stranger cannot end a grant, and a contact who leaves loses access without the owner', async () => {
  const owner = await onboarded('contacts-owner2', ['brain_health']);
  const contact = await onboarded('contacts-member2', ['migraine']);
  const stranger = await onboarded('contacts-stranger', ['migraine']);
  const invited = await inviteContact('A friend', 'Sam', 'viewer', 'en', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);
  expect(await acceptInvite(invited.value.code, 'en', contact.client)).toEqual({ ok: true, value: 'accepted' });

  expect((await endContact(invited.value.id, stranger.client)).ok).toBe(false);
  expect(await fetchSharedRecord(invited.value.id, stranger.client)).toEqual({ ok: true, value: null });
  expect((await fetchSharedRecord(invited.value.id, contact.client)).ok).toBe(true);

  expect(await endContact(invited.value.id, contact.client)).toEqual({ ok: true, value: undefined });
  expect(await fetchSharedRecord(invited.value.id, contact.client)).toEqual({ ok: true, value: null });
  expect(await fetchContacts(owner.client)).toEqual({ ok: true, value: [] });
});

// The care record with two real sessions and a third that has only the grant's id: the owner makes a writer, the
// writer logs a moment, both read it, lowering the role stops the next write, and the owner removes the moment.
test('a writer logs a difficult moment in the owner\'s care record, and only while the owner allows it', async () => {
  const owner = await onboarded('care-owner', ['care_record']);
  const writer = await onboarded('care-writer', ['migraine']);
  const stranger = await onboarded('care-stranger', ['migraine']);
  const since = new Date(Date.now() - 100 * 86_400_000).toISOString().slice(0, 10);

  const invited = await inviteContact('My daughter', 'Mum', 'writer', 'es', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);
  expect(await acceptInvite(invited.value.code, 'en', writer.client)).toEqual({ ok: true, value: 'accepted' });
  const listed = await fetchContacts(owner.client);
  expect(listed.ok && listed.value[0]).toMatchObject({ role: 'writer', current: true });

  // The owner's day is the record's `today`; the moment is written for it.
  const opened = await fetchSharedRecord(invited.value.id, writer.client);
  if (!opened.ok || opened.value === null) throw new Error('the writer could not read the shared record');
  expect(opened.value).toMatchObject({ role: 'writer', writing: 'yes', moments: [], episodes: null, habitDays: null });
  const draft: MomentDraft = { id: crypto.randomUUID(), localDate: opened.value.today, dayPart: 'evening', kinds: ['restlessness', 'repeated_questions'], distress: 2, before: ['tired'], helped: ['calm_voice'], length: '10_30', note: 'Calmer after dinner.' };

  // A stranger with the grant's id writes and reads nothing, and agreeing to write is not theirs to do.
  expect(await logMoment(invited.value.id, { ...draft, id: crypto.randomUUID() }, stranger.client)).toEqual({ ok: true, value: 'refused' });
  expect(await fetchSharedRecord(invited.value.id, stranger.client)).toEqual({ ok: true, value: null });
  expect((await acceptWriting(invited.value.id, 'en', stranger.client)).ok).toBe(false);
  expect((await setContactRole(invited.value.id, 'writer', 'en', stranger.client)).ok).toBe(false);

  // Saved once, however many times it is sent.
  expect(await logMoment(invited.value.id, draft, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await logMoment(invited.value.id, draft, writer.client)).toEqual({ ok: true, value: 'saved' });

  // Both sides read it: the writer as their own, the owner with the label they gave.
  const read = await fetchSharedRecord(invited.value.id, writer.client);
  expect(read.ok && read.value?.moments).toEqual([{ ...draft, mine: true }]);
  const log = await fetchCareLog(since, owner.client);
  if (!log.ok) throw new Error(`the owner could not read their care log: ${log.kind}`);
  expect(log.value.map(({ createdAt, ...moment }) => [moment, typeof createdAt])).toEqual([[{ ...draft, authorLabel: 'My daughter' }, 'string']]);

  // The table gives the writer nothing, they cannot write it directly, and no id of the owner reached them.
  expect((await writer.client.from('care_moments').select('id')).data).toEqual([]);
  expect((await writer.client.from('care_moments').insert({ id: crypto.randomUUID(), user_id: owner.id, author_label: 'x', local_date: draft.localDate, day_part: 'evening', kinds: ['other'], distress: 1 })).error).not.toBeNull();
  expect(JSON.stringify(read)).not.toContain(owner.id);
  expect(await removeMoment(draft.id, stranger.client)).toEqual({ ok: true, value: false });

  // Lowered to a viewer, the next write is refused and the moments are still read.
  expect(await setContactRole(invited.value.id, 'viewer', 'es', owner.client)).toEqual({ ok: true, value: undefined });
  expect(await logMoment(invited.value.id, { ...draft, id: crypto.randomUUID() }, writer.client)).toEqual({ ok: true, value: 'refused' });
  const lowered = await fetchSharedRecord(invited.value.id, writer.client);
  expect(lowered.ok && lowered.value).toMatchObject({ role: 'viewer', writing: 'no', moments: [expect.objectContaining({ id: draft.id })] });

  // The owner removes the moment; nothing is left for either side.
  expect(await removeMoment(draft.id, owner.client)).toEqual({ ok: true, value: true });
  expect(await fetchCareLog(since, owner.client)).toEqual({ ok: true, value: [] });
  const emptied = await fetchSharedRecord(invited.value.id, writer.client);
  expect(emptied.ok && emptied.value?.moments).toEqual([]);

  // Each change of what the contact can do is a consent on record.
  const events = await serviceClient().from('consent_events').select('kind,granted,version').eq('user_id', owner.id).eq('kind', 'share');
  expect(events.data).toEqual([{ kind: 'share', granted: true, version: '2026-12-12' }, { kind: 'share', granted: true, version: '2026-12-12' }]);
});

// The caregiver's weekly check is theirs alone: not another account's, and not a trusted contact's of their own record.
test("a caregiver's weekly check is read by nobody else, a trusted contact of theirs included", async () => {
  const carer = await onboarded('care-carer', ['caregiving']);
  const friend = await onboarded('care-friend', ['migraine']);
  const utc = new Date();
  const monday = new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate() - ((utc.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);

  expect((await carer.client.rpc('save_carer_check', { p_local_date: monday, p_fields: { sleep: 2, own_time: 1, overwhelmed: 2, health: 0 } })).error).toBeNull();
  expect((await carer.client.rpc('save_carer_check', { p_local_date: monday, p_fields: { sleep: 0, own_time: 1, overwhelmed: 1, health: 0 } })).error).toBeNull();
  expect((await carer.client.from('carer_checks').select('local_date,sleep,own_time,overwhelmed,health')).data).toEqual([{ local_date: monday, sleep: 0, own_time: 1, overwhelmed: 1, health: 0 }]);
  // Never a direct write, and never four answers short of four.
  expect((await carer.client.from('carer_checks').insert({ user_id: carer.id, local_date: monday, sleep: 1, own_time: 1, overwhelmed: 1, health: 1 })).error).not.toBeNull();
  expect((await carer.client.rpc('save_carer_check', { p_local_date: monday, p_fields: { sleep: 1 } })).error).not.toBeNull();

  expect((await friend.client.from('carer_checks').select('local_date')).data).toEqual([]);
  const invited = await inviteContact('A friend', 'Sam', 'writer', 'en', carer.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);
  expect(await acceptInvite(invited.value.code, 'en', friend.client)).toEqual({ ok: true, value: 'accepted' });
  expect((await friend.client.from('carer_checks').select('local_date')).data).toEqual([]);
  const record = await fetchSharedRecord(invited.value.id, friend.client);
  // Not even that the owner follows caring for someone: it has no part to share.
  expect(record.ok && record.value).toMatchObject({ following: [], moments: null, episodes: null, habitDays: null });
  // The answer as the server sent it, before the phone's parser drops what it does not know.
  const raw = await friend.client.rpc('shared_record', { p_id: invited.value.id });
  expect(raw.error).toBeNull();
  expect(JSON.stringify(raw.data)).not.toMatch(/overwhelmed|own_time|carer|caregiving/);
});

// The app asks a contact to accept the terms and finish setup first; the server holds the same line.
test('an account that has not finished setup can neither invite nor accept', async () => {
  const owner = await onboarded('contacts-owner3', ['brain_health']);
  const invited = await inviteContact('A friend', 'Sam', 'viewer', 'en', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);

  const email = uniqueEmail('contacts-newcomer');
  users.push(await createUser(email, PASSWORD));
  const newcomer = anonClient();
  expect(await signInWithEmail(email, PASSWORD, newcomer)).toEqual({ ok: true });
  expect(await acceptInvite(invited.value.code, 'en', newcomer)).toEqual({ ok: false, kind: 'invalid' });
  expect(await inviteContact('Someone', 'Me', 'viewer', 'en', newcomer)).toEqual({ ok: false, kind: 'invalid' });
  expect(await fetchSharedRecord(invited.value.id, newcomer)).toEqual({ ok: true, value: null });
  // The code was not spent by the refused try.
  const pending = await fetchContacts(owner.client);
  expect(pending.ok && pending.value[0]?.status).toBe('invited');
});
