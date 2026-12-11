// Solves the captcha for the auth calls: a WebView with Cloudflare Turnstile, mounted only while a call waits for its
// token. Most checks pass with nothing on screen; when Cloudflare asks for a tap, a small card shows the widget.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { POLICY_BASE_URL } from '../account/consent';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { alpha } from '../ui/color';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { captchaSiteKey, setCaptchaHost } from './captcha';
import type { CaptchaResult } from './captcha';
import { captchaNavigationAllowed, captchaPage, parseCaptchaMessage } from './captchaPage';

/** A check that neither answers nor asks for a tap in this long has failed: the person is waiting on a button. */
export const CAPTCHA_TIMEOUT_MS = 30_000;
/** The page's address: the widget's hostname is the policy site's, which the Turnstile widget lists. */
const BASE_URL = POLICY_BASE_URL;
const WIDGET_HEIGHT = 72;

interface Pending {
  id: number;
  resolve: (result: CaptchaResult) => void;
}

/** Mounted once, over the screens. Renders nothing while no call waits, and nothing at all without a site key. */
export function CaptchaHost(): React.JSX.Element | null {
  const { t, locale } = useI18n();
  const { name, color } = useTheme();
  const siteKey = captchaSiteKey();
  const [pending, setPending] = useState<Pending | null>(null);
  const [interactive, setInteractive] = useState(false);
  const current = useRef<Pending | null>(null);
  const requests = useRef(0);

  const settle = useCallback((result: CaptchaResult): void => {
    const waiting = current.current;
    if (waiting === null) return;
    current.current = null;
    setPending(null);
    setInteractive(false);
    waiting.resolve(result);
  }, []);

  useEffect(() => {
    if (siteKey === null) return undefined;
    const release = setCaptchaHost(
      () =>
        new Promise<CaptchaResult>((resolve) => {
          // One check at a time: the buttons that ask are disabled while they wait, so a second one is a bug, not a queue.
          if (current.current !== null) {
            resolve({ ok: false });
            return;
          }
          requests.current += 1;
          const next = { id: requests.current, resolve };
          current.current = next;
          setPending(next);
        }),
    );
    return () => {
      release();
      // Gone with a call still waiting: it fails, so its button never spins for ever.
      settle({ ok: false });
    };
  }, [siteKey, settle]);

  // Not while the person is looking at the widget: Turnstile's own timeout ends that.
  useEffect(() => {
    if (pending === null || interactive) return undefined;
    const timer = setTimeout(() => {
      settle({ ok: false });
    }, CAPTCHA_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [pending, interactive, settle]);

  useEffect(() => {
    if (!interactive) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      settle({ ok: false });
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [interactive, settle]);

  if (siteKey === null || pending === null) return null;

  return (
    <View
      testID="captcha-host"
      // Until a tap is needed it is out of sight, out of reach and out of the screen reader's way.
      pointerEvents={interactive ? 'auto' : 'none'}
      accessibilityElementsHidden={!interactive}
      importantForAccessibility={interactive ? 'yes' : 'no-hide-descendants'}
      accessibilityViewIsModal={interactive}
      style={[StyleSheet.absoluteFill, styles.center, { opacity: interactive ? 1 : 0, backgroundColor: alpha(color.bg, 0.8) }]}
    >
      <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {t('captcha.title')}
        </Text>
        <Text style={[styles.body, { color: color.text }]}>{t('captcha.body')}</Text>
        <WebView
          // A new page per check: a token is spent by the call that carries it.
          key={pending.id}
          testID="captcha-webview"
          source={{ html: captchaPage({ siteKey, theme: name === 'day' ? 'light' : 'dark', language: locale }), baseUrl: BASE_URL }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          onShouldStartLoadWithRequest={(request) => {
            // Only a frame known to be Cloudflare's own inner frame loads freely; a missing flag is treated as the page.
            const topFrame: unknown = request.isTopFrame;
            return topFrame === false || captchaNavigationAllowed(request.url, BASE_URL);
          }}
          onMessage={(event) => {
            const message = parseCaptchaMessage(event.nativeEvent.data);
            if (message === null) return;
            if (message.type === 'token') settle({ ok: true, token: message.token });
            else if (message.type === 'failed') settle({ ok: false });
            else setInteractive(message.type === 'interactive');
          }}
          onError={() => {
            settle({ ok: false });
          }}
          style={styles.widget}
        />
        <Button
          testID="captcha-cancel"
          variant="secondary"
          label={t('common.cancel')}
          onPress={() => {
            settle({ ok: false });
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', padding: space[3] },
  card: { alignSelf: 'stretch', gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  title: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  widget: { height: WIDGET_HEIGHT, backgroundColor: 'transparent' },
});
