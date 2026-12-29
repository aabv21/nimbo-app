// The module manifest: the tab, routes, Today sections and setup steps each module brings. `visibleTabs`, Today's order, the
// gate and the root layout's guard read it, so a module nobody follows has no tab, no route that opens, no section, no step.
import type { TabName } from '../profile/tabs';
import type { TodaySection } from '../today/todaySections';
import { hasModules } from './index';
import type { ConditionPack, ModuleName } from './index';

/** The setup steps in the order they are asked; each is a screen in `src/app/welcome/`. */
export const SETUP_ORDER = ['triggers', 'priority', 'medications', 'notifications', 'location'] as const;
export type SetupStep = (typeof SETUP_ORDER)[number];

export type ModuleEntry = {
  readonly tabs: readonly TabName[];
  readonly routes: readonly string[];
  readonly todaySections: readonly TodaySection[];
  readonly setup: readonly SetupStep[];
};

/** `routes` are first path segments. What no row lists is shell, open to every condition: Today, Profile, urgent care. */
export const MANIFEST: Readonly<Record<ModuleName, ModuleEntry>> = Object.freeze({
  episodes: { tabs: ['history'], routes: ['crisis', 'episode'], todaySections: [], setup: ['triggers', 'priority'] },
  cabinet: { tabs: [], routes: ['cabinet'], todaySections: [], setup: ['medications'] },
  overuse: { tabs: [], routes: [], todaySections: ['medication'], setup: [] },
  checkin: { tabs: [], routes: ['checkin'], todaySections: ['checkin'], setup: [] },
  insights: { tabs: [], routes: [], todaySections: [], setup: [] },
  signals: { tabs: [], routes: [], todaySections: ['signals'], setup: ['notifications', 'location'] },
  companion: { tabs: ['companion'], routes: ['memory'], todaySections: [], setup: [] },
  habits: { tabs: [], routes: ['evidence'], todaySections: ['habits', 'week'], setup: [] },
  carelog: { tabs: [], routes: ['care-log', 'care-medications', 'care-summary'], todaySections: ['carelog'], setup: [] },
  strain: { tabs: [], routes: ['carer-check', 'support'], todaySections: ['strain', 'accompany', 'support'], setup: [] },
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

/** The steps between the consents and Today; none for a pack whose modules bring none. */
export function setupSteps(pack: ConditionPack): readonly SetupStep[] {
  const off = switchedOff(pack, 'setup');
  return SETUP_ORDER.filter((step) => !off.has(step));
}
