// Puts what the signed-in person follows (`profile.following`) in view: the phone's one way from an account to a pack.
import { useAuth } from '../auth/AuthProvider';
import { ConditionProvider } from './ConditionProvider';
import { followedPack, NOTHING_FOLLOWED } from './index';

/** Signed out, or with nothing this build knows, only the shell shows: never a condition the person did not choose. */
export function FollowedProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { profile } = useAuth();
  return <ConditionProvider pack={followedPack(profile?.following ?? []) ?? NOTHING_FOLLOWED}>{children}</ConditionProvider>;
}
