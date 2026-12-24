import { needsAiReconsent, needsTermsConsent } from '../account/consent';
import { hasModules } from '../condition';
import type { ConditionPack } from '../condition';
import { setupSteps } from '../condition/modules';
import type { SetupStep } from '../condition/modules';
import type { Profile } from '../profile/profileRepository';

export type GateRoute =
  | '/loading'
  | '/intro'
  | '/sign-in'
  | '/welcome/boundary'
  | '/welcome/follow'
  | '/welcome/ai-consent'
  | `/welcome/${SetupStep}`
  | '/today';

/**
 * Where the account state sends the user. A signed-in user whose profile could not be read stays on
 * `/loading`: an unread profile is not an unanswered consent, so it never reaches the consent screens.
 * What to follow is chosen once, after the terms; the AI question and the setup steps are those of that choice.
 * The setup steps, those of the modules in `pack`, last until `complete_onboarding` stamps the profile; with none, Today
 * opens and the root layout stamps it. Terms answered to an older text than this build's are asked again, onboarded or not.
 */
export function nextRoute(
  auth: {
    status: 'loading' | 'signedOut' | 'signedIn';
    profile: Pick<
      Profile,
      'adultConfirmedAt' | 'boundaryAcceptedAt' | 'termsVersion' | 'aiConsentAnsweredAt' | 'aiEnabled' | 'aiConsentVersion' | 'onboardingCompletedAt' | 'followingChosenAt'
    > | null;
  },
  device: { introSeen: boolean },
  pack: ConditionPack,
): GateRoute {
  if (auth.status === 'loading') return '/loading';
  if (auth.status === 'signedOut') return device.introSeen ? '/sign-in' : '/intro';
  const { profile } = auth;
  if (profile === null) return '/loading';
  if (profile.adultConfirmedAt === null || profile.boundaryAcceptedAt === null || needsTermsConsent(profile)) return '/welcome/boundary';
  // Onboarded users answer the AI question, or a newer AI text, from Profile or the Companion tab: it never blocks Today offline.
  if (profile.onboardingCompletedAt !== null) return '/today';
  if (profile.followingChosenAt === null) return '/welcome/follow';
  if (hasModules(pack, 'companion') && (profile.aiConsentAnsweredAt === null || needsAiReconsent(profile))) return '/welcome/ai-consent';
  const [first] = setupSteps(pack);
  return first === undefined ? '/today' : `/welcome/${first}`;
}
