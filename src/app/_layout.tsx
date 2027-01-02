import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular';
import { Literata_400Regular_Italic } from '@expo-google-fonts/literata/400Regular_Italic';
import { Literata_600SemiBold } from '@expo-google-fonts/literata/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { needsAiReconsent } from '../account/consent';
import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { CaptchaHost } from '../auth/CaptchaHost';
import { authErrorMessage } from '../auth/errors';
import { nextRoute } from '../auth/gate';
import { useSignOut } from '../auth/useSignOut';
import { ReminderSync } from '../cabinet/ReminderSync';
import { clearReminders } from '../cabinet/reminders';
import { hasModules, NOTHING_FOLLOWED } from '../condition';
import { useCondition } from '../condition/ConditionProvider';
import { FollowedProvider } from '../condition/FollowedProvider';
import { routeAllowed, setupSteps } from '../condition/modules';
import { useLongAttackWatch } from '../episodes/useLongAttackWatch';
import { useI18n } from '../i18n';
import { I18nProvider } from '../i18n/I18nProvider';
import { SyncProvider } from '../lib/sync/SyncProvider';
import { readIntroSeen } from '../onboarding/introSeen';
import { completeOnboarding } from '../profile/profileRepository';
import { useLanguageSync } from '../profile/useLanguageSync';
import { PushClaimSync } from '../push/PushClaimSync';
import { PushSync } from '../push/PushSync';
import { PushTapSync } from '../push/PushTapSync';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, space, type } from '../ui/theme';
import { ThemeProvider } from '../ui/ThemeProvider';
import { useTheme } from '../ui/themeContext';

type ScreenOptions = NonNullable<ComponentProps<typeof Stack.Screen>['options']>;

// The splash stays until the fonts are in, so no screen paints in the system font first.
void SplashScreen.preventAutoHideAsync();

/**
 * Shown in place of the stack while the session or the profile is unknown; there is no route for it.
 * A signed-in user whose profile cannot be read (offline with no cache, or no row) can retry or sign out.
 */
function LoadingView(): React.JSX.Element {
  const { status, refreshProfile } = useAuth();
  const { t } = useI18n();
  const { color } = useTheme();
  const signOut = useSignOut();
  const [retrying, setRetrying] = useState(false);

  const retry = async (): Promise<void> => {
    setRetrying(true);
    try {
      await refreshProfile();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Screen scroll={false} contentStyle={styles.center}>
      <Text accessibilityRole="progressbar" style={[styles.loading, { color: color.textMuted }]}>
        {t('common.loading')}
      </Text>
      {status === 'signedIn' ? (
        <View style={styles.actions}>
          {signOut.error === undefined ? null : <Notice tone="danger" title={t(authErrorMessage(signOut.error))} />}
          <Button
            variant="secondary"
            label={t('error.retry')}
            loading={retrying}
            loadingLabel={t('common.loading')}
            disabled={signOut.signingOut}
            onPress={() => {
              void retry();
            }}
          />
          <Button
            variant="secondary"
            label={t('profile.signOut')}
            loading={signOut.signingOut}
            loadingLabel={t('common.loading')}
            disabled={retrying}
            onPress={signOut.signOut}
          />
        </View>
      ) : null}
    </Screen>
  );
}

/** Rendered only where urgent care is reachable, so its push always lands on a registered screen. */
function LongAttackWatch({ userId }: { userId: string | null }): null {
  useLongAttackWatch(userId);
  return null;
}

/** Nothing followed has a setup step, so no step ended onboarding: the first Today does. */
function FinishOnboarding({ userId }: { userId: string }): null {
  const { patchProfile } = useAuth();
  useEffect(() => {
    try {
      patchProfile({ onboardingCompletedAt: completeOnboarding(userId) });
    } catch {
      // The local store refused the write: the next launch lands here again.
    }
  }, [userId, patchProfile]);
  return null;
}

/** Keyed by account, so a language save on its way for one account is never taken as sent for the next. */
function LanguageSync(): null {
  useLanguageSync();
  return null;
}

/**
 * Guards every screen by the account state and the condition's modules (`Stack.Protected`). A guarded screen stays
 * registered but renders a replace to the landing route instead of itself, so a deep link to a screen the user may not
 * reach never mounts it: the landing route forwards to the one that is.
 */
function GatedStack(): React.JSX.Element {
  const auth = useAuth();
  const pack = useCondition();
  const { color } = useTheme();
  const target = nextRoute(auth, { introSeen: readIntroSeen() }, pack);
  const inSetup = setupSteps(pack).some((step) => target === `/welcome/${step}`);
  // Every root screen is registered through this, so the module manifest alone decides which routes a condition opens
  // (a root screen's name is its first path segment); `condition-fixture.test.tsx` walks the manifest's routes.
  const screen = (name: string, options?: ScreenOptions): React.JSX.Element => (
    <Stack.Protected guard={routeAllowed(pack, name)}>
      <Stack.Screen name={name} {...(options === undefined ? {} : { options })} />
    </Stack.Protected>
  );

  // A sign-out made while the app was closed (or a clear the process died in) leaves reminders behind: any launch
  // that lands anywhere but Today cancels them (an account still in onboarding has none to keep). `/loading` is
  // undecided, so it waits for the target it resolves to.
  // The same holds on Today once nothing followed has a cabinet: `ReminderSync` is gone, and so must its schedule be.
  const cabinet = hasModules(pack, 'cabinet');
  useEffect(() => {
    if (target !== '/loading' && (target !== '/today' || !cabinet)) clearReminders().catch(() => undefined);
  }, [target, cabinet]);

  if (target === '/loading') {
    return <LoadingView />;
  }
  return (
    <>
      {/* Not with nothing this build knows: a build that does still has that condition's steps to ask. */}
      {target === '/today' && auth.userId !== null && auth.profile?.onboardingCompletedAt === null && pack !== NOTHING_FOLLOWED ? (
        <FinishOnboarding userId={auth.userId} />
      ) : null}
      {target === '/today' ? <LongAttackWatch userId={auth.userId} /> : null}
      {/* Gone with the signed-in tree, or with the cabinet no longer followed: either way the account's reminders are cancelled. */}
      {target === '/today' && auth.userId !== null && hasModules(pack, 'cabinet') ? <ReminderSync userId={auth.userId} /> : null}
      {target === '/today' && auth.userId !== null ? <LanguageSync key={auth.userId} /> : null}
      {/* Only where Today is registered, so a tap on a push always lands on a screen that exists. */}
      {target === '/today' && auth.userId !== null ? (
        <>
          {/* Only the signals push: someone who follows nothing with them registers no token. */}
          {hasModules(pack, 'signals') ? <PushSync key={`push-${auth.userId}`} userId={auth.userId} /> : null}
          <PushClaimSync key={`claim-${auth.userId}`} userId={auth.userId} />
          <PushTapSync />
        </>
      ) : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}>
        {screen('index')}
        {/* Signed out: the intro stays registered after it is marked seen, so leaving it never unmounts it mid-step. */}
        <Stack.Protected guard={target === '/intro' || target === '/sign-in'}>{screen('(auth)')}</Stack.Protected>
        <Stack.Protected guard={target === '/welcome/boundary' || target === '/welcome/follow' || target === '/welcome/ai-consent' || inSetup}>
          {screen('welcome')}
        </Stack.Protected>
        {/* The medications setup step adds through the cabinet form. */}
        <Stack.Protected guard={target === '/today' || inSetup}>{screen('cabinet')}</Stack.Protected>
        {/* The AI consent again, only while a newer AI text awaits an onboarded user's answer (opened from the prompts). */}
        <Stack.Protected guard={target === '/today' && auth.profile !== null && needsAiReconsent(auth.profile)}>
          {screen('ai-consent')}
        </Stack.Protected>
        <Stack.Protected guard={target === '/today'}>
          {screen('(tabs)')}
          {screen('episode')}
          {screen('memory')}
          {screen('evidence')}
          {screen('care-log')}
          {screen('care-medications')}
          {screen('care-summary')}
          {screen('carer-check')}
          {screen('support')}
          {/* Sharing belongs to the account, like the data rights: no manifest row owns these two. */}
          {screen('contacts')}
          {screen('shared')}
          {screen('export')}
          {screen('delete-account')}
          {/* Draws its own scrim and sheet motion over Today, which stays visible below it. */}
          {screen('checkin', { presentation: 'transparentModal', animation: 'none' })}
          {/* Opens over anything at once and cannot be swiped away: leaving is a choice on the screen. */}
          {screen('urgent-care', { presentation: 'fullScreenModal', animation: 'none', gestureEnabled: false })}
          {/* Crisis mode draws its own fade over the screen it came from, which stays visible below it. */}
          {screen('crisis', { presentation: 'transparentModal', animation: 'none' })}
        </Stack.Protected>
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  loading: { fontFamily: fonts.body, fontSize: type.body },
  actions: { alignSelf: 'stretch', gap: space[2] },
});

export default function RootLayout(): React.JSX.Element | null {
  const [loaded, error] = useFonts({
    Literata_400Regular,
    Literata_400Regular_Italic,
    Literata_600SemiBold,
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_700Bold,
  });
  // A font that fails to load falls back to the system face rather than holding the app.
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <KeyboardProvider>
      <AuthProvider>
        <SyncProvider>
          <I18nProvider>
            <ThemeProvider>
              <FollowedProvider>
                <GatedStack />
              </FollowedProvider>
              {/* After the screens, so the card of a check that needs a tap is drawn over them. */}
              <CaptchaHost />
            </ThemeProvider>
          </I18nProvider>
        </SyncProvider>
      </AuthProvider>
    </KeyboardProvider>
  );
}
