// What repeats in a care log: counts only, over the moments already on screen. No percentage, no cause, no trend.
import type { CareLogSettings, CatalogItem } from './condition/types.ts';

export type PatternGroup = 'dayPart' | 'kind' | 'before' | 'helped';

export interface PatternLine {
  readonly group: PatternGroup;
  readonly key: string;
  readonly count: number;
  /** The moments in the window: every line reads "count of of". */
  readonly of: number;
}

export interface PatternInput {
  readonly dayPart: string;
  readonly kinds: readonly string[];
  readonly before: readonly string[];
  readonly helped: readonly string[];
}

/**
 * Null under the settings' `minMoments`; otherwise the lines in group order. Within a group a key needs `minCount`, at
 * most `maxPerGroup` keys get a line, the highest counts first, and the catalog's order decides a tie.
 */
export function momentPatterns(moments: readonly PatternInput[], settings: CareLogSettings): readonly PatternLine[] | null {
  const { minMoments, minCount, maxPerGroup } = settings.patterns;
  if (moments.length < minMoments) return null;
  const group = (name: PatternGroup, catalog: readonly CatalogItem[], keysOf: (moment: PatternInput) => readonly string[]): PatternLine[] =>
    catalog
      .filter((item) => !settings.quietKeys.includes(item.key))
      .map((item) => ({ group: name, key: item.key, count: moments.filter((moment) => keysOf(moment).includes(item.key)).length, of: moments.length }))
      .filter((line) => line.count >= minCount)
      // A stable sort keeps the catalog's order between equal counts.
      .sort((a, b) => b.count - a.count)
      .slice(0, maxPerGroup);
  return [
    ...group('dayPart', settings.dayParts, (moment) => [moment.dayPart]),
    ...group('kind', settings.kinds, (moment) => moment.kinds),
    ...group('before', settings.before, (moment) => moment.before),
    ...group('helped', settings.helped, (moment) => moment.helped),
  ];
}
