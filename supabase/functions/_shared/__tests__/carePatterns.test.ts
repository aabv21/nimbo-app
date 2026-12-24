// What repeats in the care log: counts only, with the pack's minimums, at most two lines a group.
import { momentPatterns } from '../carePatterns.ts';
import type { PatternInput } from '../carePatterns.ts';
import { requireModules, packFor } from '../condition/index.ts';

const settings = requireModules(packFor('care_record'), 'carelog').modules.carelog;

function moment(part: string, kinds: string[] = ['other'], before: string[] = [], helped: string[] = []): PatternInput {
  return { dayPart: part, kinds, before, helped };
}
const many = (count: number, make: () => PatternInput): PatternInput[] => Array.from({ length: count }, make);

test('under five moments there is no block', () => {
  expect(momentPatterns(many(4, () => moment('evening', ['restlessness'])), settings)).toBeNull();
  expect(momentPatterns([], settings)).toBeNull();
});

test('a key at the minimum count gets a line that reads N of M', () => {
  const lines = momentPatterns([...many(3, () => moment('evening')), ...many(2, () => moment('morning'))], settings);
  expect(lines).toContainEqual({ group: 'dayPart', key: 'evening', count: 3, of: 5 });
  expect(lines?.filter((line) => line.group === 'dayPart')).toHaveLength(1);
});

test('a count of two gets no line', () => {
  const lines = momentPatterns([...many(2, () => moment('evening', ['restlessness'])), ...many(3, () => moment('night', ['other']))], settings);
  expect(lines?.some((line) => line.key === 'evening' || line.key === 'restlessness')).toBe(false);
});

test('at most two lines a group, the highest counts first', () => {
  const moments = [...many(5, () => moment('evening')), ...many(4, () => moment('afternoon')), ...many(3, () => moment('night'))];
  expect(momentPatterns(moments, settings)?.filter((line) => line.group === 'dayPart')).toEqual([
    { group: 'dayPart', key: 'evening', count: 5, of: 12 },
    { group: 'dayPart', key: 'afternoon', count: 4, of: 12 },
  ]);
});

test("a tie is decided by the catalog's order", () => {
  const keys = settings.dayParts.map((item) => item.key);
  const moments = keys.flatMap((key) => many(3, () => moment(key)));
  expect(momentPatterns(moments, settings)?.filter((line) => line.group === 'dayPart').map((line) => line.key)).toEqual(keys.slice(0, 2));
});

test('"nothing I noticed" and "nothing" never get a line', () => {
  const lines = momentPatterns(many(6, () => moment('evening', ['other'], ['nothing_noticed'], ['nothing'])), settings);
  expect(lines?.filter((line) => line.group === 'before' || line.group === 'helped')).toEqual([]);
});

test('a moment with two kinds counts once for each, and M stays the number of moments', () => {
  const lines = momentPatterns(many(5, () => moment('evening', ['restlessness', 'repeated_questions'], ['tired'], ['calm_voice'])), settings);
  expect(lines).toEqual([
    { group: 'dayPart', key: 'evening', count: 5, of: 5 },
    { group: 'kind', key: 'restlessness', count: 5, of: 5 },
    { group: 'kind', key: 'repeated_questions', count: 5, of: 5 },
    { group: 'before', key: 'tired', count: 5, of: 5 },
    { group: 'helped', key: 'calm_voice', count: 5, of: 5 },
  ]);
});

test('a key the catalog does not list is not counted', () => {
  expect(momentPatterns(many(5, () => moment('evening', ['made_up'])), settings)?.filter((line) => line.group === 'kind')).toEqual([]);
});
