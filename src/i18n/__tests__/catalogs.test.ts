import { emergencyRegions } from '../../condition';
import { caregiving, careRecord, migraine as pack } from '../../test/conditionFixture';
import { catalogs, isMessageKey, resolveLocale, translate } from '../index';

test.each(['es', 'pt'] as const)('%s has exactly the keys of en', (locale) => {
  expect(Object.keys(catalogs[locale]).sort()).toEqual(Object.keys(catalogs.en).sort());
});

test.each(['en', 'es', 'pt'] as const)('%s has no empty message', (locale) => {
  for (const text of Object.values(catalogs[locale])) expect(text.trim()).not.toBe('');
});

test.each(['es', 'pt'] as const)('%s keeps the placeholders of en', (locale) => {
  const names = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, text] of Object.entries(catalogs.en)) {
    expect(names(catalogs[locale][key as keyof typeof catalogs.en])).toEqual(names(text));
  }
});

test('resolveLocale picks the first supported language and falls back to en', () => {
  expect(resolveLocale(['pt-BR'])).toBe('pt');
  expect(resolveLocale(['pt-PT'])).toBe('pt');
  expect(resolveLocale(['fr-FR', 'es-AR'])).toBe('es');
  expect(resolveLocale(['fr-FR'])).toBe('en');
  expect(resolveLocale([])).toBe('en');
});

test('every condition catalog item has a label in the catalog', () => {
  for (const catalog of ['painAreas', 'symptoms', 'triggers', 'reliefs'] as const) {
    for (const item of pack.modules.episodes[catalog]) expect(isMessageKey(item.labelKey)).toBe(true);
  }
});

test('params are interpolated', () => {
  expect(translate('en', 'profile.signedInAs', { email: 'a@b.co' })).toContain('a@b.co');
});

test('every red flag why line and every emergency region name is in the catalog', () => {
  for (const flag of pack.redFlags) expect(isMessageKey(flag.whyKey)).toBe(true);
  for (const region of emergencyRegions) expect(isMessageKey(`region.${region.toLowerCase()}`)).toBe(true);
});

test("every care-log catalog item, every sign for someone who accompanies and the care record's own red flag has its words", () => {
  const { carelog } = careRecord.modules;
  for (const catalog of [carelog.kinds, carelog.before, carelog.helped, carelog.dayParts, carelog.lengths, carelog.sheet.sleep, carelog.sheet.intake, carelog.medications.doseStatus]) {
    for (const item of catalog) expect({ key: item.labelKey, known: isMessageKey(item.labelKey) }).toEqual({ key: item.labelKey, known: true });
  }
  for (const sign of carelog.recordSigns) expect({ key: sign.whyKey, known: isMessageKey(sign.whyKey) }).toEqual({ key: sign.whyKey, known: true });
  for (const flag of [...careRecord.redFlags, ...caregiving.redFlags]) expect({ key: flag.whyKey, known: isMessageKey(flag.whyKey) }).toEqual({ key: flag.whyKey, known: true });
});
