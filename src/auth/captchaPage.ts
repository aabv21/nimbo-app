// The page the captcha's WebView shows: Cloudflare's Turnstile widget and nothing else. It reports to the app through
// `postMessage` and never receives anything the person typed.
import type { Locale } from '../i18n';

export interface CaptchaPageParams {
  siteKey: string;
  theme: 'light' | 'dark';
  language: Locale;
}

/** What the page may tell the app. `interactive`: the widget needs a tap, so it has to be shown. */
export type CaptchaMessage =
  | { type: 'token'; token: string }
  | { type: 'interactive' }
  | { type: 'passive' }
  | { type: 'failed'; reason: 'error' | 'expired' | 'timeout' | 'unsupported' | 'script' };

/** Turnstile's longest token (its docs give 2048 characters). */
const TOKEN_MAX = 2048;
const REASONS: readonly string[] = ['error', 'expired', 'timeout', 'unsupported', 'script'];

/** The page's message, or null for anything else: the page is the only sender, but its text is still checked. */
export function parseCaptchaMessage(data: string): CaptchaMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { type, token, reason } = value as { type?: unknown; token?: unknown; reason?: unknown };
  if (type === 'token') return typeof token === 'string' && token !== '' && token.length <= TOKEN_MAX ? { type, token } : null;
  if (type === 'interactive' || type === 'passive') return { type };
  if (type === 'failed' && typeof reason === 'string' && REASONS.includes(reason)) return { type, reason: reason as (CaptchaMessage & { type: 'failed' })['reason'] };
  return null;
}

/**
 * The widget rendered explicitly. `interaction-only` keeps it out of sight unless Cloudflare asks for a tap, and it
 * neither retries nor refreshes by itself: one request, one answer. The parameters are embedded as JSON with `<` escaped,
 * so no value can close the script.
 */
export function captchaPage(params: CaptchaPageParams): string {
  const json = JSON.stringify({ sitekey: params.siteKey, theme: params.theme, language: params.language }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">
<style>html,body{margin:0;padding:0;background:transparent}#widget{display:flex;justify-content:center}</style>
</head>
<body>
<div id="widget"></div>
<script>
var params = ${json};
function send(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
function failed(reason) { return function () { send({ type: 'failed', reason: reason }); return true; }; }
function onTurnstileLoad() {
  try {
    turnstile.render('#widget', {
      sitekey: params.sitekey,
      theme: params.theme,
      language: params.language,
      size: 'flexible',
      appearance: 'interaction-only',
      retry: 'never',
      'refresh-expired': 'never',
      'refresh-timeout': 'never',
      callback: function (token) { send({ type: 'token', token: token }); },
      'error-callback': failed('error'),
      'expired-callback': failed('expired'),
      'timeout-callback': failed('timeout'),
      'unsupported-callback': failed('unsupported'),
      'before-interactive-callback': function () { send({ type: 'interactive' }); },
      'after-interactive-callback': function () { send({ type: 'passive' }); }
    });
  } catch (error) {
    send({ type: 'failed', reason: 'error' });
  }
}
</script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad" async defer onerror="send({ type: 'failed', reason: 'script' })"></script>
</body>
</html>`;
}

/** Where the page may go: itself, Cloudflare's challenge frames and blank frames. Anything else is a link, not the check. */
export function captchaNavigationAllowed(url: string, baseUrl: string): boolean {
  return url === baseUrl || url.startsWith('about:') || url.startsWith('https://challenges.cloudflare.com/');
}
