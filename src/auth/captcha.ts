// The bot check before the auth calls Supabase guards with a captcha. No React and no native module here, so the auth
// functions load under plain Node; `CaptchaHost.tsx` is the screen side that asks Cloudflare Turnstile for the token.

/** `token` is undefined when no site key is set: the check is off, as on the local stack. */
export type CaptchaResult = { ok: true; token: string | undefined } | { ok: false };

export type CaptchaSolver = () => Promise<CaptchaResult>;

/**
 * The Turnstile site key, or null while unset. It is public, not a secret. `EXPO_PUBLIC_*` is inlined only as a
 * literal member expression, so it is read here and nowhere else.
 */
export function captchaSiteKey(): string | null {
  const key = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
  return key === undefined || key.trim() === '' ? null : key.trim();
}

let host: CaptchaSolver | null = null;

/** The mounted host registers itself here; returns the way to take it away again. */
export function setCaptchaHost(solver: CaptchaSolver): () => void {
  host = solver;
  return () => {
    if (host === solver) host = null;
  };
}

/**
 * A fresh token for one auth call: a token is spent by the call that carries it. With a site key and nothing mounted to
 * solve it, the answer is a failure, never a call sent without its token.
 */
export async function requestCaptcha(): Promise<CaptchaResult> {
  if (captchaSiteKey() === null) return { ok: true, token: undefined };
  if (host === null) return { ok: false };
  try {
    return await host();
  } catch {
    return { ok: false };
  }
}

/** The option an auth call carries; nothing at all when the check is off, so the request is the one sent before. */
export function captchaOption(token: string | undefined): { captchaToken?: string } {
  return token === undefined ? {} : { captchaToken: token };
}
