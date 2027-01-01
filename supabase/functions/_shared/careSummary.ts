// The care record's summary for a period: counts of what was written. No minimum, no percentage, no author, no cause.
import type { PatternInput } from './carePatterns.ts';
import type { CareLogSettings, CatalogItem } from './condition/types.ts';
import { addDays } from './localDays.ts';

export interface SummaryCount {
  readonly key: string;
  readonly count: number;
}

export interface SummaryDay {
  readonly localDate: string;
  readonly sleep: string | null;
  readonly ate: string | null;
  readonly drank: string | null;
  readonly pain: boolean | null;
  readonly fell: boolean | null;
  readonly hitHead: boolean | null;
}

export interface SummaryMedication {
  readonly id: string;
  readonly name: string;
  readonly doseText: string | null;
  readonly sinceMonth: string | null;
  readonly retiredOn: string | null;
}

export interface SummaryDose {
  readonly medicationId: string;
  readonly localDate: string;
  readonly dayPart: string;
  readonly status: string;
}

export interface SummaryInput {
  readonly moments: readonly (PatternInput & { readonly localDate: string; readonly distress: number })[];
  readonly days: readonly SummaryDay[];
  readonly medications: readonly SummaryMedication[];
  readonly doses: readonly SummaryDose[];
}

export interface SummaryYesNo {
  readonly yes: number;
  readonly no: number;
}

export interface SummaryMedicationRow {
  readonly name: string;
  readonly doseText: string | null;
  readonly sinceMonth: string | null;
  readonly retiredOn: string | null;
  readonly given: number;
  readonly notGiven: number;
  readonly refused: number;
}

export interface CareSummary {
  /** The period's first and last day, on the owner's calendar. */
  readonly from: string;
  readonly to: string;
  readonly days: number;
  readonly moments: {
    readonly total: number;
    readonly kinds: readonly SummaryCount[];
    readonly dayParts: readonly SummaryCount[];
    readonly before: readonly SummaryCount[];
    readonly helped: readonly SummaryCount[];
    readonly highDistress: number;
  };
  readonly sheet: {
    readonly written: number;
    readonly sleep: readonly SummaryCount[];
    readonly ate: readonly SummaryCount[];
    readonly drank: readonly SummaryCount[];
    readonly pain: SummaryYesNo;
    readonly fell: SummaryYesNo;
    readonly hitHead: number;
  };
  readonly medications: readonly SummaryMedicationRow[];
  /** Nothing of any part in the period. */
  readonly empty: boolean;
}

const HIGH_DISTRESS = 3;

/** A count for every key of the catalog, in its order. */
function counts(catalog: readonly CatalogItem[], values: readonly (string | null)[]): SummaryCount[] {
  return catalog.map((item) => ({ key: item.key, count: values.filter((value) => value === item.key).length }));
}

/** The keys that have a count, the highest first; a stable sort keeps the catalog's order between equal counts. */
function ranked(catalog: readonly CatalogItem[], values: readonly string[]): SummaryCount[] {
  return counts(catalog, values)
    .filter((line) => line.count > 0)
    .sort((a, b) => b.count - a.count);
}

function yesNo(values: readonly (boolean | null)[]): SummaryYesNo {
  return { yes: values.filter((value) => value === true).length, no: values.filter((value) => value === false).length };
}

/** The `days` calendar days ending on the owner's `today`. An entry retired before the period began has no row. */
export function careSummary(input: SummaryInput, settings: CareLogSettings, period: { readonly today: string; readonly days: number }): CareSummary {
  const to = period.today;
  const from = addDays(to, 1 - period.days);
  const inside = (row: { readonly localDate: string }): boolean => row.localDate >= from && row.localDate <= to;

  const moments = input.moments.filter(inside);
  const top = (catalog: readonly CatalogItem[], values: readonly string[]): SummaryCount[] =>
    ranked(catalog.filter((item) => !settings.quietKeys.includes(item.key)), values).slice(0, settings.summary.topPerGroup);

  const days = input.days.filter(inside);

  // One pass over the answers, however many: the person's read is paged, so the window can hold thousands.
  const tally = new Map<string, number>();
  for (const dose of input.doses) {
    if (!inside(dose)) continue;
    const slot = `${dose.medicationId} ${dose.status}`;
    tally.set(slot, (tally.get(slot) ?? 0) + 1);
  }
  const byName = (a: SummaryMedication, b: SummaryMedication): number => a.name.localeCompare(b.name);
  const listed = input.medications.filter((entry) => entry.retiredOn === null || entry.retiredOn >= from);
  const medications = [...listed.filter((entry) => entry.retiredOn === null).sort(byName), ...listed.filter((entry) => entry.retiredOn !== null).sort(byName)].map(
    (entry): SummaryMedicationRow => ({
      name: entry.name,
      doseText: entry.doseText,
      sinceMonth: entry.sinceMonth,
      retiredOn: entry.retiredOn,
      given: tally.get(`${entry.id} given`) ?? 0,
      notGiven: tally.get(`${entry.id} not_given`) ?? 0,
      refused: tally.get(`${entry.id} refused`) ?? 0,
    }),
  );

  return {
    from,
    to,
    days: period.days,
    moments: {
      total: moments.length,
      kinds: ranked(settings.kinds, moments.flatMap((moment) => moment.kinds)),
      dayParts: ranked(settings.dayParts, moments.map((moment) => moment.dayPart)),
      before: top(settings.before, moments.flatMap((moment) => moment.before)),
      helped: top(settings.helped, moments.flatMap((moment) => moment.helped)),
      highDistress: moments.filter((moment) => moment.distress === HIGH_DISTRESS).length,
    },
    sheet: {
      written: days.length,
      sleep: counts(settings.sheet.sleep, days.map((day) => day.sleep)),
      ate: counts(settings.sheet.intake, days.map((day) => day.ate)),
      drank: counts(settings.sheet.intake, days.map((day) => day.drank)),
      pain: yesNo(days.map((day) => day.pain)),
      fell: yesNo(days.map((day) => day.fell)),
      hitHead: days.filter((day) => day.hitHead === true).length,
    },
    medications,
    empty: moments.length === 0 && days.length === 0 && medications.length === 0,
  };
}
