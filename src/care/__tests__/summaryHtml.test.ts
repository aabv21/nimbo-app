// The summary as one HTML string for the PDF: the page's own lines, every typed word escaped, nothing that runs or loads.
import { careSummary } from '../index';
import type { SummaryInput } from '../index';
import { summaryHtml } from '../summaryHtml';
import { summaryText } from '../summaryText';
import { translate } from '../../i18n';
import type { Locale, MessageKey, Params } from '../../i18n';
import { careRecord } from '../../test/conditionFixture';

const settings = careRecord.modules.carelog;
const tIn =
  (locale: Locale) =>
  (key: MessageKey, params?: Params): string =>
    translate(locale, key, params);
const t = tIn('en');
const TODAY = '2026-12-10';

const entry = (n: number, name: string, more: Partial<SummaryInput['medications'][number]> = {}): SummaryInput['medications'][number] => ({
  id: `med-${String(n)}`, name, doseText: null, sinceMonth: null, retiredOn: null, ...more,
});
const INPUT: SummaryInput = {
  moments: [
    { localDate: '2026-12-09', dayPart: 'evening', kinds: ['restlessness', 'anger'], before: ['tired'], helped: ['music'], distress: 3 },
    { localDate: '2026-12-08', dayPart: 'night', kinds: ['restlessness'], before: ['nothing_noticed'], helped: ['nothing'], distress: 1 },
  ],
  days: [{ localDate: '2026-12-10', sleep: 'well', ate: 'little', drank: 'almost_nothing', pain: true, fell: true, hitHead: true }],
  medications: [entry(1, 'Losartán', { doseText: '50 mg', sinceMonth: '2024-03' }), entry(2, 'Metformina', { retiredOn: '2026-12-05' })],
  doses: [
    { medicationId: 'med-1', localDate: '2026-12-10', dayPart: 'morning', status: 'given' },
    { medicationId: 'med-1', localDate: '2026-12-09', dayPart: 'morning', status: 'refused' },
    { medicationId: 'med-2', localDate: '2026-12-01', dayPart: 'night', status: 'not_given' },
  ],
};
const page = (input: Partial<SummaryInput> = {}, locale: Locale = 'en'): string =>
  summaryHtml(careSummary({ ...INPUT, ...input }, settings, { today: TODAY, days: 30 }), settings, tIn(locale), locale);
/** What a reader sees: the markup taken out and the entities read back. */
const shown = (html: string): string =>
  html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

test('it holds every line of the page: the title, the period, who wrote it, each count and the day it was made', () => {
  const summary = careSummary(INPUT, settings, { today: TODAY, days: 30 });
  const text = summaryText(summary, settings, t, 'en');
  const seen = shown(summaryHtml(summary, settings, t, 'en'));
  for (const line of [t('care.summary.title'), text.period, text.wrote, text.moments.title, ...text.moments.lines, text.sheet.title, ...text.sheet.lines, text.medications.title, ...text.medications.columns, text.made]) {
    expect(seen).toContain(line);
  }
  expect(text.moments.lines).toHaveLength(5);
  expect(text.sheet.lines).toHaveLength(5);
  // Each entry's row: its words, then its three counts in the columns' order.
  expect(seen).toMatch(/Losartán · 50 mg · since Mar 2024\s+1\s+0\s+1\s/);
  expect(seen).toMatch(/Metformina · retired on Dec 5\s+0\s+1\s+0\s/);
});

test('a part with nothing in the period says so', () => {
  const seen = shown(page({ moments: [], days: [], medications: [], doses: [] }));
  for (const key of ['care.summary.moments.none', 'care.summary.sheet.none', 'care.summary.med.none'] as const) expect(seen).toContain(t(key));
});

test('markup typed into a name or a dose text is text on the page, never an element', () => {
  const html = page({
    medications: [entry(1, '<img src=x onerror=alert(1)>', { doseText: '</div><script>alert(1)</script>' }), entry(2, 'A & "B"', { doseText: "it's <b>bold</b>" })],
  });
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  expect(html).toContain('&lt;/div&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  expect(html).toContain('A &amp; &quot;B&quot;');
  expect(html).toContain('it&#39;s &lt;b&gt;bold&lt;/b&gt;');
  for (const live of ['<img', '<script', '<b>', 'A & "B"']) expect(html).not.toContain(live);
});

test.each(['en', 'es', 'pt'] as const)('%s: nothing in it runs or loads: a fixed set of elements, no attribute but lang, charset, the viewport and a class', (locale) => {
  const html = page({}, locale);
  expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
  expect(html).toContain(`<html lang="${locale}">`);
  for (const banned of ['<script', 'http', 'src=', 'href', 'url(', '@import', 'javascript:', '%', 'style=']) expect({ banned, found: html.includes(banned) }).toEqual({ banned, found: false });
  const elements = new Set([...html.matchAll(/<([a-z0-9]+)[\s>]/g)].map((match) => match[1]));
  expect([...elements].sort()).toEqual(['body', 'div', 'h1', 'h2', 'head', 'html', 'meta', 'p', 'style', 'title']);
  const attributes = new Set([...html.matchAll(/\s([a-z-]+)="/g)].map((match) => match[1]));
  expect([...attributes].sort()).toEqual(['charset', 'class', 'content', 'lang', 'name']);
  expect(shown(html)).toContain(translate(locale, 'care.summary.wrote'));
});

test('a sixty-character name with no space sits in a cell that wraps', () => {
  const long = 'A'.repeat(60);
  const html = page({ medications: [entry(1, long)] });
  expect(html).toContain(`<div class="name">${long}</div>`);
  expect(html).toMatch(/\.name\s*\{[^}]*overflow-wrap:\s*anywhere/);
  // The column of names can shrink below its longest word, so the three counts stay on the page.
  expect(html).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\)/);
});

test('thirteen entries are all there: a long list runs on and nothing is cut', () => {
  const names = Array.from({ length: 13 }, (_, index) => `Medicine ${String(index + 1).padStart(2, '0')}`);
  const html = page({ medications: names.map((name, index) => entry(index, name)) });
  for (const name of names) expect(html).toContain(`<div class="name">${name}</div>`);
  expect(html).not.toMatch(/overflow:\s*hidden|text-overflow|max-height|line-clamp/);
});

test('black on white, with no name of the person and no author', () => {
  const html = page();
  expect(html).toMatch(/color:\s*#000/);
  expect(html).toMatch(/background:\s*#fff/);
  expect(shown(html)).not.toMatch(/My daughter|Mum/);
});

test('a character that turns the reading order around is left out, so a dose cannot print backwards', () => {
  const html = page({ medications: [entry(1, 'Losart\u202Ean', { doseText: '\u2067 50\u200F mg\u2069\u061C' })] });
  expect(html).not.toMatch(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/);
  expect(html).toContain('<div class="name">Losartan ·  50 mg</div>');
});

test('the line under the column headings runs the whole width: only the three counts are narrow', () => {
  const html = page();
  expect(html).toMatch(/\.count\.head\s*\{[^}]*max-width/);
  expect(html).not.toMatch(/\n\.head\s*\{[^}]*max-width/);
});
