// The module manifest: the tab, routes and Today sections each module brings. `visibleTabs`, Today's order and the root
// layout's guard on every screen read it, so a module the condition leaves out has no tab, no route that opens, no section.
import type { TabName } from '../profile/tabs';
import type { TodaySection } from '../today/todaySections';
import { hasModules } from './index';
import type { ConditionPack, ModuleName } from './index';

export type ModuleEntry = { readonly tabs: readonly TabName[]; readonly routes: readonly string[]; readonly todaySections: readonly TodaySection[] };

/** `routes` are first path segments. What no row lists is shell, open to every condition: Today, Profile, urgent care. */
export const MANIFEST: Readonly<Record<ModuleName, ModuleEntry>> = Object.freeze({
  episodes: { tabs: ['history'], routes: ['crisis', 'episode'], todaySections: [] },
  cabinet: { tabs: [], routes: ['cabinet'], todaySections: [] },
  overuse: { tabs: [], routes: [], todaySections: ['medication'] },
  checkin: { tabs: [], routes: ['checkin'], todaySections: ['checkin'] },
  insights: { tabs: [], routes: [], todaySections: [] },
  signals: { tabs: [], routes: [], todaySections: ['signals'] },
  companion: { tabs: ['companion'], routes: ['memory'], todaySections: [] },
});

/** The entry points of the modules `pack` leaves out; each has one owner, which the manifest's test checks. */
function switchedOff(pack: ConditionPack, part: keyof ModuleEntry): ReadonlySet<string> {
  const names = Object.keys(MANIFEST) as ModuleName[];
  return new Set(names.flatMap((name) => (hasModules(pack, name) ? [] : MANIFEST[name][part])));
}

export function tabsFor(pack: ConditionPack, tabs: readonly TabName[]): readonly TabName[] {
  const off = switchedOff(pack, 'tabs');
  return tabs.filter((tab) => !off.has(tab));
}

export function routeAllowed(pack: ConditionPack, firstSegment: string | undefined): boolean {
  return firstSegment === undefined || !switchedOff(pack, 'routes').has(firstSegment);
}

export function sectionsFor(pack: ConditionPack, sections: readonly TodaySection[]): readonly TodaySection[] {
  const off = switchedOff(pack, 'todaySections');
  return sections.filter((section) => !off.has(section));
}
