import { captchaOption, captchaSiteKey, requestCaptcha, setCaptchaHost } from '../captcha';
import { captchaNavigationAllowed, captchaPage, parseCaptchaMessage } from '../captchaPage';

const BASE = 'https://aabv21.github.io/nimbo-privacy/';

afterEach(() => {
  delete process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
});

describe('requestCaptcha', () => {
  test('with no site key the check is off: no token, and nothing has to be mounted', async () => {
    expect(captchaSiteKey()).toBeNull();
    expect(await requestCaptcha()).toEqual({ ok: true, token: undefined });
    process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY = '   ';
    expect(await requestCaptcha()).toEqual({ ok: true, token: undefined });
  });

  test('with a site key and nothing mounted to solve it, it fails: a call never goes out without its token', async () => {
    process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
    expect(captchaSiteKey()).toBe('1x00000000000000000000AA');
    expect(await requestCaptcha()).toEqual({ ok: false });
  });

  test('the mounted host answers, each request asks it again, and a host that throws is a failure', async () => {
    process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
    const solver = jest.fn(() => Promise.resolve({ ok: true as const, token: 'tok-1' }));
    const release = setCaptchaHost(solver);
    expect(await requestCaptcha()).toEqual({ ok: true, token: 'tok-1' });
    expect(await requestCaptcha()).toEqual({ ok: true, token: 'tok-1' });
    expect(solver).toHaveBeenCalledTimes(2);
    release();
    expect(await requestCaptcha()).toEqual({ ok: false });

    const broken = setCaptchaHost(() => Promise.reject(new Error('gone')));
    expect(await requestCaptcha()).toEqual({ ok: false });
    broken();
  });

  test('an older host leaving does not take a newer one away', async () => {
    process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
    const releaseOld = setCaptchaHost(() => Promise.resolve({ ok: true, token: 'old' }));
    const releaseNew = setCaptchaHost(() => Promise.resolve({ ok: true, token: 'new' }));
    releaseOld();
    expect(await requestCaptcha()).toEqual({ ok: true, token: 'new' });
    releaseNew();
  });
});

test('the option is absent when the check is off, so the request is the one sent before', () => {
  expect(captchaOption(undefined)).toEqual({});
  expect(captchaOption('tok')).toEqual({ captchaToken: 'tok' });
});

describe('the page', () => {
  const page = captchaPage({ siteKey: '1x00000000000000000000AA', theme: 'dark', language: 'es' });

  test('renders Turnstile explicitly, hidden unless a tap is needed, with one attempt and no refresh', () => {
    expect(page).toContain('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad');
    expect(page).toContain('"sitekey":"1x00000000000000000000AA"');
    expect(page).toContain('"theme":"dark"');
    expect(page).toContain('"language":"es"');
    expect(page).toContain("appearance: 'interaction-only'");
    expect(page).toContain("retry: 'never'");
    expect(page).toContain("'refresh-expired': 'never'");
    // Nothing but Cloudflare's script is loaded.
    expect([...page.matchAll(/src="([^"]+)"/g)].map((match) => match[1])).toEqual(['https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad']);
  });

  test('a value cannot close the script it is embedded in', () => {
    const hostile = captchaPage({ siteKey: '</script><script>alert(1)</script>', theme: 'light', language: 'en' });
    expect(hostile).not.toContain('</script><script>alert(1)');
    expect(hostile).toContain('\\u003c/script>');
  });
});

describe('parseCaptchaMessage', () => {
  test('reads the four messages the page sends', () => {
    expect(parseCaptchaMessage('{"type":"token","token":"abc.def"}')).toEqual({ type: 'token', token: 'abc.def' });
    expect(parseCaptchaMessage('{"type":"interactive"}')).toEqual({ type: 'interactive' });
    expect(parseCaptchaMessage('{"type":"passive"}')).toEqual({ type: 'passive' });
    expect(parseCaptchaMessage('{"type":"failed","reason":"timeout"}')).toEqual({ type: 'failed', reason: 'timeout' });
  });

  test.each([
    ['not JSON', 'token'],
    ['a list', '[]'],
    ['null', 'null'],
    ['an unknown type', '{"type":"redirect","url":"https://example.com"}'],
    ['an empty token', '{"type":"token","token":""}'],
    ['a token that is not text', '{"type":"token","token":123}'],
    ['a token longer than Turnstile makes', JSON.stringify({ type: 'token', token: 'a'.repeat(2049) })],
    ['a failure with an unknown reason', '{"type":"failed","reason":"because"}'],
  ])('%s is ignored', (_name, data) => {
    expect(parseCaptchaMessage(data)).toBeNull();
  });
});

test('the page may load itself, blank frames and Cloudflare\'s challenge, and nothing else', () => {
  expect(captchaNavigationAllowed(BASE, BASE)).toBe(true);
  expect(captchaNavigationAllowed('about:blank', BASE)).toBe(true);
  expect(captchaNavigationAllowed('about:srcdoc', BASE)).toBe(true);
  expect(captchaNavigationAllowed('https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/ov2', BASE)).toBe(true);
  expect(captchaNavigationAllowed('https://www.cloudflare.com/privacypolicy/', BASE)).toBe(false);
  expect(captchaNavigationAllowed('https://challenges.cloudflare.com.evil.example/x', BASE)).toBe(false);
  expect(captchaNavigationAllowed('https://aabv21.github.io/other/', BASE)).toBe(false);
  expect(captchaNavigationAllowed('http://challenges.cloudflare.com/x', BASE)).toBe(false);
});
