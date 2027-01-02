// The trusted-contacts repository against the running local stack, with two real sessions: invite, accept, read the
// summary, see the look on the owner's side, and lose access the moment it is removed.

import { signInWithEmail } from '../src/auth/emailAuth';
import { fetchCareDays, fetchCareDoses, fetchCareMedications, removeCareDay, removeCareDose, removeCareMedication, saveCareMedication } from '../src/care/careDailyRepository';
import { fetchCareLog } from '../src/care/careLogRepository';
import {
  acceptInvite, acceptWriting, endContact, fetchContacts, fetchSharedRecord, fetchSharedWithMe, inviteContact, logCareDose, logMoment, removeMoment, removeSharedCareDay, removeSharedCareDose,
  saveCareDay, saveSharedCareMedication, setContactRole,
} from '../src/contacts/contactsRepository';
import type { CareMedicationDraft, MomentDraft } from '../src/contacts/contactsRepository';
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
  expect((await client.rpc('accept_terms', { p_adult: true, p_boundary: true, p_health: true, p_version: '2026-12-27', p_locale: 'en' })).error).toBeNull();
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
  expect(events.data).toEqual([{ kind: 'share', granted: true, version: '2026-12-27' }, { kind: 'share', granted: true, version: '2026-12-27' }]);
});

// The daily sheet with two real sessions and a third that has only the grant's id. The grant starts on the texts from
// before the sheet: it keeps its moments and gains the sheet only when the owner confirms the new text and the contact
// agrees to it.
test('a writer fills the daily sheet only once both texts cover it, both read it, and the owner removes it', async () => {
  const owner = await onboarded('daily-owner', ['care_record']);
  const writer = await onboarded('daily-writer', ['migraine']);
  const stranger = await onboarded('daily-stranger', ['migraine']);
  const since = new Date(Date.now() - 100 * 86_400_000).toISOString().slice(0, 10);

  // A grant as the build before this one made it.
  const invited = await owner.client.rpc('invite_contact', { p_label: 'My daughter', p_shared_name: 'Mum', p_version: '2026-12-12', p_locale: 'en', p_role: 'writer' });
  const grant = invited.data as { id: string; code: string } | null;
  if (invited.error !== null || grant === null) throw new Error('the earlier invitation failed');
  expect((await writer.client.rpc('accept_invite', { p_code: grant.code, p_version: '2026-12-12', p_locale: 'en' })).data).toBe('accepted');
  const listed = await fetchContacts(owner.client);
  expect(listed.ok && listed.value[0]).toMatchObject({ role: 'writer', current: false, covers: { moments: true, daily: false } });

  const before = await fetchSharedRecord(grant.id, writer.client);
  if (!before.ok || before.value === null) throw new Error('the writer could not read the shared record');
  const today = before.value.today;
  expect(before.value).toMatchObject({ writing: 'yes', moments: [], dailyWriting: 'no', careDays: null });
  expect(await saveCareDay(grant.id, { localDate: today, sleep: 'well' }, writer.client)).toEqual({ ok: true, value: 'refused' });
  const moment: MomentDraft = { id: crypto.randomUUID(), localDate: today, dayPart: 'evening', kinds: ['restlessness'], distress: 1, before: [], helped: [], length: null, note: null };
  expect(await logMoment(grant.id, moment, writer.client)).toEqual({ ok: true, value: 'saved' });

  // The owner confirms the new text for this contact; the contact is asked for theirs before the first sheet.
  expect(await setContactRole(grant.id, 'writer', 'en', owner.client)).toEqual({ ok: true, value: undefined });
  const asked = await fetchSharedRecord(grant.id, writer.client);
  expect(asked.ok && asked.value).toMatchObject({ dailyWriting: 'consent', careDays: [] });
  expect(await saveCareDay(grant.id, { localDate: today, sleep: 'well' }, writer.client)).toEqual({ ok: true, value: 'refused' });
  expect(await acceptWriting(grant.id, 'en', writer.client)).toEqual({ ok: true, value: undefined });

  // A stranger with the grant's id fills, removes and reads nothing.
  expect(await saveCareDay(grant.id, { localDate: today, sleep: 'hardly_slept' }, stranger.client)).toEqual({ ok: true, value: 'refused' });
  expect(await removeSharedCareDay(grant.id, today, stranger.client)).toEqual({ ok: true, value: false });
  expect(await removeCareDay(today, stranger.client)).toEqual({ ok: true, value: false });

  // Saved, then one answer corrected: what the second save did not carry stays.
  expect(await saveCareDay(grant.id, { localDate: today, sleep: 'well', fell: true, hitHead: false }, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await saveCareDay(grant.id, { localDate: today, ate: 'little', sleep: 'woke_often' }, writer.client)).toEqual({ ok: true, value: 'saved' });
  const sheet = { localDate: today, sleep: 'woke_often', ate: 'little', drank: null, pain: null, fell: true, hitHead: false };
  const read = await fetchSharedRecord(grant.id, writer.client);
  expect(read.ok && read.value).toMatchObject({ dailyWriting: 'yes', careDays: [sheet] });
  expect(await fetchCareDays(since, owner.client)).toEqual({ ok: true, value: [{ ...sheet, authorLabel: 'My daughter' }] });

  // The table gives the writer nothing, they cannot write it directly, and no id of the owner reached them.
  expect((await writer.client.from('care_days').select('local_date')).data).toEqual([]);
  expect((await writer.client.from('care_days').insert({ user_id: owner.id, local_date: today, author_label: 'x', sleep: 'well' })).error).not.toBeNull();
  expect(JSON.stringify(read)).not.toContain(owner.id);

  // A day past the editing days is closed to a writer.
  const old = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  expect(await saveCareDay(grant.id, { localDate: old, sleep: 'well' }, writer.client)).toEqual({ ok: true, value: 'closed' });

  // The owner removes the sheet; nothing is left for either side.
  expect(await removeCareDay(today, owner.client)).toEqual({ ok: true, value: true });
  expect(await fetchCareDays(since, owner.client)).toEqual({ ok: true, value: [] });
  const emptied = await fetchSharedRecord(grant.id, writer.client);
  expect(emptied.ok && emptied.value?.careDays).toEqual([]);

  // Lowered to a viewer, the contact still reads the sheets and fills none.
  expect(await saveCareDay(grant.id, { localDate: today, drank: 'well' }, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await setContactRole(grant.id, 'viewer', 'en', owner.client)).toEqual({ ok: true, value: undefined });
  expect(await saveCareDay(grant.id, { localDate: today, drank: 'little' }, writer.client)).toEqual({ ok: true, value: 'refused' });
  const lowered = await fetchSharedRecord(grant.id, writer.client);
  expect(lowered.ok && lowered.value).toMatchObject({ role: 'viewer', dailyWriting: 'no', careDays: [expect.objectContaining({ drank: 'well' })] });
});

// The medication list and what was given, with a writer, a viewer and a third session that has only ids. Both grants are
// on the text that covers the daily part.
test('a writer keeps the list and notes what was given, a viewer only reads, and the owner retires and deletes', async () => {
  const owner = await onboarded('meds-owner', ['care_record']);
  const writer = await onboarded('meds-writer', ['migraine']);
  const viewer = await onboarded('meds-viewer', ['migraine']);
  const stranger = await onboarded('meds-stranger', ['care_record']);
  const since = new Date(Date.now() - 100 * 86_400_000).toISOString().slice(0, 10);
  const grantFor = async (label: string, role: 'viewer' | 'writer', member: Session): Promise<string> => {
    const invited = await inviteContact(label, 'Mum', role, 'en', owner.client);
    if (!invited.ok) throw new Error('the invitation failed');
    expect(await acceptInvite(invited.value.code, 'en', member.client)).toEqual({ ok: true, value: 'accepted' });
    return invited.value.id;
  };
  const grant = await grantFor('My daughter', 'writer', writer);
  const viewing = await grantFor('My son', 'viewer', viewer);

  const start = await fetchSharedRecord(grant, writer.client);
  if (!start.ok || start.value === null) throw new Error('the writer could not read the shared record');
  const today = start.value.today;
  expect(start.value).toMatchObject({ dailyWriting: 'yes', careMedications: [], careDoses: [] });

  // The writer adds an entry and the owner another: one list, each under the label of who saved it.
  const losartan: CareMedicationDraft = { id: crypto.randomUUID(), name: 'Losartan', doseText: '50 mg', sinceMonth: '2024-03', retired: false };
  const metformin: CareMedicationDraft = { id: crypto.randomUUID(), name: 'Metformin', doseText: null, sinceMonth: null, retired: false };
  expect(await saveSharedCareMedication(grant, losartan, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await saveCareMedication(metformin, owner.client)).toEqual({ ok: true, value: 'saved' });
  const entry = { id: losartan.id, name: 'Losartan', doseText: '50 mg', sinceMonth: '2024-03', retiredOn: null };
  const other = { id: metformin.id, name: 'Metformin', doseText: null, sinceMonth: null, retiredOn: null };
  expect(await fetchCareMedications(owner.client)).toEqual({ ok: true, value: [{ ...entry, authorLabel: 'My daughter' }, { ...other, authorLabel: null }] });

  // An answer, then its correction: one row for that medicine, day and part.
  const dose = { medicationId: losartan.id, localDate: today, dayPart: 'morning', status: 'given' };
  expect(await logCareDose(grant, dose, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await logCareDose(grant, { ...dose, status: 'refused' }, writer.client)).toEqual({ ok: true, value: 'saved' });
  expect(await logCareDose(grant, { ...dose, medicationId: metformin.id, dayPart: 'night' }, writer.client)).toEqual({ ok: true, value: 'saved' });
  const read = await fetchSharedRecord(grant, writer.client);
  expect(read.ok && read.value).toMatchObject({ careMedications: [entry, other], careDoses: [{ ...dose, status: 'refused' }, { ...dose, medicationId: metformin.id, dayPart: 'night' }] });
  expect(await fetchCareDoses(since, owner.client)).toEqual({
    ok: true,
    value: [{ ...dose, status: 'refused', authorLabel: 'My daughter' }, { ...dose, medicationId: metformin.id, dayPart: 'night', authorLabel: 'My daughter' }],
  });
  expect(JSON.stringify(read)).not.toContain(owner.id);
  expect(JSON.stringify(read)).not.toContain('My daughter');

  // A viewer reads the same and changes nothing.
  const seen = await fetchSharedRecord(viewing, viewer.client);
  expect(seen.ok && seen.value).toMatchObject({ role: 'viewer', dailyWriting: 'no', careMedications: [entry, other], careDoses: [expect.objectContaining({ status: 'refused' }), expect.anything()] });
  expect(await saveSharedCareMedication(viewing, { ...losartan, name: 'Changed' }, viewer.client)).toEqual({ ok: true, value: 'refused' });
  expect(await logCareDose(viewing, { ...dose, status: 'given' }, viewer.client)).toEqual({ ok: true, value: 'refused' });
  expect(await removeSharedCareDose(viewing, dose, viewer.client)).toEqual({ ok: true, value: false });

  // Neither table gives a contact anything, nor takes a direct write.
  expect((await writer.client.from('care_medications').select('id')).data).toEqual([]);
  expect((await writer.client.from('care_doses').select('status')).data).toEqual([]);
  expect((await writer.client.from('care_medications').insert({ id: crypto.randomUUID(), user_id: owner.id, name: 'x' })).error).not.toBeNull();
  expect((await writer.client.from('care_doses').insert({ medication_id: losartan.id, local_date: today, day_part: 'evening', user_id: owner.id, status: 'given', author_label: 'x' })).error).not.toBeNull();

  // Someone with only the ids: the grant's id writes nothing, and an entry's id neither takes it over nor deletes it,
  // from their own record or through none.
  expect(await saveSharedCareMedication(grant, { ...losartan, name: 'Taken' }, stranger.client)).toEqual({ ok: true, value: 'refused' });
  expect(await logCareDose(grant, dose, stranger.client)).toEqual({ ok: true, value: 'refused' });
  expect(await saveCareMedication({ ...losartan, name: 'Taken' }, stranger.client)).toEqual({ ok: true, value: 'refused' });
  expect(await removeCareMedication(losartan.id, stranger.client)).toEqual({ ok: true, value: false });
  expect(await removeCareDose(dose, stranger.client)).toEqual({ ok: true, value: false });
  expect(await fetchCareMedications(stranger.client)).toEqual({ ok: true, value: [] });
  expect((await fetchCareMedications(owner.client)).ok && (await fetchCareDoses(since, owner.client))).toMatchObject({ value: [expect.anything(), expect.anything()] });

  // A day past the editing days is closed to a writer, for a new answer and for removing one.
  const old = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  expect(await logCareDose(grant, { ...dose, localDate: old }, writer.client)).toEqual({ ok: true, value: 'closed' });
  expect(await removeSharedCareDose(grant, { ...dose, localDate: old }, writer.client)).toEqual({ ok: true, value: false });

  // The owner retires an entry: the writer's next answer for it is closed, and what was noted stays.
  expect(await saveCareMedication({ ...losartan, retired: true }, owner.client)).toEqual({ ok: true, value: 'saved' });
  expect(await logCareDose(grant, { ...dose, dayPart: 'evening' }, writer.client)).toEqual({ ok: true, value: 'closed' });
  const retired = await fetchSharedRecord(grant, writer.client);
  expect(retired.ok && retired.value).toMatchObject({ careMedications: [{ ...entry, retiredOn: today }, other], careDoses: [expect.anything(), expect.anything()] });
  // Inside the editing days the writer still takes back what they noted for it; a writer deletes no entry.
  expect(await removeSharedCareDose(grant, { ...dose, medicationId: metformin.id, dayPart: 'night' }, writer.client)).toEqual({ ok: true, value: true });
  expect(await removeCareMedication(losartan.id, writer.client)).toEqual({ ok: true, value: false });

  // The owner deletes the entry: it and its answers are gone on both sides.
  expect(await removeCareMedication(losartan.id, owner.client)).toEqual({ ok: true, value: true });
  expect(await fetchCareMedications(owner.client)).toEqual({ ok: true, value: [{ ...other, authorLabel: null }] });
  expect(await fetchCareDoses(since, owner.client)).toEqual({ ok: true, value: [] });
  const emptied = await fetchSharedRecord(grant, writer.client);
  expect(emptied.ok && emptied.value).toMatchObject({ careMedications: [other], careDoses: [] });
  expect(await logCareDose(grant, dose, writer.client)).toEqual({ ok: true, value: 'closed' });

  // Lowered to a viewer, the contact still reads the list and changes nothing.
  expect(await setContactRole(grant, 'viewer', 'en', owner.client)).toEqual({ ok: true, value: undefined });
  expect(await saveSharedCareMedication(grant, { ...metformin, name: 'Changed' }, writer.client)).toEqual({ ok: true, value: 'refused' });
  expect(await logCareDose(grant, { ...dose, medicationId: metformin.id }, writer.client)).toEqual({ ok: true, value: 'refused' });
  const lowered = await fetchSharedRecord(grant, writer.client);
  expect(lowered.ok && lowered.value).toMatchObject({ role: 'viewer', dailyWriting: 'no', careMedications: [other] });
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
