-- The caregiver's weekly check: their own row for a week, written only through save_carer_check, read by nobody else,
-- not even a trusted contact of theirs.
begin;

create extension if not exists pgtap with schema extensions;

select plan(27);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'carer@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contact@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

update public.profiles set onboarding_completed_at = now(), boundary_accepted_at = now(), terms_version = '2026-12-01', following = '{migraine}', timezone = 'America/Bogota';

create temporary table kept (name text primary key, value text) on commit drop;
grant all on kept to authenticated;

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
-- The Monday of the current UTC week, and one of last week.
create function pg_temp.monday(p_weeks_back integer default 0) returns date language sql as $$
  select (now() at time zone 'utc')::date - (extract(isodow from (now() at time zone 'utc')::date)::integer - 1) - 7 * p_weeks_back;
$$;

-- 1. Structure.
select ok((select relrowsecurity from pg_class where oid = 'public.carer_checks'::regclass), 'RLS is on for carer_checks');
select ok(not has_table_privilege('authenticated', 'public.carer_checks', 'insert') and not has_table_privilege('authenticated', 'public.carer_checks', 'update')
  and not has_table_privilege('authenticated', 'public.carer_checks', 'delete'), 'a client cannot write carer_checks directly');
select ok(not has_table_privilege('anon', 'public.carer_checks', 'select'), 'anon reads nothing');

set local role authenticated;

-- 2. What a person can follow now.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select lives_ok($$ update public.profiles set following = '{caregiving}' $$, 'a client follows caring for someone alone');
select lives_ok($$ update public.profiles set following = '{migraine,brain_health,care_record,caregiving}' $$, 'or all four');
select throws_ok($$ update public.profiles set following = '{migraine,migraine,migraine,migraine,migraine}' $$, '23514', null, 'more ids than there are raises 23514');

-- 3. Saving a week.
select lives_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": 2, "own_time": 1, "overwhelmed": 2, "health": 0}'), 'the caregiver saves their week');
select results_eq($$ select local_date, sleep::int, own_time::int, overwhelmed::int, health::int from public.carer_checks $$,
  format('values (%L::date, 2, 1, 2, 0)', pg_temp.monday()), 'one row for the week, with the four answers');
select lives_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": 0, "own_time": 0, "overwhelmed": 1, "health": 0}'), 'answering again the same week');
select results_eq($$ select count(*)::int, max(sleep)::int, max(overwhelmed)::int from public.carer_checks $$, $$ values (1, 0, 1) $$, 'replaces it: still one row');
select lives_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(1), '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1}'), 'a week that passed can still be answered');

-- 4. What it refuses.
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday() + 1, '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1}'), '22023', null, 'a day that is not a Monday is refused');
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday() + 14, '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1}'), '22023', null, 'a week that has not started is refused');
-- Next Monday has started somewhere only once it is Sunday in UTC (a zone is at most a day ahead): accepted then, refused on every other day.
select case when extract(isodow from (now() at time zone 'utc')::date) = 7
  then lives_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday() + 7, '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1}'), 'on a UTC Sunday, next Monday has started east of UTC and is accepted')
  else throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday() + 7, '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1}'), '22023', null, 'next Monday is refused until it has started somewhere')
end;
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": 3, "own_time": 1, "overwhelmed": 1, "health": 1}'), '22023', null, 'an answer of 3 is refused');
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": -1, "own_time": 1, "overwhelmed": 1, "health": 1}'), '22023', null, 'an answer below 0 is refused');
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": 1, "own_time": 1, "overwhelmed": 1}'), '22023', null, 'a check without one of its answers is refused');
select throws_ok(format('select public.save_carer_check(%L, %L)', pg_temp.monday(), '{"sleep": 1, "own_time": 1, "overwhelmed": 1, "health": 1, "score": 9}'), '22023', null, 'a key the check does not have is refused');
select throws_ok($$ insert into public.carer_checks (user_id, local_date, sleep, own_time, overwhelmed, health) values ('11111111-1111-1111-1111-111111111111', '2026-12-07', 1, 1, 1, 1) $$, '42501', null, 'a direct insert is refused');

-- 5. Nobody else reads it: another account, and a trusted contact of the caregiver's own record.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.carer_checks $$, 'another account selects nothing');
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
insert into kept select 'invite', public.invite_contact('A friend', 'Sam', '2026-12-12', 'en', 'writer')::text;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select is(public.accept_invite((select value::jsonb ->> 'code' from kept where name = 'invite'), '2026-12-12', 'en'), 'accepted', 'the other account becomes a trusted contact of the caregiver');
select is_empty($$ select 1 from public.carer_checks $$, 'and still selects nothing');
select ok(not (public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite'))::text ~* 'overwhelmed|own_time|carer'), 'and the summary they read has nothing of the check');
-- What the caregiver follows besides: only what has a part to share is named to a contact.
select is(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite')) -> 'following', '["migraine", "brain_health", "care_record"]'::jsonb,
  'the summary names what the owner follows that has a part to share, never that they care for someone');
reset role;
update public.profiles set following = '{caregiving}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select is(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite')) -> 'following', '[]'::jsonb, 'and nothing at all when that is all they follow');
select is((select array(select jsonb_object_keys(public.shared_record((select (value::jsonb ->> 'id')::uuid from kept where name = 'invite'))) order by 1)::text),
  '{careDays,careDoses,careMedications,checkins,dailyWriting,episodes,following,habitDays,medications,moments,role,sharedName,today,writing}', 'its keys are the summary''s own, with none for the check');

-- 6. The account's deletion takes it.
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.carer_checks), 0, 'deleting the account removes its checks');

select * from finish();
rollback;
