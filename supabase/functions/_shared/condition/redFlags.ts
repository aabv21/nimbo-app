// On-phone red-flag matching, shared with the Edge Functions: plain string work, no runtime imports.
import type { ConditionPack, Locale, RecordSign, RecordSignKey, RedFlag, RedFlagKey } from './types.ts';

/** Lower case, accents folded (NFD, then U+0300–U+036F dropped), anything but letters and digits as one space. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Zero-width and other format characters (soft hyphen, joiners, bidi marks) and variation selectors.
const INVISIBLE = /[\p{Cf}\uFE00-\uFE0F]/gu;

/**
 * Runs of three or more one-character words joined into one: "w o r s t" (or "w-o-r-s-t") reads "worst". With
 * `keepFirst`, a run of four or more keeps its first letter apart, as the connector it may be: "y n u c a" reads "y nuca".
 */
function joinSpelled(normalized: string, keepFirst = false): string {
  const out: string[] = [];
  let run: string[] = [];
  const flush = (): void => {
    if (keepFirst && run.length >= 4) out.push(run[0] ?? '', run.slice(1).join(''));
    else if (run.length >= 3) out.push(run.join(''));
    else out.push(...run);
    run = [];
  };
  for (const word of normalized.split(' ')) {
    if (Array.from(word).length === 1) run.push(word);
    else {
      flush();
      out.push(word);
    }
  }
  flush();
  return out.join(' ');
}

// Capitals whose lower case reads as another letter (a Greek capital eta is "h", its lower case an "n"), taken
// before lower-casing.
const CAPITAL_LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['\u0391', 'a'], // Greek Α (Alpha)
  ['\u0392', 'b'], // Greek Β (Beta)
  ['\u0395', 'e'], // Greek Ε (Epsilon)
  ['\u0396', 'z'], // Greek Ζ (Zeta)
  ['\u0397', 'h'], // Greek Η (Eta)
  ['\u0399', 'i'], // Greek Ι (Iota)
  ['\u039a', 'k'], // Greek Κ (Kappa)
  ['\u039c', 'm'], // Greek Μ (Mu)
  ['\u039d', 'n'], // Greek Ν (Nu)
  ['\u039f', 'o'], // Greek Ο (Omicron)
  ['\u03a1', 'p'], // Greek Ρ (Rho)
  ['\u03a4', 't'], // Greek Τ (Tau)
  ['\u03a5', 'y'], // Greek Υ (Upsilon)
  ['\u03a7', 'x'], // Greek Χ (Chi)
  ['\u04c0', 'i'], // Cyrillic Ӏ (Palochka)
]);

// Lower-case Cyrillic, Greek and dotless-i letters that look like a Latin one, as that letter (docs/red-team.md). Other
// capitals fold through their lower case; Cyrillic yo and yi need no entry, since NFKD splits them into ie and i plus a mark.
const LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['\u0430', 'a'], // Cyrillic а (a)
  ['\u0432', 'b'], // Cyrillic в (ve)
  ['\u0435', 'e'], // Cyrillic е (ie)
  ['\u04bb', 'h'], // Cyrillic һ (shha)
  ['\u0456', 'i'], // Cyrillic і (byelorussian-ukrainian i)
  ['\u0458', 'j'], // Cyrillic ј (je)
  ['\u043a', 'k'], // Cyrillic к (ka)
  ['\u04cf', 'l'], // Cyrillic ӏ (palochka)
  ['\u043c', 'm'], // Cyrillic м (em)
  ['\u043d', 'h'], // Cyrillic н (en)
  ['\u043e', 'o'], // Cyrillic о (o)
  ['\u0440', 'p'], // Cyrillic р (er)
  ['\u051b', 'q'], // Cyrillic ԛ (qa)
  ['\u0441', 'c'], // Cyrillic с (es)
  ['\u0455', 's'], // Cyrillic ѕ (dze)
  ['\u0442', 't'], // Cyrillic т (te)
  ['\u0443', 'y'], // Cyrillic у (u)
  ['\u051d', 'w'], // Cyrillic ԝ (we)
  ['\u0445', 'x'], // Cyrillic х (ha)
  ['\u0501', 'd'], // Cyrillic ԁ (komi de)
  ['\u03b1', 'a'], // Greek α (alpha)
  ['\u03b2', 'b'], // Greek β (beta)
  ['\u03b5', 'e'], // Greek ε (epsilon)
  ['\u03b7', 'n'], // Greek η (eta)
  ['\u03b9', 'i'], // Greek ι (iota)
  ['\u03ba', 'k'], // Greek κ (kappa)
  ['\u03bc', 'u'], // Greek μ (mu)
  ['\u03bd', 'v'], // Greek ν (nu)
  ['\u03bf', 'o'], // Greek ο (omicron)
  ['\u03c1', 'p'], // Greek ρ (rho)
  ['\u03c4', 't'], // Greek τ (tau)
  ['\u03c5', 'u'], // Greek υ (upsilon)
  ['\u03c7', 'x'], // Greek χ (chi)
  ['\u03b3', 'y'], // Greek γ (gamma)
  ['\u03c9', 'w'], // Greek ω (omega)
  ['\u0131', 'i'], // Latin ı (dotless i)
]);

/**
 * `text` with look-alike letters read as Latin: NFKD (fullwidth, ligatures and mathematical letters), then each code
 * point through `CAPITAL_LOOKALIKES`, or lower-cased and through `LOOKALIKES`. One pass, so linear in the text.
 */
export function foldLookalikes(text: string): string {
  return Array.from(text.normalize('NFKD'), (char) => {
    const capital = CAPITAL_LOOKALIKES.get(char);
    if (capital !== undefined) return capital;
    const lower = char.toLowerCase();
    return LOOKALIKES.get(lower) ?? lower;
  }).join('');
}

// The readings of one text: as written, invisible characters dropped, and spelled-out letters joined.
function readingsOf(text: string): string[] {
  const written = normalizeText(text);
  const joined = normalizeText(text.replace(INVISIBLE, ''));
  return [written, joined, joinSpelled(written), joinSpelled(joined), joinSpelled(written, true), joinSpelled(joined, true)];
}

/**
 * Every way `text` is read, padded: as written, with invisible characters dropped instead of splitting a word, with
 * spelled-out letters joined (with and without a one-letter connector before them), and each of those again with
 * look-alike letters folded. A flag raised by any reading counts, so a reading can only add hits.
 */
function readings(text: string): string[] {
  return [...new Set([...readingsOf(text), ...readingsOf(foldLookalikes(text))])].map((reading) => ` ${reading} `);
}

// `padded` is normalized text with a space on each side, so a keyword only hits as whole words.
function hits(padded: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => padded.includes(` ${normalizeText(keyword)} `));
}

function phrasesIn(phrases: Readonly<Record<Locale, readonly string[]>>, locale: Locale | null): readonly string[] {
  return locale === null ? Object.values(phrases).flat() : (new Map(Object.entries(phrases)).get(locale) ?? []);
}

// `locale` null is the union of the three languages: a fever term in one and a neck term in another still count.
function raised(flag: Pick<RedFlag, 'keywords' | 'allOf'>, padded: string, locale: Locale | null): boolean {
  if (hits(padded, phrasesIn(flag.keywords, locale))) return true;
  return flag.allOf.length > 0 && flag.allOf.every((group) => hits(padded, phrasesIn(group, locale)));
}

/**
 * The flags whose keywords, or one phrase of every `allOf` group, appear in one reading of `text` as whole
 * phrases, in pack order and each once.
 * Negation is not parsed on purpose: "no fever" still hits, because a miss costs more than a false hit.
 */
export function matchRedFlags(text: string, locale: Locale, pack: ConditionPack): RedFlagKey[] {
  const padded = readings(text);
  return pack.redFlags.filter((flag) => padded.some((reading) => raised(flag, reading, locale))).map((flag) => flag.key);
}

/** `matchRedFlags` over every locale's keywords at once, for text whose language is not known. */
export function matchRedFlagsAnyLocale(text: string, pack: ConditionPack): RedFlagKey[] {
  const padded = readings(text);
  return pack.redFlags.filter((flag) => padded.some((reading) => raised(flag, reading, null))).map((flag) => flag.key);
}

/** The record signs a contact's note raises, in any of the three languages, in the settings' order and each once. */
export function matchRecordSigns(text: string, signs: readonly RecordSign[]): RecordSignKey[] {
  const padded = readings(text);
  return signs.filter((sign) => padded.some((reading) => raised(sign, reading, null))).map((sign) => sign.key);
}

type Phrases = Readonly<Record<Locale, readonly string[]>>;

function frozen(phrases: Phrases): Phrases {
  return Object.freeze({
    en: Object.freeze([...phrases.en]),
    es: Object.freeze([...phrases.es]),
    pt: Object.freeze([...phrases.pt]),
  });
}

/** A frozen red flag for a pack; `allOf` groups raise it only together. */
export function flag(key: RedFlagKey, whyKey: string, question: string, keywords: Phrases, allOf: readonly Phrases[] = []): RedFlag {
  return Object.freeze({ key, whyKey, question, keywords: frozen(keywords), allOf: Object.freeze(allOf.map(frozen)) });
}

/** A frozen sign for a care log's settings, as `flag` is for a pack's core. */
export function sign(key: RecordSignKey, whyKey: string, keywords: Phrases, allOf: readonly Phrases[] = []): RecordSign {
  return Object.freeze({ key, whyKey, keywords: frozen(keywords), allOf: Object.freeze(allOf.map(frozen)) });
}
