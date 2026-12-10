import { followedPack, NOTHING_FOLLOWED } from '../../condition';
import { kvSet } from '../../lib/kv';
import { READY_PROFILE } from '../../test/authMock';
import { brainHealth, checkinOnly, episodesAndCabinet, migraine } from '../../test/conditionFixture';
import { readCachedProfileSync } from '../../profile/profileRepository';
import { nextRoute } from '../gate';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));

const done = '2026-11-26T00:00:00Z';
const seen = { introSeen: true };
// Answered to this build's texts, with the AI off, and what to follow chosen.
const current = { termsVersion: '2026-12-01', aiEnabled: false, aiConsentVersion: '2026-12-01', followingChosenAt: '2026-11-26T00:00:00Z' };
const pending = { ...current, adultConfirmedAt: null, boundaryAcceptedAt: null, aiConsentAnsweredAt: null, onboardingCompletedAt: null };
const consented = { ...current, adultConfirmedAt: done, boundaryAcceptedAt: done, aiConsentAnsweredAt: done };
const onboarded = { ...consented, onboardingCompletedAt: done };

test.each([
  [{ status: 'loading', profile: null }, '/loading'],
  [{ status: 'signedOut', profile: null }, '/sign-in'],
  // A signed-in user whose profile could not be read is never sent to the consent screens.
  [{ status: 'signedIn', profile: null }, '/loading'],
  [{ status: 'signedIn', profile: { ...pending, termsVersion: null } }, '/welcome/boundary'],
  [{ status: 'signedIn', profile: { ...pending, adultConfirmedAt: done } }, '/welcome/boundary'],
  [{ status: 'signedIn', profile: { ...pending, boundaryAcceptedAt: done } }, '/welcome/boundary'],
  [{ status: 'signedIn', profile: { ...pending, adultConfirmedAt: done, boundaryAcceptedAt: done } }, '/welcome/ai-consent'],
  [{ status: 'signedIn', profile: { ...consented, onboardingCompletedAt: null } }, '/welcome/triggers'],
  [{ status: 'signedIn', profile: onboarded }, '/today'],
  // Terms re-consent: an answer to an older text is asked again, onboarded or not; a newer one is never downgraded.
  [{ status: 'signedIn', profile: { ...onboarded, termsVersion: '2026-11-01' } }, '/welcome/boundary'],
  [{ status: 'signedIn', profile: { ...onboarded, termsVersion: null } }, '/welcome/boundary'],
  [{ status: 'signedIn', profile: { ...onboarded, termsVersion: '2027-01-01' } }, '/today'],
  // AI re-consent never locks an onboarded user out (offline included): Today, with the AI off on the phone (`aiActive`).
  [{ status: 'signedIn', profile: { ...onboarded, aiEnabled: true, aiConsentVersion: null } }, '/today'],
  [{ status: 'signedIn', profile: { ...onboarded, aiEnabled: true, aiConsentVersion: '2026-11-01' } }, '/today'],
  // Before onboarding ends, an older AI answer is asked again on its screen.
  [{ status: 'signedIn', profile: { ...consented, onboardingCompletedAt: null, aiEnabled: true, aiConsentVersion: '2026-11-01' } }, '/welcome/ai-consent'],
  [{ status: 'signedIn', profile: { ...onboarded, aiEnabled: true, aiConsentVersion: '2026-12-01' } }, '/today'],
  [{ status: 'signedIn', profile: { ...onboarded, aiEnabled: false, aiConsentVersion: null } }, '/today'],
  // Terms come first: both outdated opens the boundary.
  [{ status: 'signedIn', profile: { ...onboarded, termsVersion: '2026-11-01', aiEnabled: true, aiConsentVersion: null } }, '/welcome/boundary'],
] as const)('nextRoute(%j) is %s once the intro was seen', (auth, route) => {
  expect(nextRoute(auth, seen, migraine)).toBe(route);
});

// What is followed decides what is asked between the terms and Today.
test.each([
  ['the companion is not followed, so the AI is never asked', checkinOnly, { ...pending, adultConfirmedAt: done, boundaryAcceptedAt: done }, '/today'],
  ['the first setup step is the first one a followed module brings', episodesAndCabinet, { ...pending, adultConfirmedAt: done, boundaryAcceptedAt: done }, '/welcome/triggers'],
  ['the terms come first whatever is followed', checkinOnly, { ...pending, termsVersion: null }, '/welcome/boundary'],
  // Someone who adds the companion once onboarded answers from Profile: the question never takes Today away.
  ['an onboarded user without an AI answer stays on Today', migraine, { ...onboarded, aiConsentAnsweredAt: null }, '/today'],
] as const)('%s', (_name, pack, profile, route) => {
  expect(nextRoute({ status: 'signedIn', profile }, seen, pack)).toBe(route);
});

// What to follow is asked once, after the terms and before anything that depends on the answer.
const accepted = { ...pending, adultConfirmedAt: done, boundaryAcceptedAt: done };
test.each([
  ['the choice comes after the terms, before the AI question', migraine, { ...accepted, followingChosenAt: null }, '/welcome/follow'],
  ['the terms still come first', migraine, { ...pending, followingChosenAt: null }, '/welcome/boundary'],
  ['the choice is asked whatever the default follows', brainHealth, { ...accepted, followingChosenAt: null }, '/welcome/follow'],
  ['migraine chosen: the AI question is next', migraine, accepted, '/welcome/ai-consent'],
  ['migraine chosen and the AI answered: its first setup step', migraine, { ...consented, onboardingCompletedAt: null }, '/welcome/triggers'],
  ['brain health chosen: no AI question and no setup step, so Today', brainHealth, accepted, '/today'],
  ['both chosen: the AI question, as the companion is followed', followedPack(['migraine', 'brain_health']) ?? NOTHING_FOLLOWED, accepted, '/welcome/ai-consent'],
  ['both chosen and the AI answered: migraine\'s first setup step', followedPack(['migraine', 'brain_health']) ?? NOTHING_FOLLOWED, { ...consented, onboardingCompletedAt: null }, '/welcome/triggers'],
  // An account from before the choice existed never chose, and is never taken out of Today to do it.
  ['an onboarded user who never chose stays on Today', migraine, { ...onboarded, followingChosenAt: null }, '/today'],
] as const)('%s', (_name, pack, profile, route) => {
  expect(nextRoute({ status: 'signedIn', profile }, seen, pack)).toBe(route);
});

test('a signed-out phone that never saw the intro opens on it', () => {
  expect(nextRoute({ status: 'signedOut', profile: null }, { introSeen: false }, migraine)).toBe('/intro');
});

test('the intro flag matters only while signed out', () => {
  expect(nextRoute({ status: 'loading', profile: null }, { introSeen: false }, migraine)).toBe('/loading');
  expect(nextRoute({ status: 'signedIn', profile: onboarded }, { introSeen: false }, migraine)).toBe('/today');
});

// Never released, so only a development phone carries such a copy: it runs the setup steps once, never the loading view.
test('a profile cached by the previous build, opened offline, routes to the setup steps rather than the loading view', () => {
  const wave1: Record<string, unknown> = { ...READY_PROFILE, onboardingCompletedAt: null };
  delete wave1['knownTriggers'];
  delete wave1['priority'];
  delete wave1['trackPeriod'];
  kvSet('profile.u1', JSON.stringify(wave1));

  expect(nextRoute({ status: 'signedIn', profile: readCachedProfileSync('u1') }, seen, migraine)).toBe('/welcome/triggers');
});

test('a profile cached before consent versions existed, opened offline, asks for the terms again rather than the loading view', () => {
  const unversioned: Record<string, unknown> = { ...READY_PROFILE };
  delete unversioned['termsVersion'];
  delete unversioned['aiConsentVersion'];
  kvSet('profile.u2', JSON.stringify(unversioned));

  expect(nextRoute({ status: 'signedIn', profile: readCachedProfileSync('u2') }, seen, migraine)).toBe('/welcome/boundary');
});

test('an onboarded profile cached before people could choose, opened offline, stays on Today', () => {
  const earlier: Record<string, unknown> = { ...READY_PROFILE };
  delete earlier['following'];
  kvSet('profile.u3', JSON.stringify(earlier));
  const profile = readCachedProfileSync('u3');

  expect(nextRoute({ status: 'signedIn', profile }, seen, followedPack(profile?.following ?? []) ?? NOTHING_FOLLOWED)).toBe('/today');
});
