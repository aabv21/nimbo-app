// A setup step's place among those the followed modules bring (`setupSteps`), and the way on from it.
import { router } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { hasModules } from '../condition';
import type { ConditionPack } from '../condition';
import { useCondition } from '../condition/ConditionProvider';
import { setupSteps } from '../condition/modules';
import type { SetupStep } from '../condition/modules';
import { completeOnboarding } from '../profile/profileRepository';

/** The progress bars: the AI consent first, when the companion is followed, then the setup steps. */
export function setupTotal(pack: ConditionPack): number {
  return setupSteps(pack).length + (hasModules(pack, 'companion') ? 1 : 0);
}

export function useSetupStep(step: SetupStep): { done: number; total: number; advance: () => void; failed: boolean } {
  const pack = useCondition();
  const { userId, patchProfile } = useAuth();
  const [failed, setFailed] = useState(false);
  const steps = setupSteps(pack);
  const index = steps.indexOf(step);
  const after = steps[index + 1];

  const advance = (): void => {
    setFailed(false);
    if (after !== undefined) {
      router.push(`/welcome/${after}`);
      return;
    }
    if (userId === null) return;
    try {
      // The last step ends onboarding; the root layout's gate then opens Today.
      patchProfile({ onboardingCompletedAt: completeOnboarding(userId) });
    } catch {
      // The local store refused the write: nothing was queued, so the step stays for another try.
      setFailed(true);
    }
  };

  const total = setupTotal(pack);
  return { done: total - steps.length + index + 1, total, advance, failed };
}
