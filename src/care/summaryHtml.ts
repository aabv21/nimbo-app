// The care summary as one HTML string, for the PDF: the page's own lines in plain black on white. Every word comes
// through `escape`, and the markup holds no script, no link and nothing to load.
import type { CareLogSettings } from '../condition';
import type { Locale, Translate } from '../i18n';
import type { CareSummary } from './index';
import { summaryText } from './summaryText';

const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
]);

// The marks that turn the reading order around: one in a name would print the dose beside it backwards.
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Text for an element's content: what a contact typed as a medicine's name reaches the person's phone here. */
function escape(text: string): string {
  return text.replace(BIDI_CONTROLS, '').replace(/[&<>"']/g, (character) => ENTITIES.get(character) ?? '');
}

// Sizes in points and no percentage anywhere. The column of names may shrink below its longest word, so a long name
// wraps and the three counts stay on the page; a list too long for one page runs onto the next, and nothing is clipped.
const CSS = `
@page { margin: 36pt; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; font-size: 10.5pt; line-height: 1.3; color: #000; background: #fff; }
h1 { font-size: 16pt; margin: 0 0 2pt; }
h2 { font-size: 11.5pt; margin: 11pt 0 3pt; padding-bottom: 1pt; border-bottom: 1pt solid #000; }
p { margin: 0 0 1pt; overflow-wrap: anywhere; }
.small { font-size: 9pt; }
.made { margin-top: 12pt; }
.meds { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; column-gap: 12pt; }
.meds div { padding: 2pt 0; border-bottom: 0.5pt solid #777; break-inside: avoid; }
.name { overflow-wrap: anywhere; }
.count { text-align: right; }
.head { font-size: 9pt; font-weight: bold; }
.count.head { max-width: 62pt; }
`;

/** A whole document in the language of `t`; `locale` formats its dates and names its language. */
export function summaryHtml(summary: CareSummary, settings: CareLogSettings, t: Translate, locale: Locale): string {
  const text = summaryText(summary, settings, t, locale);
  const title = escape(t('care.summary.title'));
  const line = (words: string): string => `<p>${escape(words)}</p>`;
  const part = (heading: string, lines: readonly string[], none: string | null): string =>
    `<h2>${escape(heading)}</h2>${none === null ? '' : line(none)}${lines.map(line).join('')}`;
  const { medications } = text;
  const table =
    medications.rows.length === 0
      ? ''
      : `<div class="meds"><div class="head"></div>${medications.columns.map((column) => `<div class="count head">${escape(column)}</div>`).join('')}${medications.rows
          .map((row) => `<div class="name">${escape(row.label)}</div>${row.counts.map((count) => `<div class="count">${String(count)}</div>`).join('')}`)
          .join('')}</div>`;

  return [
    '<!DOCTYPE html>',
    `<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${CSS}</style></head><body>`,
    `<h1>${title}</h1>`,
    line(text.period),
    `<p class="small">${escape(text.wrote)}</p>`,
    part(text.moments.title, text.moments.lines, text.moments.none),
    part(text.sheet.title, text.sheet.lines, text.sheet.none),
    part(medications.title, [], medications.none),
    table,
    `<p class="small made">${escape(text.made)}</p>`,
    '</body></html>',
  ].join('');
}
