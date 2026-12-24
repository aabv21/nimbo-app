-- The profile changes of the tracking wave: the widened priority, track_period, the known_triggers
-- catalog check, the complete_onboarding RPC and what a person follows.
begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-a@example.com', crypt('password', gen_salt('bf')), '{}', '{}');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '11111111-1111-1111-1111-111111111111', 'role', 'authenticated')::text, true);

-- A new profile follows migraine until the choice screen is answered.
select is((select following from public.profiles), '{migraine}'::text[], 'a new profile follows migraine');
select ok((select following_chosen_at is null from public.profiles), 'nothing is chosen yet');

-- complete_onboarding waits for the terms and something followed, not for the AI answer.
select throws_ok($$ select public.complete_onboarding() $$, '22023', null, 'complete_onboarding raises 22023 before the terms');

select public.accept_terms(true, true, true, '2026-12-01', 'en');
reset role;
update public.profiles set following = '{}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select throws_ok($$ select public.complete_onboarding() $$, '22023', null, 'complete_onboarding raises 22023 while nothing is followed');

reset role;
update public.profiles set following = '{migraine}' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select lives_ok($$ select public.complete_onboarding() $$, 'complete_onboarding succeeds with the terms and something followed, before any AI answer');
select ok((select not ai_enabled and ai_consent_answered_at is null from public.profiles), 'without an AI answer the AI stays off');
select ok((select onboarding_completed_at = now() from public.profiles), 'it stamps the server time');

-- Without RLS here, so both statements name the user: a used local stack holds other profiles.
reset role;
update public.profiles set onboarding_completed_at = '2020-01-01T00:00:00Z' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select public.complete_onboarding();
reset role;
select is((select onboarding_completed_at::text from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'), '2020-01-01 00:00:00+00', 'a repeat keeps the first stamp');
set local role authenticated;

-- known_triggers is checked against the catalog.
select lives_ok($$ update public.profiles set known_triggers = '{weather,stress}' $$, 'known catalog triggers are accepted');
select throws_ok($$ update public.profiles set known_triggers = '{weather,bogus}' $$, '23514', null, 'a trigger outside the catalog raises 23514');
select throws_ok($$ update public.profiles set known_triggers = '{weather,weather}' $$, '23514', null, 'a repeated trigger raises 23514');

-- priority has the four onboarding choices.
select lives_ok($$ update public.profiles set priority = 'overuse' $$, 'priority overuse is accepted');
select throws_ok($$ update public.profiles set priority = 'doctor' $$, '23514', null, 'the old priority doctor raises 23514');

-- track_period is client-writable.
select lives_ok($$ update public.profiles set track_period = true $$, 'track_period is updatable');
select is((select track_period from public.profiles), true, 'the update applied');

reset role;
select ok(not has_function_privilege('anon', 'public.complete_onboarding()', 'execute'), 'anon cannot execute complete_onboarding');

-- following holds only ids the app knows, at most as many as there are, and the client makes the choice.
set local role authenticated;
select throws_ok($$ update public.profiles set following = '{alzheimer}' $$, '23514', null, 'an unknown condition raises 23514');
select throws_ok($$ update public.profiles set following = '{migraine,migraine,migraine,migraine,migraine}' $$, '23514', null, 'more ids than there are conditions raises 23514');
select lives_ok($$ update public.profiles set following = '{brain_health}' $$, 'a client follows brain health alone');
select lives_ok($$ update public.profiles set following = '{migraine,brain_health}' $$, 'a client follows both');
select throws_ok($$ update public.profiles set following = '{}' $$, '23514', null, 'an onboarded profile cannot follow nothing');
select throws_ok($$ update public.profiles set following_chosen_at = null $$, '42501', null, 'a client cannot write the choice stamp');
reset role;
select ok((select following_chosen_at is not null from public.profiles), 'a write of following stamps the choice');
update public.profiles set following_chosen_at = '2020-01-01T00:00:00Z';
update public.profiles set following = '{migraine}';
select is((select following_chosen_at::text from public.profiles), '2020-01-01 00:00:00+00', 'a later change keeps the first stamp');
update public.profiles set onboarding_completed_at = null, following = '{}';
select is((select following from public.profiles), '{}'::text[], 'before onboarding ends, nothing followed is allowed');

-- family_history: one answer per family question, each yes, no or unsure, written by the client.
set local role authenticated;
select is((select family_history from public.profiles), '{}'::jsonb, 'no family answer by default');
select lives_ok($$ update public.profiles set family_history = '{"dementia": "yes", "migraine": "unsure"}' $$, 'both family answers are accepted');
select lives_ok($$ update public.profiles set family_history = '{}' $$, 'the answers can be cleared');
select throws_ok($$ update public.profiles set family_history = '{"dementia": "maybe"}' $$, '23514', null, 'an answer outside yes, no and unsure raises 23514');
select throws_ok($$ update public.profiles set family_history = '{"dementia": null}' $$, '23514', null, 'a null answer raises 23514');
select throws_ok($$ update public.profiles set family_history = '{"apoe4": "yes"}' $$, '23514', null, 'a key that is no family question raises 23514');
select throws_ok($$ update public.profiles set family_history = '["yes"]' $$, '23514', null, 'a list raises 23514');
reset role;

select * from finish();

rollback;
