// The trusted-contacts repository against the running local stack, with two real sessions: invite, accept, read the
// summary, see the look on the owner's side, and lose access the moment it is removed.

import { signInWithEmail } from '../src/auth/emailAuth';
import { acceptInvite, endContact, fetchContacts, fetchSharedRecord, fetchSharedWithMe, inviteContact } from '../src/contacts/contactsRepository';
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
  const invited = await inviteContact('My daughter', 'Mum', 'es', owner.client);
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
  const invited = await inviteContact('A friend', 'Sam', 'en', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);
  expect(await acceptInvite(invited.value.code, 'en', contact.client)).toEqual({ ok: true, value: 'accepted' });

  expect((await endContact(invited.value.id, stranger.client)).ok).toBe(false);
  expect(await fetchSharedRecord(invited.value.id, stranger.client)).toEqual({ ok: true, value: null });
  expect((await fetchSharedRecord(invited.value.id, contact.client)).ok).toBe(true);

  expect(await endContact(invited.value.id, contact.client)).toEqual({ ok: true, value: undefined });
  expect(await fetchSharedRecord(invited.value.id, contact.client)).toEqual({ ok: true, value: null });
  expect(await fetchContacts(owner.client)).toEqual({ ok: true, value: [] });
});

// The app asks a contact to accept the terms and finish setup first; the server holds the same line.
test('an account that has not finished setup can neither invite nor accept', async () => {
  const owner = await onboarded('contacts-owner3', ['brain_health']);
  const invited = await inviteContact('A friend', 'Sam', 'en', owner.client);
  if (!invited.ok) throw new Error(`invite failed: ${invited.kind}`);

  const email = uniqueEmail('contacts-newcomer');
  users.push(await createUser(email, PASSWORD));
  const newcomer = anonClient();
  expect(await signInWithEmail(email, PASSWORD, newcomer)).toEqual({ ok: true });
  expect(await acceptInvite(invited.value.code, 'en', newcomer)).toEqual({ ok: false, kind: 'invalid' });
  expect(await inviteContact('Someone', 'Me', 'en', newcomer)).toEqual({ ok: false, kind: 'invalid' });
  expect(await fetchSharedRecord(invited.value.id, newcomer)).toEqual({ ok: true, value: null });
  // The code was not spent by the refused try.
  const pending = await fetchContacts(owner.client);
  expect(pending.ok && pending.value[0]?.status).toBe('invited');
});
