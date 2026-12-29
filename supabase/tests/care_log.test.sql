-- The care log: only an active contact the owner made a writer, with both texts covering it and the owner following the
-- care record, writes a difficult moment; a grant reads the moments only when its text covers them; the owner and the
-- author remove; the limits, the bounds and the cascades.
begin;

create extension if not exists pgtap with schema extensions;

select plan(111);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'writer@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'viewer@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'earlier@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

update public.profiles set onboarding_completed_at = now(), boundary_accepted_at = now(), terms_version = '2026-12-01',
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
-- A valid moment, with `p_more` laid over it.
create function pg_temp.moment(p_id text, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'local_date', pg_temp.owner_today(), 'day_part', 'evening', 'kinds', array['restlessness'], 'distress', 2) || p_more;
$$;

-- 1. Structure.
select ok((select relrowsecurity from pg_class where oid = 'public.care_moments'::regclass), 'RLS is on for care_moments');
select ok(not has_table_privilege('authenticated', 'public.care_moments', 'insert') and not has_table_privilege('authenticated', 'public.care_moments', 'update')
  and not has_table_privilege('authenticated', 'public.care_moments', 'delete'), 'a client cannot write care_moments directly');
select ok(not has_column_privilege('authenticated', 'public.care_moments', 'author_contact_id', 'select'), 'a client cannot read which grant wrote a moment');
select ok(has_column_privilege('authenticated', 'public.care_contacts', 'role', 'select'), 'the owner can read a contact''s role');
select is(private.part_since('moments') || ',' || private.part_since('episodes'), '2026-12-12,2026-12-11', 'the moments came with the second share text, the rest with the first');
-- The table's checks keep these from being null; the rule does not lean on them.
select is(
  private.care_writing('writer', '2026-12-12', null, '{care_record}') || ',' || private.care_writing('writer', null, '2026-12-12', '{care_record}') || ','
    || private.care_writing(null, '2026-12-12', '2026-12-12', '{care_record}') || ',' || private.care_writing('writer', '2026-12-12', '2026-12-12', null),
  'no,no,no,no', 'a missing role, text or list of what is followed never reads as yes');

set local role authenticated;

-- 2. Inviting with a role.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.invite_contact('Ana', 'Mum', '2026-12-11', 'en', 'writer') $$, '22023', null, 'a writer cannot be invited under the text that says nothing of writing');
select throws_ok($$ select public.invite_contact('Ana', 'Mum', '2026-12-12', 'en', 'owner') $$, '22023', null, 'an unknown role is refused');
insert into kept select 'writer', public.invite_contact('Ana', 'Mum', '2026-12-12', 'es', 'writer')::text;
insert into kept select 'viewer', public.invite_contact('Luis', 'Mum', '2026-12-12', 'en')::text;
insert into kept select 'earlier', public.invite_contact('Eva', 'Mum', '2026-12-11', 'en')::text;
select results_eq($$ select owner_label, role from public.care_contacts order by owner_label $$, $$ values ('Ana', 'writer'), ('Eva', 'viewer'), ('Luis', 'viewer') $$,
  'an invitation carries its role, a viewer unless said');

select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'writer'), '2026-12-11', 'en'), 'accepted', 'the writer accepts, on a build with the earlier contact text');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'viewer'), '2026-12-12', 'en'), 'accepted', 'the viewer accepts');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'earlier'), '2026-12-11', 'en'), 'accepted', 'a contact accepts a grant made under the first text');

-- 3. A writer who has not agreed to what writing means.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is((select public.shared_record(pg_temp.grant_id('writer')) ->> 'role') || ',' || (select public.shared_record(pg_temp.grant_id('writer')) ->> 'writing'), 'writer,consent',
  'a writer on the earlier contact text is asked for the consent to write');
select is(public.shared_record(pg_temp.grant_id('writer')) -> 'moments', '[]'::jsonb, 'and reads the moments, none yet');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001')), 'refused', 'and cannot write before agreeing');
-- A later date than any published text: only the lookup in consent_texts refuses it.
select throws_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2099-01-01', 'en'), '22023', 'unknown share version', 'an unpublished contact text is refused, however late its date');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select throws_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2026-12-12', 'en'), 'P0002', null, 'nobody agrees to writing on a grant that is not theirs');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select lives_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2026-12-12', 'pt'), 'the writer agrees');
select is((select count(*)::int from public.consent_events where kind = 'share_member' and granted and version = '2026-12-12' and locale = 'pt'), 1, 'agreeing records the contact''s consent');
select is(public.shared_record(pg_temp.grant_id('writer')) ->> 'writing', 'yes', 'and the writer can write');
select throws_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2026-12-11', 'en'), '22023', 'a grant keeps the newest text it had', 'the contact''s side never goes back to an earlier text either');
reset role;
select is((select member_consent_version from public.care_contacts where owner_label = 'Ana'), '2026-12-12', 'the grant keeps the text the contact agreed to');
set local role authenticated;

-- 4. Writing one moment.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001',
  '{"kinds": ["restlessness", "repeated_questions"], "before": ["tired"], "helped": ["calm_voice", "music"], "length": "10_30", "note": "  PRIVATE-NOTE after the visit  "}')), 'saved', 'a writer saves a moment');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000002', '{"note": "   "}')), 'saved', 'and one with only the required answers');
reset role;
select is(
  (select to_jsonb(m) - 'created_at' - 'author_contact_id' from public.care_moments m where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  jsonb_build_object('id', 'aaaaaaaa-0000-4000-8000-000000000001', 'user_id', '11111111-1111-1111-1111-111111111111', 'author_label', 'Ana',
    'local_date', pg_temp.owner_today(), 'day_part', 'evening', 'kinds', array['restlessness', 'repeated_questions'], 'distress', 2,
    'before', array['tired'], 'helped', array['calm_voice', 'music'], 'length', '10_30', 'note', 'PRIVATE-NOTE after the visit'),
  'the row is the owner''s, with the owner''s label for its author and the note trimmed');
select is((select author_contact_id from public.care_moments where id = 'aaaaaaaa-0000-4000-8000-000000000001'), pg_temp.grant_id('writer'), 'and it names the grant that wrote it');
select is((select to_jsonb(m) - 'created_at' - 'author_contact_id' - 'id' - 'local_date' from public.care_moments m where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  '{"user_id": "11111111-1111-1111-1111-111111111111", "author_label": "Ana", "day_part": "evening", "kinds": ["restlessness"], "distress": 2, "before": [], "helped": [], "length": null, "note": null}'::jsonb,
  'what was not answered is empty, and a blank note is no note');
set local role authenticated;

-- 5. The same moment sent twice is one moment and one unit.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000002', '{"note": "sent again"}')), 'saved', 'a moment sent again answers saved');
reset role;
select is((select count(*)::int || ',' || coalesce(max(note), 'none') from public.care_moments where id = 'aaaaaaaa-0000-4000-8000-000000000002'), '1,none', 'and writes nothing');
select is((select count::int from public.usage_counters where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_moment'), 2, 'and spends nothing more');
set local role authenticated;

-- 6. What a moment may hold.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000003', jsonb_build_object('local_date', pg_temp.owner_today() + 1))),
  '22023', null, 'a day after the owner''s today is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000003', jsonb_build_object('local_date', pg_temp.owner_today() - 90))),
  '22023', null, 'a day older than the window is refused');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000003', jsonb_build_object('local_date', pg_temp.owner_today() - 89, 'day_part', 'night'))),
  'saved', 'the window''s first day is accepted');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"kinds": ["made_up"]}')), '22023', null, 'a kind the catalog does not list is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"kinds": []}')), '22023', null, 'a moment with no kind is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"kinds": ["anger", "other", "walking_off", "restlessness"]}')), '22023', null, 'four kinds are refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"kinds": ["anger", "anger"]}')), '22023', null, 'a kind twice is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"distress": 0}')), '22023', null, 'a distress of 0 is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"distress": 4}')), '22023', null, 'a distress of 4 is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"day_part": "noon"}')), '22023', null, 'an unknown part of the day is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"before": ["medication"]}')), '22023', null, 'an answer outside its catalog is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"length": "all_day"}')), '22023', null, 'an unknown length is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', jsonb_build_object('note', repeat('x', 281)))), '22023', null, 'a note of 281 characters is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', '{"user_id": "11111111-1111-1111-1111-111111111111"}')), '22023', null, 'a key the moment does not have is refused');
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004') - 'distress'), '22023', null, 'a moment without its distress is refused');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000004', jsonb_build_object('note', repeat('x', 280)))), 'saved', 'a note of 280 characters is accepted');

-- 6b. The day is the owner's, not the server's or the writer's: at any hour, one of these two zones is on another date
-- than UTC.
reset role;
update public.profiles set timezone = 'Pacific/Kiritimati' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000006', jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Kiritimati') + 1))),
  '22023', null, 'for an owner at UTC+14, the day after their today is refused');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000006', jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Kiritimati')))), 'saved', 'and their today is accepted');
reset role;
update public.profiles set timezone = 'Pacific/Pago_Pago' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select throws_ok(format('select public.log_moment(%L, %L)', pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000007', jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Pago_Pago') + 1))),
  '22023', null, 'for an owner at UTC-11, the day after their today is refused');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000007', jsonb_build_object('local_date', pg_temp.owner_today('Pacific/Pago_Pago')))), 'saved', 'and their today is accepted');
reset role;
delete from public.care_moments where id in ('aaaaaaaa-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000007');
update public.profiles set timezone = 'America/Bogota' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

-- 7. Who else writes: nobody.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.log_moment(pg_temp.grant_id('viewer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000001')), 'refused', 'a viewer writes nothing');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000001')), 'refused', 'nor through a writer''s grant that is not theirs');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000001')), 'refused', 'a stranger with the grant''s id writes nothing');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000001')), 'refused', 'the owner does not write through a grant either');
-- A moment's id that exists, sent by someone else, tells them nothing.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.log_moment(pg_temp.grant_id('viewer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001')), 'refused', 'an existing moment''s id from another contact is refused like any other');

-- 8. What each grant reads.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
insert into kept select 'seen', public.shared_record(pg_temp.grant_id('viewer'))::text;
select is((select (value::jsonb ->> 'role') || ',' || (value::jsonb ->> 'writing') || ',' || jsonb_array_length(value::jsonb -> 'moments') from kept where name = 'seen'), 'viewer,no,4',
  'a viewer on the new text reads the moments and cannot write');
select is((select array(select jsonb_object_keys(value::jsonb -> 'moments' -> 0) order by 1)::text from kept where name = 'seen'),
  '{before,dayPart,distress,helped,id,kinds,length,localDate,mine,note}', 'a moment is these ten keys: no user, no grant, no label, no instant');
select is((select value::jsonb -> 'moments' -> 0 ->> 'localDate' from kept where name = 'seen'), pg_temp.owner_today()::text, 'newest first, by the owner''s day');
select is((select (value::jsonb -> 'moments') @> '[{"mine": true}]' from kept where name = 'seen'), false, 'none of them is the viewer''s');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from jsonb_array_elements(public.shared_record(pg_temp.grant_id('writer')) -> 'moments') m where (m ->> 'mine')::boolean), 4, 'the writer''s own are marked');
select is((select array(select jsonb_object_keys(public.shared_record(pg_temp.grant_id('writer'))) order by 1)::text),
  '{careDays,careDoses,careMedications,checkins,dailyWriting,episodes,following,habitDays,medications,moments,role,sharedName,today,writing}', 'the summary has these keys and no other');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is((select (public.shared_record(pg_temp.grant_id('earlier')) -> 'moments')::text || ',' || (public.shared_record(pg_temp.grant_id('earlier')) ->> 'writing')), 'null,no',
  'a grant made under the first text reads no moment');
select is(jsonb_typeof(public.shared_record(pg_temp.grant_id('earlier')) -> 'episodes'), 'array', 'and keeps what that text covered');
select is_empty($$ select 1 from public.care_moments $$, 'the table gives a contact nothing');

-- 9. The owner confirms the new text for a contact, and sets what they can do.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.care_moments), 4, 'the owner reads their own moments');
select throws_ok($$ select author_contact_id from public.care_moments $$, '42501', null, 'without the grant that wrote each');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'writer', '2099-01-01', 'en'), '22023', 'unknown share version', 'an unpublished text is refused, however late its date');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'writer', '2026-12-11', 'en'), '22023', null, 'the first text cannot make a writer');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'boss', '2026-12-12', 'en'), '22023', null, 'an unknown role is refused');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'viewer', '2026-12-12', 'pt'), 'the owner confirms the new text for that contact');
select is((select count(*)::int from public.consent_events where kind = 'share' and granted and version = '2026-12-12' and locale = 'pt'), 1, 'which records the owner''s consent');
select is((select owner_consent_version || ',' || role from public.care_contacts where owner_label = 'Eva'), '2026-12-12,viewer', 'and raises the grant''s text');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'viewer', '2026-12-11', 'en'), '22023', null, 'a grant never goes back to an earlier text');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('earlier'), 'writer', '2026-12-12', 'en'), 'P0002', null, 'nobody sets a role on someone else''s grant');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(jsonb_array_length(public.shared_record(pg_temp.grant_id('earlier')) -> 'moments'), 4, 'that contact now reads the moments');

-- 10. Lowering a writer holds from the next call.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'viewer', '2026-12-12', 'es'), 'the owner lowers the writer');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')), 'refused', 'who writes nothing from then on');
select is(public.shared_record(pg_temp.grant_id('writer')) ->> 'writing', 'no', 'and is told so');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'writer', '2026-12-12', 'es'), 'and raises them again');

-- 11. A role alone is not enough: the owner's text has to cover writing, and the writer has to have finished setup.
reset role;
update public.care_contacts set owner_consent_version = '2026-12-11' where owner_label = 'Ana';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')) || ',' || (public.shared_record(pg_temp.grant_id('writer')) ->> 'writing'), 'refused,no',
  'a writer whose owner is on the first text writes nothing');
reset role;
update public.care_contacts set owner_consent_version = '2026-12-12' where owner_label = 'Ana';
update public.profiles set onboarding_completed_at = null where user_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')), 'refused', 'nor an account that has not finished setup');
reset role;
update public.profiles set onboarding_completed_at = now() where user_id = '22222222-2222-2222-2222-222222222222';

-- 12. What stops being followed stops being written and shared; the moments are kept.
update public.profiles set following = '{migraine}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')), 'refused', 'with the care record no longer followed, nothing is written');
select is((select (public.shared_record(pg_temp.grant_id('writer')) -> 'moments')::text || ',' || (public.shared_record(pg_temp.grant_id('writer')) ->> 'writing')), 'null,no', 'and no moment is sent');
reset role;
update public.profiles set following = '{migraine,care_record}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select is(jsonb_array_length(public.shared_record(pg_temp.grant_id('writer')) -> 'moments'), 4, 'followed again, the kept moments are back');

-- 13. The daily limit.
reset role;
update public.usage_counters set count = 30 where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_moment';
set local role authenticated;
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')), 'limit', 'the thirty-first moment of a day is over the limit');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001')), 'saved', 'a moment already saved still answers saved');
reset role;
select is((select count(*)::int from public.care_moments), 4, 'and nothing was written past it');
update public.usage_counters set count = 4 where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_moment';
set local role authenticated;

-- 14. Removing: the owner any, the author their own, nobody else.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000001'), false, 'another contact removes nothing');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000001'), false, 'nor a stranger');
-- Lowered to a viewer, the author still removes what they wrote: the grant is what counts, not the role.
reset role;
update public.care_contacts set role = 'viewer' where owner_label = 'Ana';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000004'), true, 'the author removes their own, as a viewer too');
reset role;
update public.care_contacts set role = 'writer' where owner_label = 'Ana';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000004'), false, 'once');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000003'), true, 'the owner removes any');
select is((select count(*)::int from public.care_moments), 2, 'two are left');

-- 15. A contact who left, and one the owner removed.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('viewer'), 'writer', '2026-12-12', 'en'), 'the viewer is made a writer');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.log_moment(pg_temp.grant_id('viewer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000002')), 'saved', 'and writes');
-- Two writers at once: one sends the id of a moment the other wrote.
select is(public.log_moment(pg_temp.grant_id('viewer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001', '{"note": "overwritten"}')), 'refused', 'a writer who sends the id of another writer''s moment is refused');
reset role;
select is((select author_label || ',' || note from public.care_moments where id = 'aaaaaaaa-0000-4000-8000-000000000001'), 'Ana,PRIVATE-NOTE after the visit', 'and that moment is as its author wrote it');
set local role authenticated;
select lives_ok(format('select public.end_contact(%L)', pg_temp.grant_id('viewer')), 'then leaves');
select is(public.log_moment(pg_temp.grant_id('viewer'), pg_temp.moment('bbbbbbbb-0000-4000-8000-000000000003')), 'refused', 'a contact who left writes nothing');
select is(public.remove_moment('bbbbbbbb-0000-4000-8000-000000000002'), false, 'and no longer removes what they wrote');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.end_contact(%L)', pg_temp.grant_id('writer')), 'the owner removes the writer''s access');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000005')), 'refused', 'a revoked writer writes nothing');
select is(public.log_moment(pg_temp.grant_id('writer'), pg_temp.moment('aaaaaaaa-0000-4000-8000-000000000001')), 'refused', 'not even an answer about a moment they wrote');
select is(public.remove_moment('aaaaaaaa-0000-4000-8000-000000000001'), false, 'and no longer removes what they wrote');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'writer', '2026-12-12', 'en'), 'P0002', null, 'and cannot raise themselves');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select throws_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'writer', '2026-12-12', 'en'), 'P0002', null, 'an ended grant has no role to set');
select is((select count(*)::int from public.care_moments), 3, 'what they wrote stays in the owner''s record');

-- 16. What a contact wrote outlives the grant and the contact; the owner's deletion takes it all.
reset role;
update public.care_contacts set ended_at = now() - interval '91 days' where owner_label = 'Ana';
select public.prune_expired_caches();
select is((select count(*)::int from public.care_contacts where owner_label = 'Ana'), 0, 'the prune drops the grant ended over 90 days ago');
select results_eq($$ select author_label, author_contact_id is null from public.care_moments where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$, $$ values ('Ana', true) $$,
  'its moments stay, with the label and without the link');
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';
select results_eq($$ select author_label, author_contact_id is null from public.care_moments where id = 'bbbbbbbb-0000-4000-8000-000000000002' $$, $$ values ('Luis', true) $$,
  'a contact who deletes their account leaves what they wrote, unlinked');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.care_moments), 0, 'the owner''s deletion takes every moment');

select * from finish();
rollback;
