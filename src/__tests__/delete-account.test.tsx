// "Delete my account": an explicit acknowledgement before the danger button, and each failure's message.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo, Alert, BackHandler } from 'react-native';

import { runDeletion } from '../account/deletionFlow';
import DeleteAccount from '../app/delete-account';
import { signOutLocally } from '../auth/emailAuth';
import { sendVerifyCode, verifyCode, verifyPassword } from '../auth/reverify';
import { translate } from '../i18n';
import type { MessageKey } from '../i18n';
import { VERIFY_RESEND_COOLDOWN_S } from '../account/useReverify';
import { resetAuth } from '../test/authMock';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('../lib/sync/SyncProvider', () => require('../test/syncMock'));
// The screen's options are recorded, so a test can read whether the back swipe is on.
const mockScreenOptions: { gestureEnabled?: boolean }[] = [];
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: { gestureEnabled?: boolean } }) => {
      mockScreenOptions.push(options);
      return null;
    },
  },
}));
jest.mock('../lib/supabase', () => ({ supabase: {}, readStoredSession: () => null }));
jest.mock('../auth/reverify', () => ({
  canVerifyInPlace: jest.fn(() => true),
  verifyPassword: jest.fn(),
  sendVerifyCode: jest.fn(),
  verifyCode: jest.fn(),
}));
jest.mock('../auth/emailAuth', () => ({
  ...jest.requireActual<typeof import('../auth/emailAuth')>('../auth/emailAuth'),
  signOutLocally: jest.fn(() => Promise.resolve()),
}));
jest.mock('../account/deletionFlow', () => ({
  ...jest.requireActual<typeof import('../account/deletionFlow')>('../account/deletionFlow'),
  runDeletion: jest.fn(),
}));

const t = (key: MessageKey): string => translate('en', key);
const mockedRun = jest.mocked(runDeletion);
const mockedPassword = jest.mocked(verifyPassword);
const mockedSendCode = jest.mocked(sendVerifyCode);
const mockedCode = jest.mocked(verifyCode);
const VERIFIED = { access_token: 'fresh-token', user: { id: 'user-1' } };

function deleteButton(): ReturnType<typeof screen.getByTestId> {
  return screen.getByTestId('delete-run');
}

beforeEach(() => {
  jest.clearAllMocks();
  resetAuth();
  mockedRun.mockResolvedValue('deleted');
  mockedPassword.mockResolvedValue({ ok: true, session: VERIFIED });
  mockedSendCode.mockResolvedValue({ ok: true });
  mockedCode.mockResolvedValue({ ok: true, session: VERIFIED });
});

/** Ticks the box and taps delete once, answered `verify`: the confirm-it's-you form is up. */
async function askedToVerify(): Promise<void> {
  mockedRun.mockResolvedValueOnce('verify');
  await render(<DeleteAccount />);
  await fireEvent.press(screen.getByTestId('delete-confirm'));
  await fireEvent.press(deleteButton());
  await waitFor(() => {
    expect(screen.getByTestId('delete-verify-password')).toBeOnTheScreen();
  });
}

test('says what is deleted, and the danger button is a button with its full label, disabled until the box is ticked', async () => {
  await render(<DeleteAccount />);

  expect(screen.getByRole('header', { name: t('delete.title') })).toBeOnTheScreen();
  expect(screen.getByText(t('delete.body'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('delete.cta') })).toBe(deleteButton());
  expect(deleteButton()).toBeDisabled();
  await fireEvent.press(deleteButton());
  expect(mockedRun).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('checkbox', { name: t('delete.confirm') }));

  expect(deleteButton()).toBeEnabled();
  await fireEvent.press(deleteButton());
  const [userId, outbox] = mockedRun.mock.calls[0] ?? [];
  expect(userId).toBe('user-1');
  expect(typeof outbox?.pause).toBe('function');
});

test('a network failure shows its message and keeps the screen', async () => {
  mockedRun.mockResolvedValue('network');
  await render(<DeleteAccount />);

  await fireEvent.press(screen.getByTestId('delete-confirm'));
  await fireEvent.press(deleteButton());

  await waitFor(() => {
    expect(screen.getByText(t('delete.error.network'))).toBeOnTheScreen();
  });
  expect(deleteButton()).toBeEnabled();
});

test.each([
  ['reauth', 'delete.error.reauth'],
  ['recent_sign_in', 'delete.error.recent_sign_in'],
] as const)('%s is an alert, since the sign-out takes the screen away', async (result, key) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockedRun.mockResolvedValue(result);
  await render(<DeleteAccount />);

  await fireEvent.press(screen.getByTestId('delete-confirm'));
  await fireEvent.press(deleteButton());

  await waitFor(() => {
    expect(alert).toHaveBeenCalledWith(t(key));
  });
  expect(screen.queryByText(t(key))).toBeNull();
  alert.mockRestore();
});

test('the export link opens the export screen first', async () => {
  await render(<DeleteAccount />);

  await fireEvent.press(screen.getByRole('button', { name: t('delete.export_first') }));

  expect(router.push).toHaveBeenCalledWith('/export');
});

test('while the deletion runs the screen cannot be left: back disabled, no swipe, Android back swallowed', async () => {
  let finish: (value: 'network') => void = () => undefined;
  mockedRun.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const addListener = jest.spyOn(BackHandler, 'addEventListener');
  await render(<DeleteAccount />);
  expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(true);

  await fireEvent.press(screen.getByTestId('delete-confirm'));
  await fireEvent.press(deleteButton());

  expect(screen.getByTestId('delete-back')).toBeDisabled();
  expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(false);
  const handler = addListener.mock.calls.find(([event]) => event === 'hardwareBackPress')?.[1];
  expect(handler?.(undefined as never)).toBe(true);
  await fireEvent.press(screen.getByTestId('delete-back'));
  expect(router.back).not.toHaveBeenCalled();

  finish('network');
  await waitFor(() => {
    expect(screen.getByTestId('delete-back')).toBeEnabled();
  });
  expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(true);
  addListener.mockRestore();
});

describe('confirming it is you in place', () => {
  test('a recent-sign-in answer for an email account asks for the password in place, with no alert and no sign-out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await askedToVerify();

    expect(screen.getByText(t('delete.verify.password_body'))).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
    expect(signOutLocally).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('delete.verify.submit') })).toBe(deleteButton());
    // Nothing to confirm with yet.
    expect(deleteButton()).toBeDisabled();
    alert.mockRestore();
  });

  test('the right password retries the deletion with the fresh session', async () => {
    await askedToVerify();

    await fireEvent.changeText(screen.getByTestId('delete-verify-password'), 'Password123!');
    await fireEvent.press(deleteButton());

    await waitFor(() => {
      expect(mockedRun).toHaveBeenCalledTimes(2);
    });
    expect(mockedPassword).toHaveBeenCalledWith('user-1', 'user-1@example.com', 'Password123!');
    expect(mockedRun.mock.calls[1]?.[0]).toBe('user-1');
    expect(mockedRun.mock.calls[1]?.[2]).toEqual(VERIFIED);
  });

  test('a wrong password shows its error in the field, clears it and keeps the screen', async () => {
    mockedPassword.mockResolvedValue({ ok: false, error: 'auth.error.invalidCredentials' });
    await askedToVerify();

    await fireEvent.changeText(screen.getByTestId('delete-verify-password'), 'wrong');
    await fireEvent.press(deleteButton());

    await waitFor(() => {
      expect(screen.getByText(t('auth.signIn.error.invalid'))).toBeOnTheScreen();
    });
    expect(screen.getByTestId('delete-verify-password')).toHaveDisplayValue('');
    expect(mockedRun).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('delete-back')).toBeEnabled();
  });

  test('a sent code is spoken once, as the line that says where it went; the resend countdown is not', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    await askedToVerify();

    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));

    const line = translate('en', 'delete.verify.code_body', { email: 'user-1@example.com' });
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith(line);
    });
    expect(screen.getByText(line)).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(announce.mock.calls.filter(([message]) => message === line)).toHaveLength(1);
    announce.mockRestore();
  });

  test('Email me a code instead sends one code and asks for it', async () => {
    await askedToVerify();

    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));

    await waitFor(() => {
      expect(screen.getByTestId('delete-verify-code')).toBeOnTheScreen();
    });
    expect(mockedSendCode).toHaveBeenCalledTimes(1);
    expect(mockedSendCode).toHaveBeenCalledWith('user-1@example.com');
    expect(screen.getByText(translate('en', 'delete.verify.code_body', { email: 'user-1@example.com' }))).toBeOnTheScreen();
    expect(screen.queryByTestId('delete-verify-password')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('delete-verify-code'), '123456');
    await fireEvent.press(deleteButton());
    await waitFor(() => {
      expect(mockedRun).toHaveBeenCalledTimes(2);
    });
    expect(mockedCode).toHaveBeenCalledWith('user-1', 'user-1@example.com', '123456');
    expect(mockedRun.mock.calls[1]?.[2]).toEqual(VERIFIED);
  });

  test('a Google account still gets the alert and the sign-out path', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockedRun.mockResolvedValue('recent_sign_in');
    await render(<DeleteAccount />);

    await fireEvent.press(screen.getByTestId('delete-confirm'));
    await fireEvent.press(deleteButton());

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith(t('delete.error.recent_sign_in'));
    });
    expect(screen.queryByTestId('delete-verify-password')).toBeNull();
    alert.mockRestore();
  });

  test('while the verified retry runs the screen cannot be left', async () => {
    await askedToVerify();
    let finish: (value: 'network') => void = () => undefined;
    mockedRun.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const addListener = jest.spyOn(BackHandler, 'addEventListener');

    await fireEvent.changeText(screen.getByTestId('delete-verify-password'), 'Password123!');
    await fireEvent.press(deleteButton());
    await waitFor(() => {
      expect(mockedRun).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByTestId('delete-back')).toBeDisabled();
    expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(false);
    const handler = addListener.mock.calls.find(([event]) => event === 'hardwareBackPress')?.[1];
    expect(handler?.(undefined as never)).toBe(true);

    finish('network');
    await waitFor(() => {
      expect(screen.getByText(t('delete.error.network'))).toBeOnTheScreen();
    });
    // The form stays for another try.
    expect(screen.getByTestId('delete-verify-password')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-back')).toBeEnabled();
    addListener.mockRestore();
  });
});

describe('confirming it is you: the review minors', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test('while only the password is checked the button says Checking…, not Deleting…', async () => {
    let answer: (value: { ok: false; error: 'auth.error.invalidCredentials' }) => void = () => undefined;
    mockedPassword.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await askedToVerify();

    await fireEvent.changeText(screen.getByTestId('delete-verify-password'), 'Password123!');
    await fireEvent.press(deleteButton());

    expect(screen.getByRole('button', { name: t('delete.verify.checking') })).toBe(deleteButton());
    expect(screen.queryByRole('button', { name: t('delete.busy') })).toBeNull();
    answer({ ok: false, error: 'auth.error.invalidCredentials' });
    await waitFor(() => {
      expect(screen.getByText(t('auth.signIn.error.invalid'))).toBeOnTheScreen();
    });
  });

  test('the deletion after a verified password still says Deleting…', async () => {
    let finish: (value: 'network') => void = () => undefined;
    await askedToVerify();
    mockedRun.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    await fireEvent.changeText(screen.getByTestId('delete-verify-password'), 'Password123!');
    await fireEvent.press(deleteButton());
    await waitFor(() => {
      expect(mockedRun).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByRole('button', { name: t('delete.busy') })).toBe(deleteButton());
    finish('network');
    await waitFor(() => {
      expect(screen.getByText(t('delete.error.network'))).toBeOnTheScreen();
    });
  });

  test('"We sent a code" shows only after the send succeeded; a failed send offers one and shows its error', async () => {
    mockedSendCode.mockResolvedValueOnce({ ok: false, error: 'auth.error.network' });
    await askedToVerify();

    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));

    await waitFor(() => {
      expect(screen.getByText(t('error.network'))).toBeOnTheScreen();
    });
    expect(screen.getByText(translate('en', 'delete.verify.code_unsent', { email: 'user-1@example.com' }))).toBeOnTheScreen();
    expect(screen.queryByText(translate('en', 'delete.verify.code_body', { email: 'user-1@example.com' }))).toBeNull();

    // No cooldown after a failure that was not Auth's limit: the resend is offered at once and sends.
    await fireEvent.press(screen.getByTestId('delete-verify-resend'));
    await waitFor(() => {
      expect(screen.getByText(translate('en', 'delete.verify.code_body', { email: 'user-1@example.com' }))).toBeOnTheScreen();
    });
    expect(mockedSendCode).toHaveBeenCalledTimes(2);
  });

  test('Use my password instead goes back to the password, and switching again within the minute sends no other code', async () => {
    await askedToVerify();
    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));
    await waitFor(() => {
      expect(screen.getByTestId('delete-verify-code')).toBeOnTheScreen();
    });

    await fireEvent.press(screen.getByRole('button', { name: t('delete.verify.use_password') }));

    expect(screen.getByTestId('delete-verify-password')).toBeOnTheScreen();
    expect(screen.queryByTestId('delete-verify-code')).toBeNull();
    expect(screen.getByText(t('delete.verify.password_body'))).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));
    expect(screen.getByText(translate('en', 'delete.verify.code_body', { email: 'user-1@example.com' }))).toBeOnTheScreen();
    expect(mockedSendCode).toHaveBeenCalledTimes(1);
  });

  test('resend waits out the cooldown, showing the time left, then sends one more code', async () => {
    jest.useFakeTimers();
    await askedToVerify();
    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));
    await waitFor(() => {
      expect(screen.getByTestId('delete-verify-code')).toBeOnTheScreen();
    });

    const resend = screen.getByTestId('delete-verify-resend');
    expect(resend).toBeDisabled();
    expect(screen.getByRole('button', { name: translate('en', 'auth.confirm.resendIn', { time: '1:00' }) })).toBe(resend);
    await fireEvent.press(resend);
    expect(mockedSendCode).toHaveBeenCalledTimes(1);

    for (let second = 0; second < VERIFY_RESEND_COOLDOWN_S; second += 1) {
      await act(() => {
        jest.advanceTimersByTime(1000);
      });
    }

    expect(screen.getByRole('button', { name: t('auth.confirm.resend') })).toBeEnabled();
    await fireEvent.press(screen.getByTestId('delete-verify-resend'));
    await waitFor(() => {
      expect(mockedSendCode).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByTestId('delete-verify-resend')).toBeDisabled();
  });

  test('Auth refusing the send for its rate limit starts the same cooldown', async () => {
    mockedSendCode.mockResolvedValueOnce({ ok: false, error: 'auth.error.rateLimited' });
    await askedToVerify();

    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));

    await waitFor(() => {
      expect(screen.getByText(t('auth.error.rateLimited'))).toBeOnTheScreen();
    });
    expect(screen.getByTestId('delete-verify-resend')).toBeDisabled();
  });

  test('in code mode the button needs all six digits', async () => {
    await askedToVerify();
    await fireEvent.press(screen.getByTestId('delete-verify-use-code'));
    await waitFor(() => {
      expect(screen.getByTestId('delete-verify-code')).toBeOnTheScreen();
    });

    await fireEvent.changeText(screen.getByTestId('delete-verify-code'), '12345');
    expect(deleteButton()).toBeDisabled();
    await fireEvent.press(deleteButton());
    expect(mockedCode).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('delete-verify-code'), '123456');
    expect(deleteButton()).toBeEnabled();
  });

  test('a verify answer for an account with no email takes the reauth path: its alert and a sign-out, no form', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    resetAuth({ email: null });
    mockedRun.mockResolvedValueOnce('verify');
    await render(<DeleteAccount />);

    await fireEvent.press(screen.getByTestId('delete-confirm'));
    await fireEvent.press(deleteButton());

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith(t('delete.error.reauth'));
    });
    expect(signOutLocally).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('delete-verify-password')).toBeNull();
    alert.mockRestore();
  });
});
