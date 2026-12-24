import type { CatalogItem, CatalogName, EpisodeSettings } from './types.ts';

export type {
  CabinetSettings,
  CareLogSettings,
  CatalogItem,
  CatalogName,
  CheckinSettings,
  CompanionPack,
  CompanionSettings,
  ConditionModules,
  ConditionPack,
  DayPart,
  EpisodeSettings,
  HabitSettings,
  InsightSettings,
  InsightsPack,
  Locale,
  MedicationClass,
  ModuleName,
  OverusePack,
  OveruseSettings,
  PackWith,
  RecordSign,
  RecordSignKey,
  RedFlag,
  RedFlagKey,
  SignalKind,
  SignalSettings,
  SignalsPack,
  SleepBand,
  StrainSettings,
  Weekday,
} from './types.ts';
export { MAX_AHEAD_MS } from './clock.ts';
export { crisisPlan } from './crisisPlan.ts';
export type { PlanDose, PlanEntry, PlanEpisode } from './crisisPlan.ts';
export { daysLeftInMonth, doseDaysForMonth, localDateIn } from './doseDays.ts';
export { emergencyNumber, emergencyRegions } from './emergency.ts';
export { overuseStatus } from './overuse.ts';
export type { OveruseEntry, OveruseLevel, OveruseStatus } from './overuse.ts';
export { matchRecordSigns, matchRedFlags, matchRedFlagsAnyLocale, normalizeText } from './redFlags.ts';
export {
  composePacks,
  CONDITION_IDS,
  conditions,
  FOLLOWED_BEFORE_CHOICE,
  followedPack,
  followedPacks,
  hasModules,
  MODULE_NEEDS,
  missingDependencies,
  NOTHING_FOLLOWED,
  packFor,
  packsWith,
  RED_FLAG_KEYS,
  requireModules,
  UnknownConditionError,
} from './registry.ts';

export function catalogKeys(settings: EpisodeSettings, catalog: CatalogName): readonly string[] {
  return Object.entries(settings).flatMap(([name, value]) =>
    name === catalog ? (value as readonly CatalogItem[]).map((item) => item.key) : [],
  );
}
