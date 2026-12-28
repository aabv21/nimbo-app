-- The daily sheet: only an active writer whose owner's and own texts cover the daily part, and whose owner follows the
-- care record, fills a day; a save sets only the answers it carries; a grant reads the days only when its text covers
-- them; who removes; the editing days, the limit and the cascades.
begin;

create extension if not exists pgtap with schema extensions;

select plan(83);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'writer@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'viewer@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'second@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

update public.profiles set onboarding_completed_at = now(), boundary_accepted_at = now(), terms_version = '2026-12-27',
  following = '{migraine}', timezone = 'America/Bogota';
update public.profiles set following = '{migraine,care_record}' where user_id = '11111111-1111-1111-1111-111111111111';

create temporary table kept (name text primary key, value text) on commit drop;
grant all on kept to authenticated;

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.grant_id(p_name text) returns uuid language sql as $$
  select (value::jsonb ->> 'id')::uuid from kept where name = p_name;
$$;
-- The owner's calendar day, whatever the hour the tests run at. The zone is given, not read: a contact cannot read it.
create function pg_temp.owner_today(p_zone text default 'America/Bogota') returns date language sql as $$
  select (now() at time zone p_zone)::date;
$$;
-- A save for the owner's today, or `p_back` days before it, carrying `p_answers`.
create function pg_temp.day(p_answers jsonb, p_back integer default 0) returns jsonb language sql as $$
  select jsonb_build_object('local_date', pg_temp.owner_today() - p_back) || p_answers;
$$;
create function pg_temp.sheet(p_back integer default 0) returns jsonb language sql as $$
  select to_jsonb(d) - 'updated_at' - 'author_contact_id' - 'user_id' - 'local_date' from public.care_days d
  where d.user_id = '11111111-1111-1111-1111-111111111111' and d.local_date = pg_temp.owner_today() - p_back;
$$;

-- 1. Structure.
select ok((select relrowsecurity from pg_class where oid = 'public.care_days'::regclass), 'RLS is on for care_days');
select ok(not has_table_privilege('authenticated', 'public.care_days', 'insert') and not has_table_privilege('authenticated', 'public.care_days', 'update')
  and not has_table_privilege('authenticated', 'public.care_days', 'delete'), 'a client cannot write care_days directly');
select ok(not has_column_privilege('authenticated', 'public.care_days', 'author_contact_id', 'select'), 'a client cannot read which grant saved a day');
select is(private.part_since('daily') || ',' || private.part_since('moments') || ',' || private.part_since('episodes'), '2026-12-27,2026-12-12,2026-12-11',
  'the daily part came with the third share text, and the earlier parts keep theirs');
select is(
  private.daily_writing('writer', '2026-12-27', null, '{care_record}') || ',' || private.daily_writing('writer', null, '2026-12-27', '{care_record}') || ','
    || private.daily_writing(null, '2026-12-27', '2026-12-27', '{care_record}') || ',' || private.daily_writing('writer', '2026-12-27', '2026-12-27', null) || ','
    || private.daily_writing('writer', '2026-12-12', '2026-12-27', '{care_record}') || ',' || private.daily_writing('writer', '2026-12-27', '2026-12-12', '{care_record}') || ','
    || private.daily_writing('writer', '2026-12-27', '2026-12-27', '{care_record}'),
  'no,no,no,no,no,consent,yes', 'a missing role, text or list never reads as yes; an owner on the earlier text is no, a contact on it is asked');
select is((select count(*)::int from public.consent_texts where version = '2026-12-27' and kind in ('terms', 'share', 'share_member')), 3, 'the three new texts are published');

set local role authenticated;

-- 2. Three grants: a writer made under the 2026-12-12 texts, a viewer and a second writer under the new ones.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.accept_terms(true, true, true, '2026-12-27', 'en') $$, 'the terms that name the daily sheet are accepted');
insert into kept select 'writer', public.invite_contact('Ana', 'Mum', '2026-12-12', 'es', 'writer')::text;
insert into kept select 'viewer', public.invite_contact('Luis', 'Mum', '2026-12-27', 'en')::text;
insert into kept select 'second', public.invite_contact('Eva', 'Mum', '2026-12-27', 'en', 'writer')::text;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'writer'), '2026-12-12', 'en'), 'accepted', 'the first writer accepts under the 2026-12-12 text');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'viewer'), '2026-12-27', 'en'), 'accepted', 'the viewer accepts');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'second'), '2026-12-27', 'en'), 'accepted', 'the second writer accepts under the new text');

-- 3. A writer on the 2026-12-12 texts keeps the moments and gets nothing of the daily part.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_day(pg_temp.grant_id('writer'), pg_temp.day('{"sleep": "well"}')), 'refused', 'a writer whose owner is on the 2026-12-12 text fills no sheet');
select is(public.log_moment(pg_temp.grant_id('writer'), jsonb_build_object('id', 'aaaaaaaa-0000-4000-8000-000000000001', 'local_date', pg_temp.owner_today(),
  'day_part', 'evening', 'kinds', array['restlessness'], 'distress', 2)), 'saved', 'and still writes a moment');
insert into kept select 'old', public.shared_record(pg_temp.grant_id('writer'))::text;
select is((select (value::jsonb -> 'careDays')::text || ',' || (value::jsonb ->> 'dailyWriting') || ',' || (value::jsonb ->> 'writing') || ',' || jsonb_array_length(value::jsonb -> 'moments') from kept where name = 'old'),
  'null,no,yes,1', 'its record has no days and no daily writing, and its moments as before');
select is((select array(select jsonb_object_keys(value::jsonb) order by 1)::text from kept where name = 'old'),
  '{careDays,checkins,dailyWriting,episodes,following,habitDays,medications,moments,role,sharedName,today,writing}', 'the summary gains the days and whether they can be filled, nothing else');

-- 4. The owner confirms the new text for that contact; the contact is then asked for theirs.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'writer', '2026-12-27', 'es'), 'the owner confirms the new text for the first writer');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is((select (public.shared_record(pg_temp.grant_id('writer')) -> 'careDays')::text || ',' || (public.shared_record(pg_temp.grant_id('writer')) ->> 'dailyWriting')), '[],consent',
  'the days are shared now, and the contact is asked to agree before filling one');
select is(public.save_care_day(pg_temp.grant_id('writer'), pg_temp.day('{"sleep": "well"}')), 'refused', 'a writer on the 2026-12-12 contact text fills no sheet');
select lives_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2026-12-27', 'es'), 'the contact agrees to the new text');
select is(public.shared_record(pg_temp.grant_id('writer')) ->> 'dailyWriting', 'yes', 'and can fill the sheet');

-- 5. A save sets what it carries and leaves the rest.
select is(public.save_care_day(pg_temp.grant_id('writer'), pg_temp.day('{"sleep": "well", "fell": false}')), 'saved', 'a writer saves two answers');
reset role;
select is(pg_temp.sheet(), '{"author_label": "Ana", "sleep": "well", "ate": null, "drank": null, "pain": null, "fell": false, "hit_head": null}'::jsonb,
  'the row holds those answers, the owner''s label for who saved, and nothing else');
select is((select author_contact_id from public.care_days where local_date = pg_temp.owner_today()), pg_temp.grant_id('writer'), 'and names the grant that saved it');
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"ate": "little"}')), 'saved', 'a second writer saves another answer on the same day');
reset role;
select is(pg_temp.sheet(), '{"author_label": "Eva", "sleep": "well", "ate": "little", "drank": null, "pain": null, "fell": false, "hit_head": null}'::jsonb,
  'the first writer''s answers stay, and the label is the last saver''s');
select is((select count(*)::int from public.care_days), 1, 'one sheet a day');
set local role authenticated;
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": null}')), 'saved', 'a null clears one answer');
reset role;
select is(pg_temp.sheet() ->> 'sleep', null, 'and only that one');
select is(pg_temp.sheet() ->> 'ate', 'little', 'the rest is as it was');
set local role authenticated;

-- 6. The blow to the head belongs to a fall.
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"fell": true, "hit_head": true}')), 'saved', 'a fall with a blow to the head is saved');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"pain": true}')), 'saved', 'another answer later');
reset role;
select is((pg_temp.sheet() ->> 'fell') || ',' || (pg_temp.sheet() ->> 'hit_head') || ',' || (pg_temp.sheet() ->> 'pain'), 'true,true,true', 'keeps the fall and the blow');
set local role authenticated;
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"fell": false}')), 'saved', 'answering no to the fall');
reset role;
select is((pg_temp.sheet() ->> 'fell') || ',' || coalesce(pg_temp.sheet() ->> 'hit_head', 'null'), 'false,null', 'clears the blow too');
set local role authenticated;
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"hit_head": true}')), '22023', null, 'a blow to the head with no fall is refused');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"fell": false, "hit_head": true}', 1)), '22023', null, 'and so is one sent with a no');

-- 7. A sheet left with no answer is gone.
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"drank": "almost_nothing"}', 2)), 'saved', 'a day with one answer');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"drank": null}', 2)), 'saved', 'cleared');
reset role;
select is((select count(*)::int from public.care_days where local_date = pg_temp.owner_today() - 2), 0, 'leaves no row');
set local role authenticated;

-- 8. The days a writer can fill, and what a sheet may hold.
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "woke_often"}', 6)), 'saved', 'the sixth day back is still open');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "woke_often"}', 7)), 'closed', 'the seventh is closed');
reset role;
select is((select count::int from public.usage_counters where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'care_entry'), 8,
  'a save spends one unit, a closed day and a malformed sheet none');
set local role authenticated;
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"sleep": "well"}', -1)), '22023', null, 'a day after the owner''s today is refused');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"sleep": "deeply"}')), '22023', null, 'an answer outside its catalog is refused');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"ate": "woke_often"}')), '22023', null, 'and one from another question''s catalog');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"pain": "yes"}')), '22023', null, 'a yes-or-no answer is true or false');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), pg_temp.day('{"note": "x"}')), '22023', null, 'a key the sheet does not have is refused');
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), '{"sleep": "well"}'), '22023', null, 'a save without its day is refused');
-- The day is the owner's: at any hour, UTC+14 is on another date than a caller counting in UTC-11.
reset role;
update public.profiles set timezone = 'Pacific/Kiritimati' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select throws_ok(format('select public.save_care_day(%L, %L)', pg_temp.grant_id('second'), jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Kiritimati') + 1, 'sleep', 'well')),
  '22023', null, 'for an owner at UTC+14, the day after their today is refused');
select is(public.save_care_day(pg_temp.grant_id('second'), jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Kiritimati'), 'sleep', 'well')), 'saved', 'and their today is accepted');
reset role;
delete from public.care_days where local_date = pg_temp.owner_today('Pacific/Kiritimati') and local_date <> pg_temp.owner_today();
update public.profiles set timezone = 'America/Bogota' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

-- 9. Who else fills a sheet: nobody.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.save_care_day(pg_temp.grant_id('viewer'), pg_temp.day('{"sleep": "well"}')), 'refused', 'a viewer fills nothing');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "well"}')), 'refused', 'nor through a writer''s grant that is not theirs');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "well"}')), 'refused', 'a stranger with the grant''s id fills nothing');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "well"}')), 'refused', 'the owner does not fill their own sheet through a grant');
reset role;
update public.profiles set onboarding_completed_at = null where user_id = '55555555-5555-5555-5555-555555555555';
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"sleep": "well"}')), 'refused', 'nor an account that has not finished setup');
reset role;
update public.profiles set onboarding_completed_at = now() where user_id = '55555555-5555-5555-5555-555555555555';
set local role authenticated;

-- 10. What each grant reads.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
insert into kept select 'seen', public.shared_record(pg_temp.grant_id('viewer'))::text;
select is((select (value::jsonb ->> 'dailyWriting') || ',' || jsonb_array_length(value::jsonb -> 'careDays') from kept where name = 'seen'), 'no,2',
  'a viewer on the new text reads the days and cannot fill one');
select is((select array(select jsonb_object_keys(value::jsonb -> 'careDays' -> 0) order by 1)::text from kept where name = 'seen'),
  '{ate,drank,fell,hitHead,localDate,pain,sleep}', 'a day is these seven keys: no id, no user, no grant, no label, no instant');
select is((select value::jsonb -> 'careDays' -> 0 ->> 'localDate' from kept where name = 'seen'), pg_temp.owner_today()::text, 'newest first, by the owner''s day');
select is_empty($$ select 1 from public.care_days $$, 'the table gives a contact nothing');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.care_days), 2, 'the owner reads their own days');
select throws_ok($$ select author_contact_id from public.care_days $$, '42501', null, 'without the grant that saved each');

-- 11. The daily limit, counted for the caller across every save.
reset role;
update public.usage_counters set count = 200 where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'care_entry';
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"drank": "well"}')), 'limit', 'the two hundred and first save of a day is over the limit');
reset role;
select is(pg_temp.sheet() ->> 'drank', null, 'and writes nothing');
update public.usage_counters set count = 20 where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'care_entry';
-- An old sheet, as one filled weeks ago.
insert into public.care_days (user_id, local_date, author_label, sleep) values ('11111111-1111-1111-1111-111111111111', pg_temp.owner_today() - 30, 'Eva', 'well');
set local role authenticated;

-- 12. Removing: a writer inside the editing days, the owner any day, nobody else.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.remove_care_day(pg_temp.owner_today(), pg_temp.grant_id('viewer')), false, 'a viewer removes nothing');
select is(public.remove_care_day(pg_temp.owner_today()), false, 'and has no sheet of their own to remove');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.remove_care_day(pg_temp.owner_today(), pg_temp.grant_id('second')), false, 'nor a stranger with a writer''s grant id');
-- Called without a grant it removes the caller's own sheet and nobody else's, a caller with a care record of their own included.
reset role;
update public.profiles set following = '{migraine,care_record}' where user_id = '44444444-4444-4444-4444-444444444444';
set local role authenticated;
select is(public.remove_care_day(pg_temp.owner_today()), false, 'someone who keeps a care record of their own removes nothing of this one by its date');
reset role;
select is((select count(*)::int from public.care_days where user_id = '11111111-1111-1111-1111-111111111111' and local_date = pg_temp.owner_today()), 1, 'and the owner''s sheet is still there');
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.remove_care_day(pg_temp.owner_today() - 30, pg_temp.grant_id('second')), false, 'a writer does not remove a sheet older than the editing days');
select is(public.remove_care_day(pg_temp.owner_today() - 6, pg_temp.grant_id('second')), true, 'a writer removes one inside them');
select is(public.remove_care_day(pg_temp.owner_today() - 6, pg_temp.grant_id('second')), false, 'once');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.remove_care_day(pg_temp.owner_today() - 30), true, 'the owner removes a sheet of any age');
select is((select count(*)::int from public.care_days), 1, 'one is left');

-- 13. What stops being followed stops being filled and shared; the sheets are kept.
reset role;
update public.profiles set following = '{migraine}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"drank": "well"}')), 'refused', 'with the care record no longer followed, nothing is filled');
select is((select (public.shared_record(pg_temp.grant_id('second')) -> 'careDays')::text || ',' || (public.shared_record(pg_temp.grant_id('second')) ->> 'dailyWriting')), 'null,no', 'and no day is sent');
select is(public.remove_care_day(pg_temp.owner_today(), pg_temp.grant_id('second')), false, 'nor removed by a contact');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.remove_care_day(pg_temp.owner_today()), false, 'nor by the owner, whose care record is closed');
reset role;
update public.profiles set following = '{migraine,care_record}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(jsonb_array_length(public.shared_record(pg_temp.grant_id('second')) -> 'careDays'), 1, 'followed again, the kept sheet is back');

-- 14. Lowered or revoked, a writer fills nothing from the next call.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('second'), 'viewer', '2026-12-27', 'en'), 'the owner lowers the second writer');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_day(pg_temp.grant_id('second'), pg_temp.day('{"drank": "well"}')) || ',' || public.remove_care_day(pg_temp.owner_today(), pg_temp.grant_id('second'))::text, 'refused,false',
  'who neither fills nor removes from then on');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.end_contact(%L)', pg_temp.grant_id('writer')), 'the owner removes the first writer''s access');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_day(pg_temp.grant_id('writer'), pg_temp.day('{"drank": "well"}')), 'refused', 'a revoked writer fills nothing');

-- 15. What a contact filled outlives the contact; the owner's deletion takes it all.
reset role;
delete from auth.users where id = '55555555-5555-5555-5555-555555555555';
select results_eq($$ select author_label, author_contact_id is null from public.care_days $$, $$ values ('Eva', true) $$,
  'a contact who deletes their account leaves the sheet they saved, unlinked');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.care_days), 0, 'the owner''s deletion takes every sheet');

select * from finish();
rollback;
