// The delete screen's confirm-it's-you form: the password, or a code emailed on request. Nothing here touches the
// stored session; the fresh one goes to `onVerified` (docs/app.md#account-deletion-on-the-phone).
import { useCallback, useEffect, useRef, useState } from 'react';

import { authErrorMessage } from '../auth/errors';
import type { AuthErrorKey } from '../auth/errors';
import { sendVerifyCode, verifyCode, verifyPassword } from '../auth/reverify';
import type { VerifiedSession } from '../auth/reverify';
import type { MessageKey } from '../i18n';

export const VERIFY_CODE_LENGTH = 6;
/** One code a minute at most, so repeated taps never reach `signInWithOtp` or Auth's email limit. */
export const VERIFY_RESEND_COOLDOWN_S = 60;

export function useReverify(
  userId: string,
  email: string,
  onVerified: (session: VerifiedSession) => void,
): {
  mode: 'password' | 'code';
  password: string;
  setPassword: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  error: MessageKey | undefined;
  busy: boolean;
  /** The active field holds something to check: a password, or all six digits. */
  ready: boolean;
  /** A code went out to the email. */
  sent: boolean;
  /** Seconds until another code can be sent. */
  cooldown: number;
  submit: () => void;
  useCode: () => void;
  usePassword: () => void;
  resend: () => void;
} {
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<MessageKey | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const active = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => {
      setCooldown((seconds) => seconds - 1);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [cooldown]);

  const fail = useCallback((key: AuthErrorKey) => {
    setError(authErrorMessage(key));
  }, []);

  const send = useCallback(() => {
    if (active.current || cooldown > 0) return;
    active.current = true;
    setError(undefined);
    setBusy(true);
    void (async () => {
      const result = await sendVerifyCode(email);
      active.current = false;
      if (!mounted.current) return;
      setBusy(false);
      if (result.ok) setSent(true);
      else fail(result.error);
      // Auth's own refusal waits out the same minute.
      if (result.ok || result.error === 'auth.error.rateLimited') setCooldown(VERIFY_RESEND_COOLDOWN_S);
    })();
  }, [email, cooldown, fail]);

  const useCode = useCallback(() => {
    setMode('code');
    setPassword('');
    setError(undefined);
    // A code sent within the minute is still on its way: switching back and forth sends no other.
    send();
  }, [send]);

  const usePassword = useCallback(() => {
    setMode('password');
    setCode('');
    setError(undefined);
  }, []);

  const ready = mode === 'password' ? password.trim() !== '' : code.length === VERIFY_CODE_LENGTH;

  const submit = useCallback(() => {
    if (active.current || !ready) return;
    active.current = true;
    setError(undefined);
    setBusy(true);
    void (async () => {
      const result = mode === 'password' ? await verifyPassword(userId, email, password) : await verifyCode(userId, email, code);
      active.current = false;
      if (!mounted.current) return;
      setBusy(false);
      // Neither secret outlives its try: a wrong one is typed again, a right one is spent.
      if (mode === 'password') setPassword('');
      else setCode('');
      if (result.ok) onVerified(result.session);
      else fail(result.error);
    })();
  }, [ready, mode, userId, email, password, code, onVerified, fail]);

  return { mode, password, setPassword, code, setCode, error, busy, ready, sent, cooldown, submit, useCode, usePassword, resend: send };
}
