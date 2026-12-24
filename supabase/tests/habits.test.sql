-- Habit days: read-own RLS, no direct writes, and save_habit_day's contract (merge by key, date and value bounds).
begin;

create extension if not exists pgtap with schema extensions;

select plan(21);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-a@example.com', crypt('password', gen_salt('bf')), '{}', '{}'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-b@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

insert into public.habit_days (user_id, local_date, activity_minutes) values
  ('11111111-1111-1111-1111-111111111111', '2026-11-20', 30),
  ('22222222-2222-2222-2222-222222222222', '2026-11-20', 45);

select ok((select relrowsecurity from pg_class where oid = 'public.habit_days'::regclass), 'RLS is on for habit_days');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '11111111-1111-1111-1111-111111111111', 'role', 'authenticated')::text, true);

select is((select count(*)::int from public.habit_days where user_id <> (select auth.uid())), 0, 'A sees no other user''s habit day');
select is((select count(*)::int from public.habit_days), 1, 'A sees their own habit day');

select throws_ok($$ insert into public.habit_days (user_id, local_date) values ((select auth.uid()), '2026-11-21') $$, '42501', null, 'a direct insert into habit_days is refused');
select throws_ok($$ update public.habit_days set smoked = true $$, '42501', null, 'a direct update of habit_days is refused');
select throws_ok($$ delete from public.habit_days $$, '42501', null, 'a direct delete from habit_days is refused');

-- One row per date; a later call changes only the keys it sends.
select lives_ok($$ select public.save_habit_day('2026-11-21', '{"activity_minutes": 45, "vigorous": true, "social": true}') $$, 'save_habit_day inserts a day');
select lives_ok($$ select public.save_habit_day('2026-11-21', '{"alcohol": true}') $$, 'a second save on the date merges');
select is(
  (select activity_minutes::text || ',' || vigorous::text || ',' || social::text || ',' || mental::text || ',' || alcohol::text || ',' || smoked::text
   from public.habit_days where local_date = '2026-11-21'),
  '45,true,true,false,true,false',
  'both calls landed in one row'
);
select lives_ok($$ select public.save_habit_day('2026-11-21', '{"activity_minutes": 0, "vigorous": false}') $$, 'a correction to nothing is accepted');
select is((select activity_minutes::int from public.habit_days where local_date = '2026-11-21'), 0, 'the correction applied');
select lives_ok($$ select public.save_habit_day('2026-11-22', '{}') $$, 'an answered day with nothing done is a row');
select is((select count(*)::int from public.habit_days where local_date = '2026-11-22' and activity_minutes = 0 and not social), 1, 'with every value at its default');

-- Bounds.
select lives_ok($$ select public.save_habit_day((now() at time zone 'utc')::date + 2, '{}') $$, 'a date two days ahead is accepted');
select throws_ok($$ select public.save_habit_day((now() at time zone 'utc')::date + 3, '{}') $$, '22023', null, 'a date three days ahead raises 22023');
select throws_ok($$ select public.save_habit_day('1999-12-31', '{}') $$, '22023', null, 'a date before 2000 raises 22023');
select throws_ok($$ select public.save_habit_day('2026-11-23', '{"bogus": true}') $$, '22023', null, 'an unknown key raises 22023');
select throws_ok($$ select public.save_habit_day('2026-11-23', '{"activity_minutes": 1441}') $$, '23514', null, 'more minutes than a day has raises 23514');
select throws_ok($$ select public.save_habit_day('2026-11-23', '{"activity_minutes": -1}') $$, '23514', null, 'negative minutes raise 23514');

-- A habit day is no check-in: migraine's patterns and warnings count check-ins only.
select is((select count(*)::int from public.checkins), 0, 'saving habit days writes no check-in');

reset role;
select ok(not has_function_privilege('anon', 'public.save_habit_day(date, jsonb)', 'execute'), 'anon cannot execute save_habit_day');

select * from finish();

rollback;
