// How the contacts screens write a code and a date.
import type { Locale } from '../i18n';

/** `K7QM2XRD` as `K7QM-2XRD`: two groups are easier to read aloud. */
export function formatCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/**
 * A calendar day, such as "12 Dec", with its year when `year` asks; `value` is a `YYYY-MM-DD` date, read at noon so no
 * zone moves it, or an instant of the user's own.
 */
export function formatDay(value: string, locale: Locale, year = false): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).format(date);
}

/** A month, such as "Mar 2024"; `value` is `YYYY-MM`, read mid-month at noon so no zone moves it. */
export function formatMonth(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(new Date(`${value}-15T12:00:00`));
}
