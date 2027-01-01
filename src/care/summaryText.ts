// The care summary in words: every line the page shows, and the PDF after it, from the counts alone.
import type { CareLogSettings, CatalogItem } from '../condition';
import { formatDay, formatMonth } from '../contacts/format';
import type { Locale, Translate } from '../i18n';
import type { CareSummary, SummaryCount } from './index';
import { careLabel } from './PatternBlock';

export interface SummaryText {
  readonly period: string;
  /** Who wrote it, and that it is not a diagnosis. */
  readonly wrote: string;
  /** `none` is the one line of a part with nothing in the period; its `lines` are then empty. */
  readonly moments: { readonly title: string; readonly lines: readonly string[]; readonly none: string | null };
  readonly sheet: { readonly title: string; readonly lines: readonly string[]; readonly none: string | null };
  readonly medications: {
    readonly title: string;
    /** The three answers, in the order of each row's `counts`. */
    readonly columns: readonly string[];
    readonly rows: readonly { readonly label: string; readonly counts: readonly number[] }[];
    readonly none: string | null;
  };
  readonly made: string;
}

const SEPARATOR = ' · ';

export function summaryText(summary: CareSummary, settings: CareLogSettings, t: Translate, locale: Locale): SummaryText {
  const counted = (catalog: readonly CatalogItem[], lines: readonly SummaryCount[]): string =>
    lines.map((line) => `${careLabel(catalog, line.key, t) ?? line.key} ${String(line.count)}`).join(SEPARATOR);
  const { moments, sheet } = summary;
  const otherYear = (day: string): boolean => day.slice(0, 4) !== summary.to.slice(0, 4);

  return {
    period: t('care.summary.period', { from: formatDay(summary.from, locale, otherYear(summary.from)), to: formatDay(summary.to, locale, true) }),
    wrote: t('care.summary.wrote'),
    moments: {
      title: t('care.summary.moments', { count: moments.total }),
      lines:
        moments.total === 0
          ? []
          : [
              counted(settings.kinds, moments.kinds),
              counted(settings.dayParts, moments.dayParts),
              ...(moments.before.length === 0 ? [] : [t('care.summary.before', { list: counted(settings.before, moments.before) })]),
              ...(moments.helped.length === 0 ? [] : [t('care.summary.helped', { list: counted(settings.helped, moments.helped) })]),
              t('care.summary.distress', { count: moments.highDistress, total: moments.total }),
            ],
      none: moments.total === 0 ? t('care.summary.moments.none') : null,
    },
    sheet: {
      title: t('care.summary.sheet', { count: sheet.written, days: summary.days }),
      lines:
        sheet.written === 0
          ? []
          : [
              t('care.sheet.sleep', { answer: counted(settings.sheet.sleep, sheet.sleep) }),
              t('care.sheet.ate', { answer: counted(settings.sheet.intake, sheet.ate) }),
              t('care.sheet.drank', { answer: counted(settings.sheet.intake, sheet.drank) }),
              t('care.summary.pain', { yes: sheet.pain.yes, no: sheet.pain.no }),
              t('care.summary.fell', { yes: sheet.fell.yes, no: sheet.fell.no, head: sheet.hitHead }),
            ],
      none: sheet.written === 0 ? t('care.summary.sheet.none') : null,
    },
    medications: {
      title: t('care.med.title'),
      columns: settings.medications.doseStatus.map((item) => careLabel(settings.medications.doseStatus, item.key, t) ?? item.key),
      rows: summary.medications.map((row) => ({
        label: [
          row.name,
          row.doseText,
          row.sinceMonth === null ? null : t('care.med.since', { month: formatMonth(row.sinceMonth, locale) }),
          row.retiredOn === null ? null : t('care.med.retired_on', { date: formatDay(row.retiredOn, locale, otherYear(row.retiredOn)) }),
        ]
          .filter((part) => part !== null)
          .join(SEPARATOR),
        counts: [row.given, row.notGiven, row.refused],
      })),
      none: summary.medications.length === 0 ? t('care.summary.med.none') : null,
    },
    made: t('care.summary.made', { date: formatDay(summary.to, locale, true) }),
  };
}
