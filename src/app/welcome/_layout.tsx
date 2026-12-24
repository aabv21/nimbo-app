import { Stack } from 'expo-router';
import type { Href } from 'expo-router';

import { useAuth } from '../../auth/AuthProvider';
import { nextRoute } from '../../auth/gate';
import { useCondition } from '../../condition/ConditionProvider';
import { SETUP_ORDER, setupSteps } from '../../condition/modules';
import { useTheme } from '../../ui/themeContext';

// No back gesture: the gates (the terms, what to follow, the AI question) are answered, not skipped, and each setup step moves on with its own buttons.
// Each gate opens only while it is the one due; the setup steps of what is followed together, once the gates are answered.
export default function WelcomeLayout(): React.JSX.Element {
  const { color } = useTheme();
  const pack = useCondition();
  // Signed in here, so the intro flag never decides the target.
  const target = nextRoute(useAuth(), { introSeen: true }, pack);
  const steps = setupSteps(pack);
  const firstStep = steps.find((step) => target === `/welcome/${step}`);
  // A screen that stops being due hands over to the one that is, not to the group's alphabetically first screen.
  const due: Href = target === '/welcome/boundary' || target === '/welcome/follow' || target === '/welcome/ai-consent' ? target : firstStep === undefined ? '/' : `/welcome/${firstStep}`;
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, contentStyle: { backgroundColor: color.bg } }}>
      <Stack.Protected guard={target === '/welcome/boundary'} redirectTo={due}>
        <Stack.Screen name="boundary" />
      </Stack.Protected>
      <Stack.Protected guard={target === '/welcome/follow'} redirectTo={due}>
        <Stack.Screen name="follow" />
      </Stack.Protected>
      <Stack.Protected guard={target === '/welcome/ai-consent'} redirectTo={due}>
        <Stack.Screen name="ai-consent" />
      </Stack.Protected>
      {SETUP_ORDER.map((step) => (
        <Stack.Protected key={step} guard={firstStep !== undefined && steps.includes(step)} redirectTo={due}>
          <Stack.Screen name={step} />
        </Stack.Protected>
      ))}
    </Stack>
  );
}
