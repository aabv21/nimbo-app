// Condition pack contract shared by the app and the Edge Functions; no runtime imports.
import type { MODULE_NEEDS } from './registry.ts';

export type Locale = 'en' | 'es' | 'pt';

export type MedicationClass =
  | 'simple_analgesic'
  | 'triptan'
  | 'ergot'
  | 'opioid'
  | 'combination_analgesic'
  | 'gepant'
  | 'other';

export type SleepBand = 'lt5' | '5_6' | '6_7' | '7_8' | 'gt8';

export type DayPart = 'night' | 'morning' | 'afternoon' | 'evening';

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** The six signal rules, overuse split in two so a limit outranks a debrief and a warning does not. */
export type SignalKind =
  | 'long_attack'
  | 'overuse_limit'
  | 'debrief_due'
  | 'overuse_warn'
  | 'short_sleep'
  | 'pressure'
  | 'quiet_tracker';

export interface CatalogItem {
  readonly key: string;
  readonly labelKey: string;
}

export type CatalogName = 'painAreas' | 'symptoms' | 'triggers' | 'reliefs';

export type RedFlagKey =
  | 'thunderclap'
  | 'weakness'
  | 'fever_stiff_neck'
  | 'head_injury'
  | 'pregnancy'
  | 'long_aura'
  | 'long_attack'
  | 'stroke'
  | 'sudden_confusion'
  | 'own_crisis'
  | 'carer_crisis';

export interface RedFlag {
  readonly key: RedFlagKey;
  /** Message key of the line that says why this needs care now. */
  readonly whyKey: string;
  /** The yes/no question a model screen asks about a message, in English. */
  readonly question: string;
  /** Whole phrases that raise the flag on the phone; empty for a flag raised only by a duration rule. */
  readonly keywords: Readonly<Record<Locale, readonly string[]>>;
  /**
   * Term groups that raise the flag only together: one phrase from every group must appear. For a sign
   * that is ordinary alone, such as a stiff neck, which is red only with a fever. Empty for most flags.
   */
  readonly allOf: readonly Readonly<Record<Locale, readonly string[]>>[];
}

export interface EpisodeSettings {
  readonly painAreas: readonly CatalogItem[];
  readonly symptoms: readonly CatalogItem[];
  readonly triggers: readonly CatalogItem[];
  readonly reliefs: readonly CatalogItem[];
  readonly limits: {
    readonly longEpisodeHours: number;
    readonly statusHours: number;
    readonly auraMinutes: number;
  };
}

export interface CabinetSettings {
  readonly medicationClasses: readonly MedicationClass[];
}

export interface OveruseSettings {
  /** Days with an acute dose per calendar month; null means no limit is tracked. */
  readonly overuseDayLimits: Readonly<Record<MedicationClass, number | null>>;
  readonly overuseWarnRatio: number;
  /** ICHD-3 8.2.6: days a month on two or more of `combinedClasses` together, none overused alone. */
  readonly combinedClassDayLimit: number;
  /** The classes 8.2.6 names; combination analgesics are 8.2.5, with their own limit, and gepants have none. */
  readonly combinedClasses: readonly MedicationClass[];
}

export interface CheckinSettings {
  /** Hours a check-in's sleep band stands for, at the band's midpoint. */
  readonly sleepBandHours: Readonly<Record<SleepBand, number>>;
}

/** The insights' window and minimum samples: below a minimum a card shows what is still needed. */
export interface InsightSettings {
  readonly windowDays: number;
  /** Highest chance of the top count under an even spread that still reads as a pattern. */
  readonly patternChanceMax: number;
  readonly monthlyFrequency: { readonly minTrackedDays: number; readonly months: number };
  readonly streak: { readonly minTrackedDays: number; readonly staleAfterDays: number; readonly maxDays: number };
  readonly triggerFrequency: { readonly minEpisodes: number; readonly minCount: number; readonly top: number };
  readonly timeOfDay: { readonly minEpisodes: number };
  readonly weekday: { readonly minEpisodes: number };
  readonly helped: { readonly minDebriefs: number; readonly minMarked: number; readonly top: number };
  readonly sleepBefore: {
    readonly minCheckins: number;
    readonly minShortNights: number;
    readonly minOtherNights: number;
    readonly minAttackDays: number;
    readonly shortBands: readonly SleepBand[];
  };
  /** Local hours `[from, to)` of each day part. */
  readonly timeOfDayBuckets: Readonly<Record<DayPart, readonly [number, number]>>;
}

/** The signal rules' thresholds; the history they read is `insights.windowDays` long. */
export interface SignalSettings {
  readonly pressure: {
    /** A fall of at least this much from the hour in progress to the same hour `horizonHours` later. */
    readonly dropHpa: number;
    readonly horizonHours: number;
    /** Attacks tagged `weather` in the window that make the rule apply without the onboarding choice. */
    readonly minTaggedEpisodes: number;
    readonly maxForecastAgeHours: number;
  };
  readonly shortSleep: { readonly minAttackNights: number; readonly minGapHours: number };
  /** Hours an open attack must reach for each stage, ascending. */
  readonly longAttackHours: readonly number[];
  readonly quietTrackerDays: number;
  readonly maxOnToday: number;
  readonly suppressDuringAttack: readonly SignalKind[];
  /** Every kind, highest first: the order of Today's rows and of the push choice. */
  readonly priority: readonly SignalKind[];
}

/** No settings yet: declaring it switches the companion on. */
export type CompanionSettings = Readonly<Record<string, never>>;

/** The daily habits entry and its week, counted against the one weekly amount a guideline states. */
export interface HabitSettings {
  /** Minutes of activity a day can be given; the last one means "that or more". */
  readonly minuteChoices: readonly number[];
  readonly weeklyMinutes: number;
  /** A vigorous minute counts as this many moderate ones. */
  readonly vigorousFactor: number;
  /** Earlier weeks shown under the current one. */
  readonly pastWeeks: number;
}

/** A sign for someone who accompanies another person: read on that person's shared record, never a core red flag. */
export type RecordSignKey = 'sudden_change' | 'fall_head' | 'missing' | 'harm_risk';

export interface RecordSign {
  readonly key: RecordSignKey;
  /** Message key of the line that says why this needs care now, in the third person. */
  readonly whyKey: string;
  readonly keywords: Readonly<Record<Locale, readonly string[]>>;
  readonly allOf: readonly Readonly<Record<Locale, readonly string[]>>[];
}

/** The care log: difficult moments a trusted contact writes in a person's record, and what repeats in them. */
export interface CareLogSettings {
  readonly kinds: readonly CatalogItem[];
  readonly before: readonly CatalogItem[];
  readonly helped: readonly CatalogItem[];
  readonly dayParts: readonly CatalogItem[];
  readonly lengths: readonly CatalogItem[];
  /** Answers that mean "nothing": chosen like any other, never a pattern line. */
  readonly quietKeys: readonly string[];
  readonly noteMax: number;
  /** Days of moments shown and counted. */
  readonly windowDays: number;
  readonly patterns: {
    /** Moments in the window before any pattern shows. */
    readonly minMoments: number;
    /** Times a key appears before it gets a line. */
    readonly minCount: number;
    readonly maxPerGroup: number;
  };
  readonly recordSigns: readonly RecordSign[];
  /** The daily sheet a contact fills: sleep, eating and drinking; pain and falls are yes or no. */
  readonly sheet: {
    readonly sleep: readonly CatalogItem[];
    /** Eating and drinking share these answers. */
    readonly intake: readonly CatalogItem[];
    /** Days a writer can still fill or correct, today included, on the owner's calendar. */
    readonly editDays: number;
  };
  /** The care record's own medication list: a record of what people wrote, never a schedule. */
  readonly medications: {
    /** The answers for one medicine, day and part of the day. */
    readonly doseStatus: readonly CatalogItem[];
    readonly nameMax: number;
    readonly doseTextMax: number;
    /** Entries not retired the list holds. */
    readonly listMax: number;
    /** Entries of any kind a record keeps, the retired ones included. */
    readonly keptMax: number;
  };
  /** The one-page summary: a report of what was written, so no pattern minimum applies. */
  readonly summary: {
    /** Periods a reader can choose, in days ending today; the first is the default. */
    readonly periods: readonly number[];
    /** Lines of "just before" and of "noted as helping". */
    readonly topPerGroup: number;
  };
}

/** The weekly check of someone who accompanies another person, and their short path to people who help. No score. */
export interface StrainSettings {
  /** The check's questions; each is a column of the week's row. */
  readonly questions: readonly string[];
  /** The answers, in order: stored as their place in this list (0, 1, 2). */
  readonly answers: readonly string[];
  /** The international directory of national associations, shown under its own name. */
  readonly directoryUrl: string;
  /** A crisis line by region, only where it was read on the service's own page with national coverage. */
  readonly crisisLines: Readonly<Record<string, string>>;
}

/** Declared means on, absent means off. */
export interface ConditionModules {
  readonly episodes?: EpisodeSettings;
  readonly cabinet?: CabinetSettings;
  readonly overuse?: OveruseSettings;
  readonly checkin?: CheckinSettings;
  readonly insights?: InsightSettings;
  readonly signals?: SignalSettings;
  readonly companion?: CompanionSettings;
  readonly habits?: HabitSettings;
  readonly carelog?: CareLogSettings;
  readonly strain?: StrainSettings;
}

export type ModuleName = keyof ConditionModules;

export interface ConditionPack {
  readonly id: string;
  /** Local hour a record day starts: an attack at 02:30 belongs to the night before. */
  readonly dayStartHour: number;
  /** The key of this condition's question in the profile's family answers; null when it asks none. */
  readonly familyKey: string | null;
  /** In the order the urgent-care screen lists them. */
  readonly redFlags: readonly RedFlag[];
  readonly push: {
    /** The same cause is not pushed again within this many hours, whatever its key. */
    readonly sameCauseHours: number;
    readonly perRunMax: number;
  };
  readonly modules: ConditionModules;
}

/** A pack known to declare the modules `K`. */
export type PackWith<K extends ModuleName> = ConditionPack & {
  readonly modules: { readonly [P in K]-?: NonNullable<ConditionModules[P]> };
};
/** A pack known to declare module `M` and every module its code reads (its row of `MODULE_NEEDS`). */
type ModulePack<M extends ModuleName> = PackWith<M | (typeof MODULE_NEEDS)[M][number]>;
export type OverusePack = ModulePack<'overuse'>;
export type InsightsPack = ModulePack<'insights'>;
export type SignalsPack = ModulePack<'signals'>;
export type CompanionPack = ModulePack<'companion'>;
