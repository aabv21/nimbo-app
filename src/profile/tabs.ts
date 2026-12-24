import type { ConditionPack } from '../condition';
import { tabsFor } from '../condition/modules';
import type { Profile } from './profileRepository';

export type TabName = 'today' | 'companion' | 'history' | 'profile';

const ALL: readonly TabName[] = ['today', 'companion', 'history', 'profile'];
const WITHOUT_AI: readonly TabName[] = ['today', 'history', 'profile'];

/**
 * With the AI off the companion tab is gone, not disabled: the rest of the app is complete without it. A tab whose
 * module the condition leaves out is gone the same way.
 */
export function visibleTabs(profile: Pick<Profile, 'aiEnabled'>, pack: ConditionPack): readonly TabName[] {
  return tabsFor(pack, profile.aiEnabled ? ALL : WITHOUT_AI);
}
