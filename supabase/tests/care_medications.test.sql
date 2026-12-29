-- The care record's medication list and what was given: the owner and an active writer whose texts cover the daily part
-- keep the list; only such a writer notes a dose, on an entry of that record still on the list; another record's entry is
-- never touched; who removes; what a grant reads; the list's size, the editing days, the limit and the cascades.
begin;

create extension if not exists pgtap with schema extensions;

select plan(153);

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
create function pg_temp.owner_today() returns date language sql as $$
  select (now() at time zone 'America/Bogota')::date;
$$;
-- The id the phone would have made for entry `p_n`.
create function pg_temp.mid(p_n integer) returns uuid language sql as $$
  select ('cccccccc-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function pg_temp.med(p_n integer, p_name text, p_rest jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.mid(p_n), 'name', p_name) || p_rest;
$$;
-- An answer for entry `p_n` on the owner's today, or `p_back` days before it.
create function pg_temp.dose(p_n integer, p_status text, p_back integer default 0, p_part text default 'morning') returns jsonb language sql as $$
  select jsonb_build_object('medication_id', pg_temp.mid(p_n), 'local_date', pg_temp.owner_today() - p_back, 'day_part', p_part, 'status', p_status);
$$;
create function pg_temp.entry(p_n integer) returns jsonb language sql as $$
  select to_jsonb(m) - 'id' - 'user_id' - 'author_contact_id' - 'created_at' - 'updated_at' from public.care_medications m where m.id = pg_temp.mid(p_n);
$$;
create function pg_temp.answer(p_n integer, p_back integer default 0, p_part text default 'morning') returns text language sql as $$
  select d.status || ',' || d.author_label from public.care_doses d
  where d.medication_id = pg_temp.mid(p_n) and d.local_date = pg_temp.owner_today() - p_back and d.day_part = p_part;
$$;

-- 1. Structure.
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.care_medications'::regclass, 'public.care_doses'::regclass)), 'RLS is on for both tables');
select ok(not has_table_privilege('authenticated', 'public.care_medications', 'insert') and not has_table_privilege('authenticated', 'public.care_medications', 'update')
  and not has_table_privilege('authenticated', 'public.care_medications', 'delete'), 'a client cannot write care_medications directly');
select ok(not has_table_privilege('authenticated', 'public.care_doses', 'insert') and not has_table_privilege('authenticated', 'public.care_doses', 'update')
  and not has_table_privilege('authenticated', 'public.care_doses', 'delete'), 'nor care_doses');
select ok(not has_column_privilege('authenticated', 'public.care_medications', 'author_contact_id', 'select')
  and not has_column_privilege('authenticated', 'public.care_doses', 'author_contact_id', 'select'), 'a client cannot read which grant saved an entry or an answer');
select is(public.care_keys('dose_status'), array['given', 'not_given', 'refused'], 'the three answers for a dose');

set local role authenticated;

-- 2. Three grants: a writer made under the 2026-12-12 texts, a viewer and a second writer under the 2026-12-27 ones.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
insert into kept select 'writer', public.invite_contact('Ana', 'Mum', '2026-12-12', 'es', 'writer')::text;
insert into kept select 'viewer', public.invite_contact('Luis', 'Mum', '2026-12-27', 'en')::text;
insert into kept select 'second', public.invite_contact('Eva', 'Mum', '2026-12-27', 'en', 'writer')::text;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'writer'), '2026-12-12', 'en'), 'accepted', 'the first writer accepts under the 2026-12-12 text');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'viewer'), '2026-12-27', 'en'), 'accepted', 'the viewer accepts');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'second'), '2026-12-27', 'en'), 'accepted', 'the second writer accepts under the 2026-12-27 text');

-- 3. The owner keeps their own list, with no grant.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(1, 'Losartan', '{"dose_text": "50 mg", "since_month": "2024-03"}')), 'saved', 'the owner adds an entry to their own list');
reset role;
select is(pg_temp.entry(1), '{"author_label": null, "name": "Losartan", "dose_text": "50 mg", "since_month": "2024-03", "retired_on": null}'::jsonb,
  'the row holds what was sent and no label: the owner wrote it');
select is((select user_id::text || ',' || coalesce(author_contact_id::text, 'null') from public.care_medications where id = pg_temp.mid(1)),
  '11111111-1111-1111-1111-111111111111,null', 'in the owner''s record, with no grant');
set local role authenticated;

-- 4. A writer on the 2026-12-12 texts gets nothing of the list.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina'), pg_temp.grant_id('writer')), 'refused', 'a writer whose owner is on the 2026-12-12 text adds no entry');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given')), 'refused', 'and notes no dose');
insert into kept select 'old', public.shared_record(pg_temp.grant_id('writer'))::text;
select is((select (value::jsonb -> 'careMedications')::text || ',' || (value::jsonb -> 'careDoses')::text from kept where name = 'old'), 'null,null', 'its record has neither the list nor the answers');
select is((select array(select jsonb_object_keys(value::jsonb) order by 1)::text from kept where name = 'old'),
  '{careDays,careDoses,careMedications,checkins,dailyWriting,episodes,following,habitDays,medications,moments,role,sharedName,today,writing}',
  'the summary gains the list and the answers, nothing else');

-- 5. The owner confirms the 2026-12-27 text for that contact; the contact is then asked for theirs.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'writer', '2026-12-27', 'es'), 'the owner confirms the 2026-12-27 text for the first writer');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is((select jsonb_array_length(r -> 'careMedications') || ',' || (r -> 'careDoses')::text || ',' || (r ->> 'dailyWriting') from public.shared_record(pg_temp.grant_id('writer')) r), '1,[],consent',
  'the list is shared now, and the contact is asked to agree before changing it');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina'), pg_temp.grant_id('writer')), 'refused', 'a writer on the 2026-12-12 contact text adds no entry');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given')), 'refused', 'and notes no dose');
select lives_ok(format('select public.accept_writing(%L, %L, %L)', pg_temp.grant_id('writer'), '2026-12-27', 'es'), 'the contact agrees to the 2026-12-27 text');

-- 6. A writer and the owner keep the same list: either edits either, and the label is the last saver's.
select is(public.save_care_medication(pg_temp.med(2, 'Metformina', '{"dose_text": "850 mg"}'), pg_temp.grant_id('writer')), 'saved', 'a writer adds an entry');
reset role;
select is(pg_temp.entry(2), '{"author_label": "Ana", "name": "Metformina", "dose_text": "850 mg", "since_month": null, "retired_on": null}'::jsonb,
  'the row holds what was sent and the owner''s label for who wrote it');
select is((select user_id::text || ',' || author_contact_id::text from public.care_medications where id = pg_temp.mid(2)),
  '11111111-1111-1111-1111-111111111111,' || pg_temp.grant_id('writer')::text, 'in the owner''s record, naming the grant that saved it');
set local role authenticated;
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"dose_text": "850 mg"}')), 'saved', 'the owner edits the writer''s entry');
reset role;
select is((pg_temp.entry(2) ->> 'name') || ',' || coalesce(pg_temp.entry(2) ->> 'author_label', 'null') || ','
  || coalesce((select author_contact_id::text from public.care_medications where id = pg_temp.mid(2)), 'null'), 'Metformina XR,null,null', 'which is then the owner''s own writing');
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(1, 'Losartan', '{"dose_text": "100 mg", "since_month": "2024-03"}'), pg_temp.grant_id('second')), 'saved', 'a writer edits the owner''s entry');
reset role;
select is((pg_temp.entry(1) ->> 'dose_text') || ',' || (pg_temp.entry(1) ->> 'author_label'), '100 mg,Eva', 'under that writer''s label');
select is((select count(*)::int from public.care_medications), 2, 'the same id again updates: two entries');
set local role authenticated;

-- 7. An id that belongs to another record is refused and never touched.
reset role;
update public.profiles set following = '{migraine,care_record}' where user_id = '44444444-4444-4444-4444-444444444444';
set local role authenticated;
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.save_care_medication(pg_temp.med(9, 'Theirs')), 'saved', 'someone else keeps a list of their own');
reset role;
insert into public.care_doses (medication_id, local_date, day_part, user_id, status, author_label)
values (pg_temp.mid(9), pg_temp.owner_today(), 'morning', '44444444-4444-4444-4444-444444444444', 'not_given', 'Someone');
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(9, 'Taken'), pg_temp.grant_id('second')), 'refused', 'a writer does not save over an entry of another record');
select is(public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(9, 'given')), 'closed', 'nor note a dose for it through this record');
select is(public.remove_care_dose(pg_temp.mid(9), pg_temp.owner_today(), 'morning', pg_temp.grant_id('second')), false, 'nor remove one');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(9, 'Taken')), 'refused', 'nor does the owner of another record');
select is(public.remove_care_medication(pg_temp.mid(9)), false, 'who cannot delete it either');
reset role;
select is((select name || ',' || user_id::text from public.care_medications where id = pg_temp.mid(9)), 'Theirs,44444444-4444-4444-4444-444444444444', 'the entry is as its owner left it');
select is((select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), 0, 'and no answer was written');
select is((select status || ',' || author_label from public.care_doses where medication_id = pg_temp.mid(9)), 'not_given,Someone', 'nor theirs changed or removed');
set local role authenticated;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.save_care_medication(pg_temp.med(8, 'Mine')), 'refused', 'someone who does not follow the care record keeps no list');

-- 8. Retiring stamps the owner's day; putting it back clears it.
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"retired": true}'), pg_temp.grant_id('second')), 'saved', 'a writer retires an entry');
reset role;
select is(pg_temp.entry(2) ->> 'retired_on', pg_temp.owner_today()::text, 'stamped with the owner''s today');
update public.care_medications set retired_on = pg_temp.owner_today() - 10 where id = pg_temp.mid(2);
set local role authenticated;
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"retired": true}'), pg_temp.grant_id('second')), 'saved', 'saved again while retired');
reset role;
select is(pg_temp.entry(2) ->> 'retired_on', (pg_temp.owner_today() - 10)::text, 'it keeps the day it was retired');
set local role authenticated;
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"dose_text": "850 mg"}'), pg_temp.grant_id('second')), 'saved', 'an edit that does not say whether it is retired');
reset role;
select is((pg_temp.entry(2) ->> 'retired_on') || ',' || (pg_temp.entry(2) ->> 'dose_text'), (pg_temp.owner_today() - 10)::text || ',850 mg',
  'changes what it carries and leaves the entry retired: a form opened before it was retired does not put it back');
set local role authenticated;
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"retired": false}'), pg_temp.grant_id('second')), 'saved', 'put back on the list');
reset role;
select is(pg_temp.entry(2) ->> 'retired_on', null, 'the day is cleared');

-- 9. The list holds thirty entries not retired.
insert into public.care_medications (id, user_id, name)
select gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Extra ' || n from generate_series(1, 28) n;
set local role authenticated;
select is(public.save_care_medication(pg_temp.med(40, 'One too many'), pg_temp.grant_id('second')), 'full', 'the thirty-first entry finds the list full');
select is(public.save_care_medication(pg_temp.med(41, 'Stopped long ago', '{"retired": true}'), pg_temp.grant_id('second')), 'saved', 'a retired entry does not count');
select is(public.save_care_medication(pg_temp.med(41, 'Stopped long ago', '{"retired": false}'), pg_temp.grant_id('second')), 'full', 'and does not come back onto a full list');
select is(public.save_care_medication(pg_temp.med(1, 'Losartan', '{"dose_text": "100 mg", "since_month": "2024-03"}'), pg_temp.grant_id('second')), 'saved', 'an entry already on a full list is still edited');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(42, 'One too many')), 'full', 'the owner finds it full too');
reset role;
select is((select count(*)::int from public.care_medications where id in (pg_temp.mid(40), pg_temp.mid(42))), 0, 'a full list writes nothing');
select is((select retired_on is not null from public.care_medications where id = pg_temp.mid(41)), true, 'and the retired entry stays retired');
delete from public.care_medications where name like 'Extra %' or id = pg_temp.mid(41);
-- Retired entries are kept, up to two hundred entries in all.
insert into public.care_medications (id, user_id, name, retired_on)
select gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Kept ' || n, pg_temp.owner_today() from generate_series(1, 198) n;
set local role authenticated;
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(43, 'One more kept', '{"retired": true}'), pg_temp.grant_id('second')), 'full', 'the two hundred and first entry of a record, retired or not, is not taken');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR'), pg_temp.grant_id('second')), 'saved', 'while one of the two hundred is still edited');
reset role;
select is((select count(*)::int from public.care_medications where id = pg_temp.mid(43)), 0, 'and nothing was written for the one refused');
delete from public.care_medications where name like 'Kept %';
set local role authenticated;

-- 10. What an entry may hold.
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, ''), pg_temp.grant_id('second')), '22023', null, 'an empty name is refused');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, repeat('a', 61)), pg_temp.grant_id('second')), '22023', null, 'and one of 61 characters');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, ' Losartan'), pg_temp.grant_id('second')), '22023', null, 'and one not trimmed');
select throws_ok(format('select public.save_care_medication(%L, %L)', jsonb_build_object('id', pg_temp.mid(50)), pg_temp.grant_id('second')), '22023', null, 'and an entry with no name');
select throws_ok(format('select public.save_care_medication(%L, %L)', '{"name": "Losartan"}', pg_temp.grant_id('second')), '22023', null, 'and one with no id');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', jsonb_build_object('dose_text', repeat('a', 61))), pg_temp.grant_id('second')), '22023', null, 'a dose text of 61 characters is refused');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"dose_text": ""}'), pg_temp.grant_id('second')), '22023', null, 'and an empty one: no dose text is a null');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"since_month": "2026-13"}'), pg_temp.grant_id('second')), '22023', null, 'a thirteenth month is refused');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"since_month": "2024-3"}'), pg_temp.grant_id('second')), '22023', null, 'and a month not written as YYYY-MM');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', jsonb_build_object('since_month', to_char(pg_temp.owner_today() + interval '1 month', 'YYYY-MM'))), pg_temp.grant_id('second')),
  '22023', null, 'and a month after the owner''s');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"retired": "yes"}'), pg_temp.grant_id('second')), '22023', null, 'retired is true or false');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, E'Losar\ttan'), pg_temp.grant_id('second')), '22023', null, 'a name with a tab or a line break in it is refused');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', jsonb_build_object('dose_text', E'50 mg\ntwice')), pg_temp.grant_id('second')), '22023', null, 'and so is a dose text with one');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"dose_text": "50 mg "}'), pg_temp.grant_id('second')), '22023', null, 'and a dose text not trimmed');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"since_month": "0202-03"}'), pg_temp.grant_id('second')), '22023', null, 'a year before 1900 is refused');
select throws_ok(format('select public.save_care_medication(%L, %L)', pg_temp.med(50, 'A', '{"retired_on": "2020-01-01"}'), pg_temp.grant_id('second')), '22023', null, 'a key the entry does not have is refused');
select is(public.save_care_medication(pg_temp.med(50, repeat('a', 60), jsonb_build_object('dose_text', repeat('b', 60), 'since_month', to_char(pg_temp.owner_today(), 'YYYY-MM'))), pg_temp.grant_id('second')),
  'saved', 'sixty characters each and the owner''s own month are accepted');
reset role;
select is((select count(*)::int from public.care_medications where user_id = '11111111-1111-1111-1111-111111111111'), 3, 'a refused entry writes nothing');
delete from public.care_medications where id = pg_temp.mid(50);
set local role authenticated;

-- 11. One answer per medicine, day and part of the day; a later save replaces it.
select is(public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given')), 'saved', 'a writer notes a dose');
reset role;
select is(pg_temp.answer(1), 'given,Eva', 'the row holds the answer and the owner''s label for who noted it');
select is((select user_id::text || ',' || author_contact_id::text from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), '11111111-1111-1111-1111-111111111111,' || pg_temp.grant_id('second')::text,
  'in the owner''s record, naming the grant that saved it');
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'refused')), 'saved', 'another writer corrects it');
reset role;
select is(pg_temp.answer(1), 'refused,Ana', 'the answer and the label are the last saver''s');
select is((select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), 1, 'one answer for that medicine, day and part');
set local role authenticated;
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 0, 'night')), 'saved', 'another part of the day is another answer');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(2, 'not_given')), 'saved', 'and so is another medicine');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 6)), 'saved', 'the sixth day back is still open');

-- 12. What can no longer be noted answers closed and writes nothing.
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 7)), 'closed', 'the seventh day back is closed');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(77, 'given')), 'closed', 'an entry that is gone takes no dose');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(2, 'Metformina XR', '{"retired": true}')), 'saved', 'the owner retires an entry while a writer has the day open');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(2, 'given', 0, 'evening')), 'closed', 'the writer''s next tap for it is closed');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(2, 'given')), 'closed', 'and so is a correction of what it already had');
reset role;
select is(pg_temp.answer(2), 'not_given,Ana', 'which stays as it was');
select is((select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), 4, 'nothing was written by a closed answer');
select is((select count::int from public.usage_counters where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_entry'), 5,
  'an entry or an answer saved spends one unit; a closed one none');
set local role authenticated;
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', -1)), '22023', null, 'a day after the owner''s today is refused');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'taken')), '22023', null, 'and an answer outside its catalog');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 0, 'noon')), '22023', null, 'and a part of the day outside its catalog');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given') || '{"note": "x"}'), '22023', null, 'and a key an answer does not have');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given') - 'medication_id'), '22023', null, 'and an answer for no medicine');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given') - 'local_date'), '22023', null, 'and one for no day');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given') - 'day_part'), '22023', null, 'and one for no part of the day');
select throws_ok(format('select public.log_care_dose(%L, %L)', pg_temp.grant_id('writer'), pg_temp.dose(1, 'given') - 'status'), '22023', null, 'and one that says nothing');

-- 13. Who else keeps the list or notes a dose: nobody.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.save_care_medication(pg_temp.med(60, 'X'), pg_temp.grant_id('viewer')) || ',' || public.log_care_dose(pg_temp.grant_id('viewer'), pg_temp.dose(1, 'given', 1)), 'refused,refused', 'a viewer writes nothing');
select is(public.save_care_medication(pg_temp.med(60, 'X'), pg_temp.grant_id('second')) || ',' || public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given', 1)), 'refused,refused',
  'nor through a writer''s grant that is not theirs');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.save_care_medication(pg_temp.med(60, 'X'), pg_temp.grant_id('second')) || ',' || public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given', 1)), 'refused,refused',
  'a stranger with the grant''s id writes nothing');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(60, 'X'), pg_temp.grant_id('second')) || ',' || public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given', 1)), 'refused,refused',
  'the owner writes nothing through a grant');
reset role;
update public.profiles set onboarding_completed_at = null where user_id in ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111');
set local role authenticated;
select is(public.save_care_medication(pg_temp.med(60, 'X')), 'refused', 'an owner who has not finished setup keeps no list');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(60, 'X'), pg_temp.grant_id('second')) || ',' || public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given', 1)), 'refused,refused',
  'nor a writer who has not');
reset role;
update public.profiles set onboarding_completed_at = now() where user_id in ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.care_medications where id = pg_temp.mid(60)) + (select count(*)::int from public.care_doses where local_date = pg_temp.owner_today() - 1), 0,
  'none of them wrote anything');
-- An answer from before the window, and one on its first day.
insert into public.care_doses (medication_id, local_date, day_part, user_id, status, author_label)
values (pg_temp.mid(1), pg_temp.owner_today() - 90, 'morning', '11111111-1111-1111-1111-111111111111', 'given', 'Eva'),
  (pg_temp.mid(1), pg_temp.owner_today() - 89, 'morning', '11111111-1111-1111-1111-111111111111', 'given', 'Eva');
set local role authenticated;

-- 14. What each grant reads.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
insert into kept select 'seen', public.shared_record(pg_temp.grant_id('viewer'))::text;
select is((select (value::jsonb ->> 'dailyWriting') || ',' || jsonb_array_length(value::jsonb -> 'careMedications') || ',' || jsonb_array_length(value::jsonb -> 'careDoses') from kept where name = 'seen'), 'no,2,5',
  'a viewer on the 2026-12-27 text reads every entry, the retired one included, and the window''s answers, and writes none');
select is((select array(select jsonb_object_keys(value::jsonb -> 'careMedications' -> 0) order by 1)::text from kept where name = 'seen'),
  '{doseText,id,name,retiredOn,sinceMonth}', 'an entry is these five keys: no user, no grant, no label, no instant');
select is((select array(select jsonb_object_keys(value::jsonb -> 'careDoses' -> 0) order by 1)::text from kept where name = 'seen'),
  '{dayPart,localDate,medicationId,status}', 'an answer is these four keys');
select is((select (value::jsonb -> 'careMedications' -> 0 ->> 'name') || ',' || (value::jsonb -> 'careMedications' -> 1 ->> 'name') || ',' || (value::jsonb -> 'careMedications' -> 1 ->> 'retiredOn') from kept where name = 'seen'),
  'Losartan,Metformina XR,' || pg_temp.owner_today()::text, 'the entries come by name, each with the day it was retired');
select is((select (value::jsonb -> 'careDoses' -> 0 ->> 'localDate') || ',' || (value::jsonb -> 'careDoses' -> 4 ->> 'localDate') from kept where name = 'seen'),
  pg_temp.owner_today()::text || ',' || (pg_temp.owner_today() - 89)::text, 'the answers newest first, back to the first day of the window');
select is_empty($$ select 1 from public.care_medications $$, 'the list''s table gives a contact nothing');
select is_empty($$ select 1 from public.care_doses $$, 'nor the answers''');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.care_medications) || ',' || (select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), '2,6', 'the owner reads their own list and every answer');
select throws_ok($$ select author_contact_id from public.care_medications $$, '42501', null, 'without the grant that saved each entry');
select throws_ok($$ select author_contact_id from public.care_doses $$, '42501', null, 'or each answer');

-- 15. The daily limit is one count for the caller across sheets, entries and answers.
reset role;
update public.usage_counters set count = 199 where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_entry';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_day(pg_temp.grant_id('writer'), jsonb_build_object('local_date', pg_temp.owner_today(), 'sleep', 'well')), 'saved', 'the two hundredth save of a day, a sheet, is taken');
select is(public.save_care_medication(pg_temp.med(61, 'Over'), pg_temp.grant_id('writer')), 'limit', 'the next, an entry, is over the limit');
select is(public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 2)), 'limit', 'and so is an answer');
reset role;
select is((select count(*)::int from public.care_medications where id = pg_temp.mid(61)) + (select count(*)::int from public.care_doses where local_date = pg_temp.owner_today() - 2), 0, 'neither wrote anything');
update public.usage_counters set count = 20 where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'care_entry';
set local role authenticated;

-- 16. Removing an answer: a writer inside the editing days, the owner at any age, nobody else.
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('viewer')), false, 'a viewer removes no answer');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('second')), false, 'nor through a writer''s grant that is not theirs');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('second')), false, 'nor a stranger with a writer''s grant id');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning'), false, 'someone who keeps a care record of their own removes nothing of this one by its key');
select is(public.remove_care_medication(pg_temp.mid(1)), false, 'and deletes no entry of it');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.remove_care_medication(pg_temp.mid(1)), false, 'a writer deletes no entry');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today() - 89, 'morning', pg_temp.grant_id('writer')), false, 'a writer does not remove an answer older than the editing days');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today() - 7, 'morning', pg_temp.grant_id('writer')), false, 'the seventh day back included');
reset role;
select is((select count(*)::int from public.care_medications where user_id = '11111111-1111-1111-1111-111111111111') || ',' || (select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), '2,6', 'everything is still there');
set local role authenticated;
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today() - 6, 'morning', pg_temp.grant_id('writer')), true, 'a writer removes one inside them');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today() - 6, 'morning', pg_temp.grant_id('writer')), false, 'once');
select is(public.remove_care_dose(pg_temp.mid(2), pg_temp.owner_today(), 'morning', pg_temp.grant_id('writer')), true, 'and one of a retired entry: a correction of what was noted');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today() - 90, 'morning'), true, 'the owner removes an answer of any age');
select is((select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), 3, 'three are left');

-- 16b. A writer removes an answer only while both texts cover the daily part.
reset role;
update public.care_contacts set member_consent_version = '2026-12-12' where id = pg_temp.grant_id('writer');
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('writer')), false, 'a writer who has not agreed to the 2026-12-27 text removes no answer');
reset role;
update public.care_contacts set member_consent_version = '2026-12-27', owner_consent_version = '2026-12-12' where id = pg_temp.grant_id('writer');
set local role authenticated;
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('writer')), false, 'nor one whose owner is on the 2026-12-12 text');
reset role;
update public.care_contacts set owner_consent_version = '2026-12-27' where id = pg_temp.grant_id('writer');
select is((select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), 3, 'the three are still there');
set local role authenticated;

-- 17. What stops being followed stops being written and shared; the list and the answers are kept.
reset role;
update public.profiles set following = '{migraine}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_medication(pg_temp.med(62, 'X'), pg_temp.grant_id('writer')) || ',' || public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 3)), 'refused,refused',
  'with the care record no longer followed, nothing is written');
select is((select (r -> 'careMedications')::text || ',' || (r -> 'careDoses')::text from public.shared_record(pg_temp.grant_id('writer')) r), 'null,null', 'and neither the list nor the answers are sent');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('writer')), false, 'nor an answer removed by a contact');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.save_care_medication(pg_temp.med(62, 'X')), 'refused', 'the owner, whose care record is closed, keeps no list');
select is(public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning')::text || ',' || public.remove_care_medication(pg_temp.mid(1))::text, 'false,false', 'and removes neither an answer nor an entry');
reset role;
update public.profiles set following = '{migraine,care_record}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is((select jsonb_array_length(r -> 'careMedications') || ',' || jsonb_array_length(r -> 'careDoses') from public.shared_record(pg_temp.grant_id('writer')) r), '2,3', 'followed again, what was kept is back');

-- 18. Lowered or revoked, a writer writes nothing from the next call.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.set_contact_role(%L, %L, %L, %L)', pg_temp.grant_id('writer'), 'viewer', '2026-12-27', 'es'), 'the owner lowers the first writer');
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.save_care_medication(pg_temp.med(62, 'X'), pg_temp.grant_id('writer')) || ',' || public.log_care_dose(pg_temp.grant_id('writer'), pg_temp.dose(1, 'given', 3)) || ','
  || public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('writer'))::text, 'refused,refused,false', 'who neither writes nor removes from then on');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok(format('select public.end_contact(%L)', pg_temp.grant_id('second')), 'the owner removes the second writer''s access');
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select is(public.save_care_medication(pg_temp.med(62, 'X'), pg_temp.grant_id('second')) || ',' || public.log_care_dose(pg_temp.grant_id('second'), pg_temp.dose(1, 'given', 3)) || ','
  || public.remove_care_dose(pg_temp.mid(1), pg_temp.owner_today(), 'morning', pg_temp.grant_id('second'))::text, 'refused,refused,false', 'a revoked writer neither writes nor removes');

-- 19. Deleting an entry is the owner's, and takes what was noted for it.
reset role;
insert into public.care_doses (medication_id, local_date, day_part, user_id, status, author_label)
values (pg_temp.mid(2), pg_temp.owner_today() - 1, 'evening', '11111111-1111-1111-1111-111111111111', 'given', 'Ana');
set local role authenticated;
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select is(public.remove_care_medication(pg_temp.mid(2)), true, 'the owner deletes an entry');
select is(public.remove_care_medication(pg_temp.mid(2)), false, 'once');
reset role;
select is((select count(*)::int from public.care_medications where user_id = '11111111-1111-1111-1111-111111111111') || ',' || (select count(*)::int from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111'), '1,3',
  'its answer went with it; the other entry and its answers stay');

-- 20. What a contact wrote outlives the contact; an entry's deletion and the owner's take the rest.
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select results_eq($$ select status, author_label, author_contact_id is null from public.care_doses where user_id = '11111111-1111-1111-1111-111111111111' order by local_date desc, day_part $$,
  $$ values ('refused', 'Ana', true), ('given', 'Ana', true), ('given', 'Eva', true) $$, 'a contact who deletes their account leaves the answers they noted, unlinked');
select is((select author_label || ',' || (author_contact_id is null)::text from public.care_medications where id = pg_temp.mid(1)), 'Eva,false',
  'and an entry a revoked contact wrote keeps its label, and its link while the ended grant''s row is kept');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.care_medications) || ',' || (select count(*)::int from public.care_doses), '1,1', 'the owner''s deletion takes their list and every answer, and nobody else''s');

select * from finish();
rollback;
