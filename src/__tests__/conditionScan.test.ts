// The condition boundary: outside the pack (supabase/functions/_shared/condition/), the tests and src/test/, no file
// imports a pack file, and only the seam reads the registry. The phone reads the pack from ConditionProvider, helpers
// take it as a parameter and the functions resolve it through `deps`.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..');

/** Every .ts and .tsx file under src/ and supabase/functions/ the scan covers, as [path relative to the repo, text]. */
function sources(): [string, string][] {
  return ['src', 'supabase/functions']
    .flatMap((folder) => readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' }).map((path) => join(ROOT, folder, path)))
    .filter((path) => /\.tsx?$/.test(path))
    .map((path) => relative(ROOT, path))
    .filter((path) => !path.startsWith('supabase/functions/_shared/condition/') && !path.startsWith('src/test/') && !/(^|\/)__tests__\//.test(path))
    .sort()
    .map((path) => [path, readFileSync(join(ROOT, path), 'utf8')]);
}

const lineOf = (text: string, index: number): number => text.slice(0, index).split('\n').length;

/** Import specifiers that reach into the pack folder: anything but its index, types and registry. */
const packImports = (path: string, text: string): string[] =>
  [...text.matchAll(/['"]([^'"\n]*\bcondition\/[^'"\n]*)['"]/g)]
    .map((match) => match[1] ?? '')
    // `src/condition/` is the app's own folder (the provider, the module manifest), not the pack.
    .filter((specifier) => specifier.includes('_shared/condition/') || (path.startsWith('supabase/') && !specifier.startsWith('src/')))
    .filter((specifier) => !/\/condition\/(index|types|registry)(\.ts)?$/.test(specifier));

/** The files that turn what a person follows into a pack: the phone's provider and its re-export, and the two handlers' `deps`. */
const SEAM: ReadonlySet<string> = new Set([
  'src/condition/FollowedProvider.tsx',
  'src/condition/SharedProvider.tsx',
  'src/condition/index.ts',
  'supabase/functions/companion/handler.ts',
  'supabase/functions/monitor/handler.ts',
]);

/** The registry's ways to a pack. Anywhere else they would serve a condition behind the seam's back. */
const REGISTRY_READS = /\b(packFor|followedPacks?|composePacks|conditions|packsWith)\b/g;
const registryReads = (path: string, text: string): string[] =>
  SEAM.has(path) ? [] : [...text.matchAll(REGISTRY_READS)].map((match) => `${String(lineOf(text, match.index))}: ${match[0]}`);

/** Inside the seam, a lookup by a quoted id: the seam serves what the person follows, never a condition it names. */
const NAMED = [/\bpackFor\(\s*['"`]/g, /\bfollowedPack\(\s*\[\s*['"`]/g, /\bconditions\.[a-z]/g, /\bconditions\[\s*['"`]/g];
const namings = (path: string, text: string): string[] =>
  SEAM.has(path) ? NAMED.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => `${String(lineOf(text, match.index))}: ${match[0]}`)) : [];

const hits = (find: (path: string, text: string) => string[]): string[] => sources().flatMap(([path, text]) => find(path, text).map((hit) => `${path}:${hit}`));

test('the scan reads the app, the functions and every file of the seam', () => {
  const paths = sources().map(([path]) => path);
  expect(paths).toContain('supabase/functions/companion/index.ts');
  for (const path of SEAM) expect(paths).toContain(path);
  expect(paths.some((path) => path.startsWith('supabase/functions/_shared/condition/'))).toBe(false);
  expect(paths.some((path) => /__tests__|^src\/test\//.test(path))).toBe(false);
});

test('no file imports a condition pack directly', () => {
  expect(hits(packImports)).toEqual([]);
});

test('only the seam reads the registry', () => {
  expect(hits(registryReads)).toEqual([]);
});

// What an old cached copy follows. Read anywhere else, it would turn an empty or unknown choice into migraine.
test('only the profile cache falls back to what was followed before the choice', () => {
  const readers = sources().filter(([, text]) => /\bFOLLOWED_BEFORE_CHOICE\b/.test(text)).map(([path]) => path);
  expect(readers).toEqual(['src/profile/profileRepository.ts']);
});

test('the seam never asks for a condition by name', () => {
  expect(hits(namings)).toEqual([]);
});

// A `<Stack.Screen` beside the helper would skip `routeAllowed`, so a module's route there would open for every condition.
test('every root screen is registered through the root layout\'s one helper', () => {
  const layout = readFileSync(join(ROOT, 'src/app/_layout.tsx'), 'utf8');
  expect(layout.match(/<Stack\.Screen\b/g)).toHaveLength(1);
  expect(layout).toMatch(/<Stack\.Protected guard=\{routeAllowed\(pack, name\)\}>\s*<Stack\.Screen name=\{name\}/);
  const roots = readdirSync(join(ROOT, 'src/app'))
    .filter((name) => !name.startsWith('_') && !name.startsWith('+'))
    .map((name) => name.replace(/\.tsx$/, ''));
  const registered = [...layout.matchAll(/\{screen\('([^']+)'/g)].map((match) => match[1]);
  expect(registered.sort()).toEqual(roots.sort());
});

test('the scan catches a violation', () => {
  expect(packImports('src/x.ts', "import { migraine } from '../../supabase/functions/_shared/condition/migraine.ts';")).toHaveLength(1);
  expect(packImports('supabase/functions/x/index.ts', "import { clock } from '../_shared/condition/clock.ts';")).toHaveLength(1);
  expect(packImports('supabase/functions/_shared/x.ts', "import { migraine } from './condition/migraine.ts';")).toHaveLength(1);
  expect(packImports('src/x.ts', "import { hasModules } from '../condition';")).toEqual([]);
  expect(packImports('src/x.ts', "import { MANIFEST } from '../condition/modules';")).toEqual([]);
  expect(packImports('supabase/functions/x/index.ts', "import { hasModules } from '../_shared/condition/index.ts';")).toEqual([]);

  const outside = 'src/redflags/x.ts';
  expect(registryReads(outside, 'function f() {\n  const pack = followedPack(profile.following);\n}')).toEqual(['2: followedPack']);
  expect(registryReads(outside, 'const pack: ConditionPack = packFor(id);')).toHaveLength(1);
  expect(registryReads(outside, 'let { modules } = composePacks(packs);')).toHaveLength(1);
  expect(registryReads(outside, "export const pack = requireModules(packFor(id), 'episodes');")).toHaveLength(1);
  expect(registryReads(outside, "import { conditions, packsWith } from '../condition';")).toHaveLength(2);
  expect(registryReads(outside, "const ok = preconditions.met && packForecast() && conditionsMet && useCondition() && hasModules(pack, 'episodes');")).toEqual([]);
  expect(registryReads('src/condition/FollowedProvider.tsx', 'const pack = followedPack(profile?.following ?? []) ?? NOTHING_FOLLOWED;')).toEqual([]);
  expect(registryReads('supabase/functions/monitor/handler.ts', 'const resolvePack = deps.resolvePack ?? followedPack;')).toEqual([]);

  const seam = 'supabase/functions/companion/handler.ts';
  expect(namings(seam, "const pack = packFor('migraine');")).toHaveLength(1);
  expect(namings(seam, 'const pack = packFor(`migraine`);')).toHaveLength(1);
  expect(namings(seam, 'const pack = conditions.migraine;')).toHaveLength(1);
  expect(namings(seam, "const pack = conditions['migraine'];")).toHaveLength(1);
  expect(namings(seam, "const pack = followedPack(['migraine']);")).toHaveLength(1);
  expect(namings(seam, 'const pack = followedPack(profile.following ?? []);')).toEqual([]);
  expect(namings(seam, 'const pack = followedPack([]);')).toEqual([]);
  expect(namings(seam, 'const ok = preconditions.met;')).toEqual([]);
});
