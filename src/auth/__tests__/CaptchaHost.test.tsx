import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { requestCaptcha } from '../captcha';
import type { CaptchaResult } from '../captcha';
import { CAPTCHA_TIMEOUT_MS, CaptchaHost } from '../CaptchaHost';
import { translate } from '../../i18n';

// The native WebView does not run under Jest: this stand-in keeps the props the host gives it, so a test can read the
// page it was handed and answer as the page would.
interface WebViewProps {
  source: { html: string; baseUrl: string };
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onError: () => void;
  onShouldStartLoadWithRequest: (request: { url: string; isTopFrame?: boolean }) => boolean;
}
const mockWebView: { props: WebViewProps | null; mounts: number } = { props: null, mounts: 0 };
jest.mock('react-native-webview', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WebView: (props: WebViewProps & { testID?: string }) => {
      mockWebView.props = props;
      useEffect(() => {
        mockWebView.mounts += 1;
      }, []);
      return <View testID={props.testID} />;
    },
  };
});

const say = async (message: object | string): Promise<void> => {
  await act(() => {
    mockWebView.props?.onMessage({ nativeEvent: { data: typeof message === 'string' ? message : JSON.stringify(message) } });
  });
};

/** Starts a check and waits for the host to show its page. In an object: an async function would wait for a bare promise. */
async function ask(): Promise<{ result: Promise<CaptchaResult> }> {
  let result: Promise<CaptchaResult> = Promise.resolve({ ok: false });
  await act(() => {
    result = requestCaptcha();
  });
  return { result };
}

beforeEach(() => {
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
  mockWebView.props = null;
  mockWebView.mounts = 0;
});

afterEach(() => {
  jest.useRealTimers();
  delete process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
});

test('without a site key the host renders nothing and takes no request', async () => {
  delete process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
  await render(<CaptchaHost />);
  expect(await requestCaptcha()).toEqual({ ok: true, token: undefined });
  expect(screen.queryByTestId('captcha-host')).not.toBeOnTheScreen();
  expect(mockWebView.mounts).toBe(0);
});

test('nothing is mounted until a call asks; then the page loads on the policy site\'s address, unseen and out of reach', async () => {
  await render(<CaptchaHost />);
  expect(screen.queryByTestId('captcha-host')).not.toBeOnTheScreen();

  const { result: result } = await ask();
  const host = screen.getByTestId('captcha-host', { includeHiddenElements: true });
  expect(host).toHaveStyle({ opacity: 0 });
  expect(host.props.pointerEvents).toBe('none');
  expect(host.props.accessibilityElementsHidden).toBe(true);
  expect(mockWebView.props?.source.baseUrl).toBe('https://aabv21.github.io/nimbo-privacy/');
  expect(mockWebView.props?.source.html).toContain('"sitekey":"1x00000000000000000000AA"');

  await say({ type: 'token', token: 'tok-abc' });
  expect(await result).toEqual({ ok: true, token: 'tok-abc' });
  expect(screen.queryByTestId('captcha-host')).not.toBeOnTheScreen();
});

test('each check gets a new page: a token is never reused', async () => {
  await render(<CaptchaHost />);
  const { result: first } = await ask();
  await say({ type: 'token', token: 'one' });
  expect(await first).toEqual({ ok: true, token: 'one' });
  const { result: second } = await ask();
  expect(mockWebView.mounts).toBe(2);
  await say({ type: 'token', token: 'two' });
  expect(await second).toEqual({ ok: true, token: 'two' });
});

test('when Cloudflare asks for a tap, the card shows with a way out; Cancel fails the check', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await say({ type: 'interactive' });
  const host = screen.getByTestId('captcha-host');
  expect(host).toHaveStyle({ opacity: 1 });
  expect(host.props.pointerEvents).toBe('auto');
  expect(host.props.accessibilityViewIsModal).toBe(true);
  expect(screen.getByRole('header', { name: translate('en', 'captcha.title') })).toBeOnTheScreen();

  await fireEvent.press(screen.getByTestId('captcha-cancel'));
  expect(await result).toEqual({ ok: false });
  expect(screen.queryByTestId('captcha-host')).not.toBeOnTheScreen();
});

test('the tap done, the card goes out of sight again while the token comes', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await say({ type: 'interactive' });
  await say({ type: 'passive' });
  expect(screen.getByTestId('captcha-host', { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
  await say({ type: 'token', token: 'tok' });
  expect(await result).toEqual({ ok: true, token: 'tok' });
});

test('the back button fails a check that is on screen, and is left alone otherwise', async () => {
  const listeners: (() => unknown)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    const press = listener as () => unknown;
    listeners.push(press);
    return { remove: () => listeners.splice(listeners.indexOf(press), 1) };
  });
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  expect(listeners).toHaveLength(0);
  await say({ type: 'interactive' });
  expect(listeners).toHaveLength(1);
  await act(() => {
    expect(listeners[0]?.()).toBe(true);
  });
  expect(await result).toEqual({ ok: false });
  expect(listeners).toHaveLength(0);
});

test.each(['error', 'expired', 'timeout', 'unsupported', 'script'])('a %s from the page fails the check', async (reason) => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await say({ type: 'failed', reason });
  expect(await result).toEqual({ ok: false });
});

test('a page that fails to load fails the check', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await act(() => {
    mockWebView.props?.onError();
  });
  expect(await result).toEqual({ ok: false });
});

test('a page that never answers fails after the wait, but not while the person is looking at the widget', async () => {
  await render(<CaptchaHost />);
  const { result: silent } = await ask();
  await act(() => {
    jest.advanceTimersByTime(CAPTCHA_TIMEOUT_MS - 1);
  });
  expect(screen.getByTestId('captcha-host', { includeHiddenElements: true })).toBeTruthy();
  await act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(await silent).toEqual({ ok: false });

  const { result: shown } = await ask();
  await say({ type: 'interactive' });
  await act(() => {
    jest.advanceTimersByTime(CAPTCHA_TIMEOUT_MS * 3);
  });
  expect(screen.getByTestId('captcha-host')).toBeOnTheScreen();
  await say({ type: 'token', token: 'late' });
  expect(await shown).toEqual({ ok: true, token: 'late' });
});

test('text that is not one of the page\'s messages changes nothing', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await say('not json');
  await say({ type: 'token', token: '' });
  await say({ type: 'navigate', url: 'https://example.com' });
  expect(screen.getByTestId('captcha-host', { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
  await say({ type: 'token', token: 'real' });
  expect(await result).toEqual({ ok: true, token: 'real' });
});

test('a second check while one waits fails at once and leaves the first alone', async () => {
  await render(<CaptchaHost />);
  const { result: first } = await ask();
  expect(await requestCaptcha()).toEqual({ ok: false });
  await say({ type: 'token', token: 'first' });
  expect(await first).toEqual({ ok: true, token: 'first' });
});

test('the host going away fails a check still waiting, so no button spins for ever', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  await screen.unmount();
  expect(await result).toEqual({ ok: false });
  expect(await requestCaptcha()).toEqual({ ok: false });
});

test('the page cannot leave for another site: only itself, blank frames, Cloudflare\'s challenge and its inner frames', async () => {
  await render(<CaptchaHost />);
  const { result: result } = await ask();
  const allow = mockWebView.props?.onShouldStartLoadWithRequest ?? (() => true);
  expect(allow({ url: 'https://aabv21.github.io/nimbo-privacy/', isTopFrame: true })).toBe(true);
  expect(allow({ url: 'https://challenges.cloudflare.com/turnstile/v0/api.js', isTopFrame: true })).toBe(true);
  expect(allow({ url: 'https://example.com/phish', isTopFrame: true })).toBe(false);
  // The flag missing (as on Android) is read as the page itself, never as an inner frame.
  expect(allow({ url: 'https://example.com/phish' })).toBe(false);
  expect(allow({ url: 'https://example.com/inside-cloudflares-frame', isTopFrame: false })).toBe(true);
  await say({ type: 'failed', reason: 'error' });
  await result;
});
