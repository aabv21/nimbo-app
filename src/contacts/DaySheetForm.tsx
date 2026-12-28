// Filling a day's sheet in a record someone shares. It opens with what the day already has and sends only what the
// writer changed, so a form opened before someone else saved cannot erase their answers. Kept in this component's state
// only: nothing is queued or stored.
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { careLabel } from '../care/PatternBlock';
import { RemoveAsk } from '../care/RemoveAsk';
import { Chip } from '../checkin/Chip';
import type { CareLogSettings, CatalogItem } from '../condition';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { removeSharedCareDay, saveCareDay } from './contactsRepository';
import type { CareDayChange } from './contactsRepository';
import { formatDay } from './format';
import type { SharedCareDay } from './sharedRecord';

const DAY_MS = 86_400_000;

type Key = 'sleep' | 'ate' | 'drank' | 'pain' | 'fell' | 'hitHead';
type Value = string | boolean | null;
const KEYS: readonly Key[] = ['sleep', 'ate', 'drank', 'pain', 'fell', 'hitHead'];
const NONE: ReadonlyMap<Key, Value> = new Map();
type Problem = 'refused' | 'limit' | 'closed' | 'offline' | 'error';
const PROBLEM_KEY: ReadonlyMap<Problem, MessageKey> = new Map([
  ['refused', 'moment.refused'],
  ['limit', 'care.sheet.limit'],
  ['closed', 'care.sheet.closed'],
  ['offline', 'moment.offline'],
  ['error', 'moment.error'],
]);

/** A day's answers by key; none for a day with no sheet. */
function answersOf(day: SharedCareDay | undefined): ReadonlyMap<Key, Value> {
  if (day === undefined) return new Map();
  return new Map<Key, Value>([['sleep', day.sleep], ['ate', day.ate], ['drank', day.drank], ['pain', day.pain], ['fell', day.fell], ['hitHead', day.hitHead]]);
}

function daysBefore(today: string, days: number): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

function Question({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  const { color } = useTheme();
  return (
    <View style={styles.question}>
      <Text style={[styles.label, { color: color.text }]}>{label}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

export function DaySheetForm({
  grantId,
  today,
  days,
  settings,
  onHeadBlow,
  onStale,
  onDone,
}: {
  grantId: string;
  /** The owner's calendar day, from their record: "Today" is theirs, not this phone's. */
  today: string;
  /** The sheets the record has: the form shows the chosen day's answers. */
  days: readonly SharedCareDay[];
  settings: CareLogSettings;
  /** A blow to the head was answered: the record's urgent help opens, and the save goes on. */
  onHeadBlow: () => void;
  /** The record changed under the form: it is read again, and the form stays to say why nothing was saved. */
  onStale: () => void;
  /** `changed`: a sheet was saved or removed. False: the form was closed. */
  onDone: (changed: boolean) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  // The chosen day is a date, not a place in the row: when the owner's day turns and the record is read again, what was
  // tapped stays with its date, and goes with it once that date is no longer one a writer can change.
  const [date, setDate] = useState(today);
  // What the writer answered here and has not saved: an answer they did not touch is not in it.
  const [changes, setChanges] = useState<ReadonlyMap<Key, Value>>(NONE);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // State updates land after the tap that set them: this stops a second tap sent before the first re-render.
  const sending = useRef(false);

  const offered = Array.from({ length: settings.sheet.editDays }, (_, back) => daysBefore(today, back));
  const open = offered.includes(date);
  const localDate = open ? date : today;
  const pending = open ? changes : NONE;
  const existing = days.find((day) => day.localDate === localDate);
  const stored = answersOf(existing);
  const shown = (key: Key): Value => (pending.has(key) ? (pending.get(key) ?? null) : (stored.get(key) ?? null));
  // Only what differs from the record is sent; the blow to the head goes with the fall.
  const changed = KEYS.filter((key) => pending.has(key) && (key !== 'hitHead' || shown('fell') === true) && shown(key) !== (stored.get(key) ?? null));
  const ready = changed.length > 0;

  const answer = (key: Key, value: string | boolean): void => {
    // A tap on the chosen answer takes it back.
    const next = shown(key) === value ? null : value;
    if (!open) setDate(today);
    setChanges((current) => {
      const merged = new Map(open ? current : NONE);
      merged.set(key, next);
      // No fall, no blow: the question goes, and so does an answer given to it here.
      if (key === 'fell' && next !== true) merged.delete('hitHead');
      return merged;
    });
    if (key === 'hitHead' && next === true) onHeadBlow();
  };

  const save = async (): Promise<void> => {
    if (!ready || sending.current) return;
    const text = (key: Key): string | null => {
      const value = shown(key);
      return typeof value === 'string' ? value : null;
    };
    const flag = (key: Key): boolean | null => {
      const value = shown(key);
      return typeof value === 'boolean' ? value : null;
    };
    const change: CareDayChange = {
      localDate,
      ...(changed.includes('sleep') ? { sleep: text('sleep') } : {}),
      ...(changed.includes('ate') ? { ate: text('ate') } : {}),
      ...(changed.includes('drank') ? { drank: text('drank') } : {}),
      ...(changed.includes('pain') ? { pain: flag('pain') } : {}),
      ...(changed.includes('fell') ? { fell: flag('fell') } : {}),
      ...(changed.includes('hitHead') ? { hitHead: flag('hitHead') } : {}),
    };
    sending.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const result = await saveCareDay(grantId, change);
      if (!result.ok) {
        setProblem(result.kind === 'network' ? 'offline' : 'error');
        // An answer the server would not take can come from a form opened on what the record no longer holds.
        if (result.kind !== 'network') onStale();
      } else if (result.value === 'saved') onDone(true);
      else {
        setProblem(result.value);
        if (result.value === 'closed') onStale();
      }
    } finally {
      sending.current = false;
      setSaving(false);
    }
  };

  // `idOf` gives each chip its id as a literal template at the call, where the flows' id check can read it.
  const chips = (catalog: readonly CatalogItem[], idOf: (key: string) => { testID: string }, key: 'sleep' | 'ate' | 'drank'): React.JSX.Element[] =>
    catalog.flatMap((item) => {
      const label = careLabel(catalog, item.key, t);
      return label === null
        ? []
        : [
            <Chip
              key={item.key}
              {...idOf(item.key)}
              role="radio"
              label={label}
              selected={shown(key) === item.key}
              onPress={() => {
                answer(key, item.key);
              }}
            />,
          ];
    });
  const yesNo = (key: 'pain' | 'fell' | 'hitHead', ids: { yes: string; no: string }): React.JSX.Element[] => [
    <Chip
      key="no"
      testID={ids.no}
      role="radio"
      label={t('care.sheet.no')}
      selected={shown(key) === false}
      onPress={() => {
        answer(key, false);
      }}
    />,
    <Chip
      key="yes"
      testID={ids.yes}
      role="radio"
      label={t('care.sheet.yes')}
      selected={shown(key) === true}
      onPress={() => {
        answer(key, true);
      }}
    />,
  ];

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('care.sheet.title')}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.sheet.form.intro')}</Text>
      <Question label={t('moment.day')}>
        {offered.map((day, back) => (
          <Chip
            key={day}
            testID={back === 0 ? 'sheet-day-today' : back === 1 ? 'sheet-day-yesterday' : `sheet-day-${String(back)}`}
            role="radio"
            label={back === 0 ? t('moment.day.today') : back === 1 ? t('moment.day.yesterday') : formatDay(day, locale)}
            selected={localDate === day}
            onPress={() => {
              // Each day has its own answers: what was tapped for another day is not carried over.
              setDate(day);
              setChanges(NONE);
              setProblem(null);
            }}
          />
        ))}
      </Question>
      <Question label={t('care.sheet.q.sleep')}>{chips(settings.sheet.sleep, (key) => ({ testID: `sheet-sleep-${key}` }), 'sleep')}</Question>
      <Question label={t('care.sheet.q.ate')}>{chips(settings.sheet.intake, (key) => ({ testID: `sheet-ate-${key}` }), 'ate')}</Question>
      <Question label={t('care.sheet.q.drank')}>{chips(settings.sheet.intake, (key) => ({ testID: `sheet-drank-${key}` }), 'drank')}</Question>
      <Question label={t('care.sheet.q.pain')}>{yesNo('pain', { yes: 'sheet-pain-yes', no: 'sheet-pain-no' })}</Question>
      <Question label={t('care.sheet.q.fell')}>{yesNo('fell', { yes: 'sheet-fell-yes', no: 'sheet-fell-no' })}</Question>
      {shown('fell') === true ? <Question label={t('care.sheet.q.head')}>{yesNo('hitHead', { yes: 'sheet-head-yes', no: 'sheet-head-no' })}</Question> : null}
      {problem === null ? null : <Notice {...(problem === 'closed' ? { testID: 'sheet-closed' } : {})} tone="danger" title={t(PROBLEM_KEY.get(problem) ?? 'moment.error')} />}
      <Button
        testID="sheet-save"
        label={t('common.save')}
        disabled={!ready}
        loading={saving}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void save();
        }}
      />
      {existing === undefined ? null : (
        <RemoveAsk
          key={localDate}
          question={t('care.sheet.remove.confirm')}
          control={{
            testID: 'sheet-remove',
            confirmTestID: 'sheet-remove-confirm',
            onRemove: async (): Promise<boolean> => {
              const result = await removeSharedCareDay(grantId, localDate);
              if (!result.ok) return false;
              // Removed, or already gone: either way the record is read again.
              onDone(true);
              return true;
            },
          }}
        />
      )}
      <Button
        variant="secondary"
        label={t('common.cancel')}
        disabled={saving}
        onPress={() => {
          onDone(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  question: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  label: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
