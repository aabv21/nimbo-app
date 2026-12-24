// The evidence page, and the words the app may use about brain health.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react-native';

import Evidence from '../app/evidence';
import { CONDITION_IDS } from '../condition';
import { ConditionProvider } from '../condition/ConditionProvider';
import { EVIDENCE_FAMILY, EVIDENCE_GROUPS, EVIDENCE_INTRO } from '../habits/evidence';
import { catalogs, isMessageKey, translate } from '../i18n';
import type { MessageKey } from '../i18n';
import { READY_PROFILE, resetAuth } from '../test/authMock';
import { brainHealth, migraine } from '../test/conditionFixture';

jest.mock('../auth/AuthProvider', () => require('../test/authMock'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const t = (key: MessageKey): string => translate('en', key);
const LINES = [...EVIDENCE_INTRO, ...EVIDENCE_GROUPS.flatMap((group) => group.lines), ...EVIDENCE_FAMILY];
const entries = (catalog: Readonly<Record<string, string>>, pattern: RegExp): [string, string][] => Object.entries(catalog).filter(([key]) => pattern.test(key));

async function open(): Promise<string> {
  await render(
    <ConditionProvider pack={brainHealth}>
      <Evidence />
    </ConditionProvider>,
  );
  return JSON.stringify(screen.toJSON());
}

test('every line carries at least one source, and every source and line is in the three catalogs', () => {
  expect(LINES.length).toBeGreaterThanOrEqual(14);
  for (const line of LINES) {
    expect({ line: line.textKey, sources: line.sources.length > 0 }).toEqual({ line: line.textKey, sources: true });
    for (const source of line.sources) expect(isMessageKey(`evidence.source.${source}`)).toBe(true);
  }
  // No evidence string sits in the catalog without being a line with a source.
  const used = new Set<string>(LINES.map((line) => line.textKey));
  for (const key of Object.keys(catalogs.en).filter((name) => /^evidence\.(intro|item|family)\.(?!title)/.test(name))) expect(used.has(key)).toBe(true);
});

test('the page shows each line with its source, the strengths in order, and ends with what Nimbo is not', async () => {
  resetAuth();
  const tree = await open();
  for (const line of LINES) expect(screen.getByText(t(line.textKey))).toBeOnTheScreen();
  expect(screen.getAllByText(/^Source: /).length).toBe(LINES.length);
  const order = ['evidence.intro.share', 'evidence.strength.strong', 'evidence.strength.conditional', 'evidence.strength.against', 'evidence.family.title', 'evidence.close'] as const;
  const at = order.map((key) => tree.indexOf(t(key).split('’')[0] ?? ''));
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(at.every((index) => index >= 0)).toBe(true);
});

test('someone who answered yes to the family question reads that part first; any other answer leaves the page as it is', async () => {
  resetAuth({ profile: { ...READY_PROFILE, familyHistory: { dementia: 'yes' } } });
  const first = await open();
  expect(first.indexOf(t('evidence.family.title'))).toBeLessThan(first.indexOf(t('evidence.strength.strong')));
  await screen.unmount();

  const plain: string[] = [];
  for (const familyHistory of [{}, { dementia: 'no' }, { dementia: 'unsure' }, { migraine: 'yes' }] as const) {
    resetAuth({ profile: { ...READY_PROFILE, familyHistory } });
    plain.push(await open());
    await screen.unmount();
  }
  expect(new Set(plain).size).toBe(1);
  expect(plain[0]?.indexOf(t('evidence.strength.strong'))).toBeLessThan(plain[0]?.indexOf(t('evidence.family.title')) ?? -1);
});

test('a condition without the habits has no family part to move', async () => {
  resetAuth({ profile: { ...READY_PROFILE, familyHistory: { migraine: 'yes', dementia: 'yes' } } });
  await render(
    <ConditionProvider pack={migraine}>
      <Evidence />
    </ConditionProvider>,
  );
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf(t('evidence.strength.strong'))).toBeLessThan(tree.indexOf(t('evidence.family.title')));
});

describe('the words', () => {
  // Every string a person reads about brain health, the choice and the family question, not only the evidence page.
  const ABOUT_BRAIN_HEALTH = /^(evidence\.(?!source\.)|habits\.|follow\.|condition\.(name|about)\.|profile\.(follow|about)\.|family\.|today\.(view|update)|redflag\.(info|why\.(stroke|sudden_confusion)))/;

  test.each(Object.entries(catalogs))('%s: nothing promises to prevent or protect, or speaks of "your risk"', (_locale, catalog) => {
    const banned = /prevent|protect|your risk|previene|prevenir|proteg|tu riesgo|previne|seu risco/i;
    const lines = entries(catalog, ABOUT_BRAIN_HEALTH);
    expect(lines.length).toBeGreaterThanOrEqual(90);
    for (const [key, text] of lines) expect({ key, banned: banned.test(text) }).toEqual({ key, banned: false });
  });

  test.each(Object.entries(catalogs))('%s: no evidence line says a habit lowers anything: the one claim is "may help reduce the risk"', (_locale, catalog) => {
    const stronger = /\b(reduces?|lowers?|cuts?|stops?|avoids?|baja|evita|reduz|diminui)\b/i;
    for (const [key, text] of entries(catalog, /^evidence\.(intro|item|family)\./)) expect({ key, stronger: stronger.test(text) }).toEqual({ key, stronger: false });
  });

  test.each(Object.entries(catalogs))('%s: the habits and their week never speak of risk, causes or prediction, and show no percentage', (_locale, catalog) => {
    const banned = /\b(risk|causes?|likely|predict\w*|riesgo|causa|probable|predice|predecir|risco|provável|prevê|prever|streak|racha|sequência)\b/i;
    const lines = entries(catalog, /^habits\./);
    expect(lines.length).toBeGreaterThanOrEqual(30);
    for (const [key, text] of lines) {
      expect({ key, banned: banned.test(text) }).toEqual({ key, banned: false });
      expect({ key, percent: text.includes('%') }).toEqual({ key, percent: false });
    }
  });

  test.each(Object.entries(catalogs))('%s: the disease is named nowhere but in a source\'s own title, and dementia only where the evidence or the family question needs it', (_locale, catalog) => {
    for (const [key, text] of Object.entries(catalog)) {
      // A source's own title, and the directory's own name on the support page.
      if (!key.startsWith('evidence.source.') && key !== 'support.source.directory') expect({ key, named: /alzheimer/i.test(text) }).toEqual({ key, named: false });
      if (!/^(evidence\.|family\.q\.dementia$)/.test(key)) expect({ key, dementia: /dementia|demencia|demência/i.test(text) }).toEqual({ key, dementia: false });
    }
  });

  test('the one claim about brain health is that the habits may help reduce the risk', () => {
    expect(catalogs.en['condition.about.brain_health']).toBe('Habits that may help reduce the risk of cognitive decline.');
    expect(catalogs.es['condition.about.brain_health']).toContain('pueden ayudar a reducir el riesgo');
    expect(catalogs.pt['condition.about.brain_health']).toContain('podem ajudar a reduzir o risco');
  });

  test('every condition a person can choose has a name and a line about it', () => {
    for (const id of CONDITION_IDS) {
      expect(isMessageKey(`condition.name.${id}`)).toBe(true);
      expect(isMessageKey(`condition.about.${id}`)).toBe(true);
    }
  });
});

// The family answer is shown back, ordered into the evidence page and exported. Nothing else may read it: not a card, not
// a count, not a warning, and no request to the companion.
test('the family history is read only by its question, the evidence page and the profile itself', () => {
  const root = join(__dirname, '..', '..');
  const files = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return entry.name === '__tests__' || path === 'src/test' ? [] : files(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    });
  const sources = [...files('src'), ...files('supabase/functions')].map((path) => [path, readFileSync(join(root, path), 'utf8')] as const);
  // The disease is named in no source file either: a literal in a component would pass the catalog scan.
  expect(sources.filter(([path, text]) => !/^src\/i18n\/(en|es|pt)\.ts$/.test(path) && /alzheimer/i.test(text)).map(([path]) => path)).toEqual([]);
  // The habit days stay out of everything the companion reads or sends.
  expect(sources.filter(([path, text]) => /supabase\/functions\/(_shared\/companion|companion)\//.test(path) && /habit/i.test(text)).map(([path]) => path)).toEqual([]);
  const readers = sources.filter(([, text]) => /familyHistory|family_history/.test(text)).map(([path]) => path);
  expect(readers.sort()).toEqual([
    'src/app/evidence.tsx',
    'src/lib/database.types.ts',
    'src/profile/FamilyHistory.tsx',
    'src/profile/profileRepository.ts',
  ]);
});
