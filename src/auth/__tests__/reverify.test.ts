import { AuthApiError } from '@supabase/supabase-js';

import { createVerifyClient } from '../../lib/supabase';
import { canVerifyInPlace, sendVerifyCode, verifyCode, verifyPassword } from '../reverify';

jest.mock('../../lib/supabase', () => ({ supabase: {}, createVerifyClient: jest.fn() }));

type AuthAnswer = { data: { session: { access_token: string; user: { id: string } } | null }; error: unknown };

const SESSION = { access_token: 'fresh-token', user: { id: 'user-1' } };

function answer(session: AuthAnswer['data']['session'], error: unknown = null): () => Promise<AuthAnswer> {
  return () => Promise.resolve({ data: { session }, error });
}

/** A fake client with only the `auth` calls re-verification makes. */
function fakeClient(reply: () => Promise<AuthAnswer> = answer(SESSION)) {
  const auth = { signInWithPassword: jest.fn(reply), signInWithOtp: jest.fn(reply), verifyOtp: jest.fn(reply) };
  return { client: { auth } as unknown as NonNullable<Parameters<typeof verifyPassword>[3]>, auth };
}

describe('canVerifyInPlace', () => {
  test.each([
    [['email']],
    [['email', 'google']],
  ])('is true for providers %j with an email', (providers) => {
    expect(canVerifyInPlace({ email: 'a@example.com', app_metadata: { providers } })).toBe(true);
  });

  test.each([
    ['a Google account', { email: 'a@example.com', app_metadata: { providers: ['google'] } }],
    ['missing providers', { email: 'a@example.com', app_metadata: {} }],
    ['providers that are not an array', { email: 'a@example.com', app_metadata: { providers: 'email' } }],
    ['an empty email', { email: '', app_metadata: { providers: ['email'] } }],
    ['no email', { app_metadata: { providers: ['email'] } }],
  ])('is false for %s', (_label, user) => {
    expect(canVerifyInPlace(user)).toBe(false);
  });
});

describe('verifyPassword', () => {
  test("is the fresh session for the same user, signed in on the given client only", async () => {
    const { client, auth } = fakeClient();

    expect(await verifyPassword('user-1', 'a@example.com', 'secret', client)).toEqual({ ok: true, session: SESSION });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret' });
    expect(createVerifyClient).not.toHaveBeenCalled();
  });

  test('a wrong password is invalidCredentials', async () => {
    const { client } = fakeClient(answer(null, new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')));

    expect(await verifyPassword('user-1', 'a@example.com', 'wrong', client)).toEqual({ ok: false, error: 'auth.error.invalidCredentials' });
  });

  test("another user's session, or none, is unknown", async () => {
    const other = fakeClient(answer({ access_token: 'other', user: { id: 'user-2' } }));
    const none = fakeClient(answer(null));

    expect(await verifyPassword('user-1', 'a@example.com', 'secret', other.client)).toEqual({ ok: false, error: 'auth.error.unknown' });
    expect(await verifyPassword('user-1', 'a@example.com', 'secret', none.client)).toEqual({ ok: false, error: 'auth.error.unknown' });
  });

  test('defaults to a fresh second client', async () => {
    const { client, auth } = fakeClient();
    jest.mocked(createVerifyClient).mockReturnValue(client);

    expect(await verifyPassword('user-1', 'a@example.com', 'secret')).toEqual({ ok: true, session: SESSION });
    expect(createVerifyClient).toHaveBeenCalledTimes(1);
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });
});

describe('sendVerifyCode', () => {
  test('asks for a code without ever creating an account', async () => {
    const { client, auth } = fakeClient();

    expect(await sendVerifyCode('a@example.com', client)).toEqual({ ok: true });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'a@example.com', options: { shouldCreateUser: false } });
  });

  test('a 429 is rateLimited', async () => {
    const { client } = fakeClient(answer(null, new AuthApiError('For security purposes…', 429, 'over_email_send_rate_limit')));

    expect(await sendVerifyCode('a@example.com', client)).toEqual({ ok: false, error: 'auth.error.rateLimited' });
  });
});

describe('verifyCode', () => {
  test("is the fresh session for the same user, verified as an email code", async () => {
    const { client, auth } = fakeClient();

    expect(await verifyCode('user-1', 'a@example.com', '123456', client)).toEqual({ ok: true, session: SESSION });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'a@example.com', token: '123456', type: 'email' });
  });

  test('a bad code is invalidCode', async () => {
    const { client } = fakeClient(answer(null, new AuthApiError('Token has expired or is invalid', 403, 'otp_expired')));

    expect(await verifyCode('user-1', 'a@example.com', '000000', client)).toEqual({ ok: false, error: 'auth.error.invalidCode' });
  });

  test("another user's session is unknown", async () => {
    const { client } = fakeClient(answer({ access_token: 'other', user: { id: 'user-2' } }));

    expect(await verifyCode('user-1', 'a@example.com', '123456', client)).toEqual({ ok: false, error: 'auth.error.unknown' });
  });
});

// Deleting an account signs in again or asks for a code: both are calls Supabase guards with a captcha.
describe('the captcha', () => {
  const solved = jest.fn(() => Promise.resolve({ ok: true as const, token: 'tok' }));
  const failed = jest.fn(() => Promise.resolve({ ok: false as const }));

  test('the password check and the code request carry the token', async () => {
    const { client, auth } = fakeClient();
    await verifyPassword('user-1', 'a@example.com', 'secret', client, solved);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret', options: { captchaToken: 'tok' } });
    await sendVerifyCode('a@example.com', client, solved);
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'a@example.com', options: { shouldCreateUser: false, captchaToken: 'tok' } });
  });

  test('a failed check sends nothing', async () => {
    const { client, auth } = fakeClient();
    expect(await verifyPassword('user-1', 'a@example.com', 'secret', client, failed)).toEqual({ ok: false, error: 'auth.error.captcha' });
    expect(await sendVerifyCode('a@example.com', client, failed)).toEqual({ ok: false, error: 'auth.error.captcha' });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});
