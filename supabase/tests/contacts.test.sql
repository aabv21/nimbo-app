-- Trusted contacts: only an active contact reads the owner's summary, and only the listed fields; the code works once,
-- expires and is never one's own; five wrong codes lock the day; the owner's limit; consent on each side; the cascades.
begin;

create extension if not exists pgtap with schema extensions;

select plan(84);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contact@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'newcomer@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

update public.profiles set onboarding_completed_at = now(), boundary_accepted_at = now(), terms_version = '2026-12-01',
  following = '{migraine,brain_health}', timezone = 'America/Bogota', coarse_lat = 4.7, coarse_lon = -74.1;
-- Signed up, and nothing more: no terms, no setup.
update public.profiles set onboarding_completed_at = null, boundary_accepted_at = null, terms_version = null where user_id = '44444444-4444-4444-4444-444444444444';

-- The owner's record: one of each kind, with the words a contact must never read.
insert into public.episodes (id, user_id, started_at, ended_at, intensity, notes, triggers) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', now() - interval '3 days', now() - interval '3 days' + interval '6 hours', 7, 'PRIVATE-NOTE', '{stress}'),
  ('aaaaaaaa-0000-4000-8000-00000000000b', '11111111-1111-1111-1111-111111111111', now() - interval '120 days', now() - interval '119 days', 4, null, '{}');
insert into public.medications (id, user_id, name, kind, class, dose_text, archived_at) values
  ('aaaaaaaa-1000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'Sumatriptan', 'acute', 'triptan', 'PRIVATE-DOSE', null),
  ('aaaaaaaa-1000-4000-8000-00000000000b', '11111111-1111-1111-1111-111111111111', 'Old one', 'acute', 'other', null, now());
-- Two doses on the owner's same calendar day, whatever the hour the tests run at: now, and that day's first instant.
insert into public.doses (id, user_id, medication_id, taken_at) values
  ('aaaaaaaa-2000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-1000-4000-8000-00000000000a', now()),
  ('aaaaaaaa-2000-4000-8000-00000000000b', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-1000-4000-8000-00000000000a', date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota');
insert into public.checkins (user_id, local_date, sleep_band, stress, alcohol) values
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Bogota')::date, '6_7', 'high', true),
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Bogota')::date - 20, '7_8', 'low', false);
insert into public.habit_days (user_id, local_date, activity_minutes, vigorous, social, mental, alcohol, smoked) values
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Bogota')::date, 30, true, true, false, true, true),
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Bogota')::date - 60, 90, false, false, false, false, false);
insert into public.agent_notes (user_id, text) values ('11111111-1111-1111-1111-111111111111', 'PRIVATE-AGENT-NOTE');

create temporary table kept (name text primary key, value text) on commit drop;
grant all on kept to authenticated;

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

-- 1. Structure.
select ok((select relrowsecurity from pg_class where oid = 'public.care_contacts'::regclass), 'RLS is on for care_contacts');
select ok((select relrowsecurity from pg_class where oid = 'public.care_access_log'::regclass), 'RLS is on for care_access_log');
select ok(not has_column_privilege('authenticated', 'public.care_contacts', 'code_hash', 'select'), 'a client cannot read a code''s hash');
select ok(not has_column_privilege('authenticated', 'public.care_contacts', 'member_id', 'select'), 'a client cannot read a contact''s user id');
select ok(not has_column_privilege('authenticated', 'public.care_contacts', 'member_locale', 'select'), 'a client cannot read a contact''s language');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'shared_name', 'update'), 'a client cannot write shared_name directly');

set local role authenticated;

-- 2. Inviting. Someone who has not finished setup neither invites nor accepts.
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.invite_contact('A friend', 'Me', '2026-12-11', 'en') $$, '22023', 'onboarding is not complete', 'an account that has not finished setup cannot invite');
select throws_ok($$ select public.accept_invite('ABCDEFGH', '2026-12-11', 'en') $$, '22023', 'onboarding is not complete', 'nor accept a code');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.invite_contact('My daughter', 'Mum', '2020-01-01', 'en') $$, '22023', null, 'an unpublished share version is refused');
select throws_ok($$ select public.invite_contact('  ', 'Mum', '2026-12-11', 'en') $$, '22023', null, 'an empty label is refused');
select throws_ok($$ select public.invite_contact('My daughter', repeat('x', 41), '2026-12-11', 'en') $$, '22023', null, 'a shared name over 40 characters is refused');

insert into kept select 'invite', public.invite_contact('  My daughter ', ' Mum ', '2026-12-11', 'es')::text;
select matches((select value::jsonb ->> 'code' from kept where name = 'invite'), '^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{8}$', 'the code is 8 characters with no look-alikes');
select is((select count(*)::int from public.care_contacts where status = 'invited' and owner_label = 'My daughter'), 1, 'the owner sees the invitation, its label trimmed');
select throws_ok($$ select code_hash from public.care_contacts $$, '42501', null, 'the owner cannot select the code''s hash');
select is((select count(*)::int from public.consent_events where kind = 'share' and granted and locale = 'es'), 1, 'inviting records the owner''s consent, in their language');
reset role;
select is((select shared_name from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'), 'Mum', 'the shared name is saved, trimmed');
select ok((select code_hash <> (select value::jsonb ->> 'code' from kept where name = 'invite') and code_hash ~ '^[0-9a-f]{64}$' from public.care_contacts where status = 'invited'), 'only a hash of the code is stored');
set local role authenticated;

-- 3. Before it is accepted nobody but the owner reads anything.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.care_contacts $$, 'a contact sees no row of the table');
select is_empty($$ select 1 from public.shared_with_me() $$, 'nothing is shared with the contact yet');
select is(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite')), null, 'a pending invitation reads nothing');

-- 4. The code's rules.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'invite'), '2026-12-11', 'en'), 'refused', 'the owner cannot accept their own code');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.accept_invite('ABCDEFGH', '2020-01-01', 'en') $$, '22023', null, 'an unpublished contact version is refused');
select is(public.accept_invite('ZZZZ-ZZZZ', '2026-12-11', 'en'), 'refused', 'a wrong code is refused');
-- Typed as people type: lower case, a hyphen, spaces.
select is(
  public.accept_invite(
    (select ' ' || lower(substr(value::jsonb ->> 'code', 1, 4)) || ' - ' || substr(value::jsonb ->> 'code', 5, 4) || ' ' from kept where name = 'invite'),
    '2026-12-11', 'pt'),
  'accepted', 'the code is accepted in lower case, with a hyphen and spaces');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'invite'), '2026-12-11', 'en'), 'refused', 'a used code is refused');
select is((select count(*)::int from public.consent_events where kind = 'share_member' and granted and locale = 'pt'), 1, 'accepting records the contact''s consent');
reset role;
select is((select status || ',' || (code_hash is null)::text || ',' || member_consent_version from public.care_contacts where member_id = '22222222-2222-2222-2222-222222222222'), 'active,true,2026-12-11', 'the grant is active, its code spent, the contact''s version kept on the row');
select is((select count::int from public.usage_counters where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'invite_code'), 2, 'each refusal was counted');
set local role authenticated;

-- 4b. One live grant per pair, and a cancelled invitation's code is dead.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
insert into kept select 'again', public.invite_contact('My daughter again', 'Mum', '2026-12-11', 'en')::text;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'again'), '2026-12-11', 'en'), 'refused', 'a second grant from the same person is refused');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.end_contact(%L)', (select value::jsonb ->> 'id' from kept where name = 'again')), 'the owner cancels an invitation');
reset role;
select is((select status || ',' || (code_hash is null)::text || ',' || (ended_at is not null)::text from public.care_contacts where owner_label = 'My daughter again'), 'cancelled,true,true', 'it reads cancelled, its code erased and its end stamped');
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'again'), '2026-12-11', 'en'), 'refused', 'a cancelled invitation''s code is refused');

-- 5. What an active contact reads: the listed fields and nothing else.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.care_contacts $$, 'an active contact still sees no row of the table');
select is((select array(select jsonb_object_keys(to_jsonb(s)) order by 1)::text from public.shared_with_me() s), '{id,shared_name,since}', 'the list names the grant and the shared name: no user id');
select results_eq($$ select shared_name from public.shared_with_me() $$, $$ values ('Mum') $$, 'the contact sees the record by the name the owner chose');
insert into kept select 'record', public.shared_record((select id from public.shared_with_me()))::text;
select is((select value::jsonb ->> 'sharedName' from kept where name = 'record'), 'Mum', 'the summary carries the shared name');
select is((select jsonb_array_length(value::jsonb -> 'episodes') from kept where name = 'record'), 1, 'attacks of the last 90 days only');
select is((select value::jsonb -> 'episodes' -> 0 ->> 'intensity' from kept where name = 'record'), '7', 'with their intensity');
select is((select array(select jsonb_object_keys(value::jsonb -> 'episodes' -> 0) order by 1)::text from kept where name = 'record'), '{intensity,localDate,minutes}', 'an attack is its day, its length and its intensity, nothing else');
select is((select value::jsonb -> 'episodes' -> 0 ->> 'minutes' from kept where name = 'record'), '360', 'its length in whole minutes');
select is((select value::jsonb -> 'medications' from kept where name = 'record'), '[{"name": "Sumatriptan", "doseDaysThisMonth": 1}]'::jsonb, 'medications in use by name with their dose days, the archived one left out');
select is((select jsonb_array_length(value::jsonb -> 'checkins') from kept where name = 'record'), 1, 'check-ins of the last 14 days only');
select is((select array(select jsonb_object_keys(value::jsonb -> 'checkins' -> 0) order by 1)::text from kept where name = 'record'), '{localDate,sleepBand,stress}', 'a check-in is its sleep and stress');
select is((select jsonb_array_length(value::jsonb -> 'habitDays') from kept where name = 'record'), 1, 'habit days of this week only');
select is((select array(select jsonb_object_keys(value::jsonb -> 'habitDays' -> 0) order by 1)::text from kept where name = 'record'), '{activityMinutes,localDate,mental,social,vigorous}', 'a habit day without alcohol or tobacco');
select is((select array(select jsonb_object_keys(value::jsonb) order by 1)::text from kept where name = 'record'), '{careDays,careDoses,careMedications,checkins,dailyWriting,episodes,following,habitDays,medications,moments,role,sharedName,today,writing}', 'the summary has these parts and no other');
select ok(
  (select value !~* 'PRIVATE|stress"?: ?\[|11111111-1111|aaaaaaaa-|owner@example|4\.7|-74\.1|smoked|alcohol|triggers|notes|bogota|america|\d\dT\d\d:|"kind"' from kept where name = 'record'),
  'no note, dose text, agent note, trigger, id, email, area, time zone or instant is anywhere in the summary');
-- The contact still reads nothing of the owner any other way.
select is((select count(*)::int from public.episodes) + (select count(*)::int from public.medications) + (select count(*)::int from public.checkins)
  + (select count(*)::int from public.habit_days) + (select count(*)::int from public.agent_notes) + (select count(*)::int from public.doses), 0, 'the tables still show a contact nothing of the owner');
select is((select public.record_inputs('11111111-1111-1111-1111-111111111111', now() - interval '1 year') -> 'episodes'), '[]'::jsonb, 'the insights'' read still gives a contact nothing of the owner');

-- 6. The owner sees that the contact looked.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select ok((select last_viewed_at is not null from public.care_contacts where status = 'active'), 'the owner sees when the contact last looked');
select is((select count(*)::int from public.care_access_log), 1, 'one log row for the day');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select isnt(public.shared_record((select id from public.shared_with_me())), null, 'a second look the same day reads again');
select is_empty($$ select 1 from public.care_access_log $$, 'the contact cannot read the owner''s log');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.care_access_log), 1, 'and still one log row for the day');

-- 6b. Every date is counted on the owner's calendar: two zones a day apart never agree on today.
reset role;
update public.profiles set timezone = 'Pacific/Kiritimati' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
insert into kept select 'east', public.shared_record((select id from public.shared_with_me())) ->> 'today';
reset role;
-- Honolulu keeps UTC-10 all year: exactly 24 hours behind Kiritimati, so the gap is one day at any hour.
update public.profiles set timezone = 'Pacific/Honolulu' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(
  (select value::date from kept where name = 'east') - (public.shared_record((select id from public.shared_with_me())) ->> 'today')::date,
  1, 'today is the owner''s: a day later at UTC+14 than at UTC-10');
reset role;
update public.profiles set timezone = 'America/Bogota' where user_id = '11111111-1111-1111-1111-111111111111';

-- 7. What stops being followed stops being shared.
update public.profiles set following = '{brain_health}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
insert into kept select 'brain', public.shared_record((select id from public.shared_with_me()))::text;
select is((select (value::jsonb -> 'episodes')::text || (value::jsonb -> 'medications')::text || (value::jsonb -> 'checkins')::text from kept where name = 'brain'), 'nullnullnull', 'with migraine no longer followed, its parts are not sent');
select is((select jsonb_array_length(value::jsonb -> 'habitDays') from kept where name = 'brain'), 1, 'and the habits still are');

-- 8. A stranger, and a stranger's guess.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite')), null, 'a stranger with the grant''s id reads nothing');
select throws_ok(format('select public.end_contact(%L)', (select value::jsonb ->> 'id' from kept where name = 'invite')), 'P0002', null, 'a stranger cannot end someone else''s grant');
select is(public.accept_invite('AAAA2222', '2026-12-11', 'en') || public.accept_invite('AAAA3333', '2026-12-11', 'en') || public.accept_invite('AAAA4444', '2026-12-11', 'en')
  || public.accept_invite('AAAA5555', '2026-12-11', 'en') || public.accept_invite('AAAA6666', '2026-12-11', 'en'), 'refusedrefusedrefusedrefusedrefused', 'five wrong codes are refused');
select is(public.accept_invite('AAAA7777', '2026-12-11', 'en'), 'locked', 'the sixth try is locked for the day');
reset role;
select is((select count::int from public.usage_counters where user_id = '33333333-3333-3333-3333-333333333333' and kind = 'invite_code'), 5, 'and is not counted past the limit');
set local role authenticated;

-- 9. Revoking ends it at once.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.end_contact(%L)', (select value::jsonb ->> 'id' from kept where name = 'invite')), 'the owner revokes');
select lives_ok(format('select public.end_contact(%L)', (select value::jsonb ->> 'id' from kept where name = 'invite')), 'a repeat changes nothing');
select is((select status from public.care_contacts where accepted_at is not null), 'revoked', 'the grant reads revoked');
select is((select count(*)::int from public.consent_events where kind = 'share' and not granted), 2, 'the cancellation and the revocation are each on record once');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite')), null, 'a revoked contact reads nothing');
select is_empty($$ select 1 from public.shared_with_me() $$, 'and the record is gone from their list');

-- 10. The limit counts live grants and unexpired invitations; a contact may leave.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
insert into kept select 'second', public.invite_contact('Second', 'Mum', '2026-12-11', 'en')::text;
insert into kept select 'c6', public.invite_contact('c6', 'Mum', '2026-12-11', 'en')::text;
select lives_ok($$ select public.invite_contact('c3', 'Mum', '2026-12-11', 'en'), public.invite_contact('c4', 'Mum', '2026-12-11', 'en'),
  public.invite_contact('c5', 'Mum', '2026-12-11', 'en') $$, 'five invitations fit');
select throws_ok($$ select public.invite_contact('c7', 'Mum', '2026-12-11', 'en') $$, 'P0003', null, 'the sixth is over the limit');
reset role;
update public.care_contacts set code_expires_at = now() - interval '1 minute' where owner_label = 'c6';
set local role authenticated;
select lives_ok($$ select public.invite_contact('c7', 'Mum', '2026-12-11', 'en') $$, 'an expired invitation frees its place');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'second'), '2026-12-11', 'en'), 'accepted', 'the contact accepts a new invitation after a revoked one');
select lives_ok(format('select public.end_contact(%L)', (select value::jsonb ->> 'id' from kept where name = 'second')), 'the contact leaves');
select is((select count(*)::int from public.consent_events where kind = 'share_member' and not granted), 1, 'leaving records the contact''s withdrawal');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'c6'), '2026-12-11', 'en'), 'refused', 'an expired code is refused');

-- 10b. Ten invitations in a day is the most, whatever was cancelled since.
reset role;
insert into public.care_contacts (user_id, owner_label, status, code_expires_at, ended_at, owner_consent_version, owner_locale)
select '11111111-1111-1111-1111-111111111111', 'filler ' || n, 'cancelled', now(), now(), '2026-12-11', 'en'
from generate_series(1, 10 - (select count(*)::int from public.care_contacts where user_id = '11111111-1111-1111-1111-111111111111' and invited_at > now() - interval '24 hours')) n;
set local role authenticated;
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.invite_contact('one more', 'Mum', '2026-12-11', 'en') $$, 'P0004', 'too many invitations today', 'the eleventh invitation of the day is refused');

-- 11. Retention: an ended grant and a log row go after 90 days, and nothing younger does.
reset role;
select is((select count(*)::int from public.care_contacts where status in ('revoked', 'left')), 2, 'two grants have ended');
update public.care_contacts set ended_at = now() - interval '91 days' where status = 'revoked';
update public.care_contacts set invited_at = now() - interval '95 days', code_expires_at = now() - interval '93 days' where owner_label = 'c6';
insert into public.care_access_log (contact_id, viewed_on, user_id)
select id, (now() at time zone 'utc')::date - 91, user_id from public.care_contacts where status = 'left';
select public.prune_expired_caches();
select is((select count(*)::int from public.care_contacts where status = 'revoked' or owner_label = 'c6'), 0, 'the prune drops a grant ended over 90 days ago and an invitation expired that long ago');
select is((select count(*)::int from public.care_contacts where status = 'left'), 1, 'and keeps one that ended today');
select is((select count(*)::int from public.care_access_log where viewed_on < (now() at time zone 'utc')::date - 90), 0, 'log rows over 90 days old are dropped');
select is((select count(*)::int from public.care_contacts where status = 'invited' and code_expires_at > now()), 4, 'live invitations are kept');

-- 12. A contact who deletes their account leaves the owner's list and log; the owner's deletion takes every grant.
insert into public.care_access_log (contact_id, viewed_on, user_id)
select id, (now() at time zone 'utc')::date, user_id from public.care_contacts where status = 'left';
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select is((select count(*)::int from public.care_contacts where member_id is not null), 0, 'the contact''s deletion removes their grants from the owner''s list');
select is((select count(*)::int from public.care_access_log), 0, 'and their days from the owner''s log');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.care_contacts), 0, 'the owner''s deletion takes every grant and invitation');

select * from finish();

rollback;
