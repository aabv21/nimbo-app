// Confirming it's the user before a deletion, with the password or an emailed code, on a second client that never
// touches the stored session: docs/app.md#account-deletion-on-the-phone.
import { captchaOption, requestCaptcha } from './captcha';
import type { CaptchaSolver } from './captcha';
import { createVerifyClient } from '../lib/supabase';
import type { Client, Result } from './emailAuth';
import { toAuthErrorKey } from './errors';
import type { AuthErrorKey } from './errors';

/** The fresh token `deleteAccount` sends instead of the stored session's. */
export type VerifiedSession = { access_token: string; user: { id: string } };

export type VerifyResult = { ok: true; session: VerifiedSession } | { ok: false; error: AuthErrorKey };

/** An account with a password and an email can confirm in place; Google and Apple take the sign-out path. */
export function canVerifyInPlace(user: { email?: string | undefined; app_metadata: Record<string, unknown> }): boolean {
  const providers: unknown = user.app_metadata.providers;
  return Array.isArray(providers) && providers.includes('email') && user.email !== undefined && user.email !== '';
}

/** A session for another account (its email moved elsewhere, say) is never used for this one's deletion. */
function verifiedFor(userId: string, session: VerifiedSession | null): VerifyResult {
  if (session === null || session.user.id !== userId) return { ok: false, error: 'auth.error.unknown' };
  return { ok: true, session: { access_token: session.access_token, user: { id: session.user.id } } };
}

export async function verifyPassword(
  userId: string,
  email: string,
  password: string,
  client: Client = createVerifyClient(),
  captcha: CaptchaSolver = requestCaptcha,
): Promise<VerifyResult> {
  try {
    const check = await captcha();
    if (!check.ok) return { ok: false, error: 'auth.error.captcha' };
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
      ...(check.token === undefined ? {} : { options: captchaOption(check.token) }),
    });
    if (error !== null) return { ok: false, error: toAuthErrorKey(error) };
    return verifiedFor(userId, data.session);
  } catch (error) {
    return { ok: false, error: toAuthErrorKey(error) };
  }
}

/** `shouldCreateUser: false`, so an email with no account never becomes one. */
export async function sendVerifyCode(email: string, client: Client = createVerifyClient(), captcha: CaptchaSolver = requestCaptcha): Promise<Result> {
  try {
    const check = await captcha();
    if (!check.ok) return { ok: false, error: 'auth.error.captcha' };
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false, ...captchaOption(check.token) } });
    return error === null ? { ok: true } : { ok: false, error: toAuthErrorKey(error) };
  } catch (error) {
    return { ok: false, error: toAuthErrorKey(error) };
  }
}

export async function verifyCode(userId: string, email: string, code: string, client: Client = createVerifyClient()): Promise<VerifyResult> {
  try {
    const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error !== null) return { ok: false, error: toAuthErrorKey(error) };
    return verifiedFor(userId, data.session);
  } catch (error) {
    return { ok: false, error: toAuthErrorKey(error) };
  }
}
