import type { CatalogItem, CatalogName, EpisodeSettings } from './types.ts';

export type {
  CabinetSettings,
  CatalogItem,
  CatalogName,
  CheckinSettings,
  CompanionPack,
  CompanionSettings,
  ConditionModules,
  ConditionPack,
  DayPart,
  EpisodeSettings,
  InsightSettings,
  InsightsPack,
  Locale,
  MedicationClass,
  ModuleName,
  OverusePack,
  OveruseSettings,
  PackWith,
  RedFlag,
  RedFlagKey,
  SignalKind,
  SignalSettings,
  SignalsPack,
  SleepBand,
  Weekday,
} from './types.ts';
export { MAX_AHEAD_MS } from './clock.ts';
export { crisisPlan } from './crisisPlan.ts';
export type { PlanDose, PlanEntry, PlanEpisode } from './crisisPlan.ts';
export { daysLeftInMonth, doseDaysForMonth, localDateIn } from './doseDays.ts';
export { emergencyNumber, emergencyRegions } from './emergency.ts';
export { overuseStatus } from './overuse.ts';
export type { OveruseEntry, OveruseLevel, OveruseStatus } from './overuse.ts';
export { matchRedFlags, matchRedFlagsAnyLocale, normalizeText } from './redFlags.ts';
export {
  CONDITION_IN_VIEW,
  conditionInView,
  conditions,
  hasModules,
  MODULE_NEEDS,
  missingDependencies,
  packFor,
  packsWith,
  requireModules,
  UnknownConditionError,
} from './registry.ts';

export function catalogKeys(settings: EpisodeSettings, catalog: CatalogName): readonly string[] {
  return Object.entries(settings).flatMap(([name, value]) =>
    name === catalog ? (value as readonly CatalogItem[]).map((item) => item.key) : [],
  );
}
