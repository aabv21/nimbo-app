// Noting, in a record someone shares, whether each medicine on the list was given: one answer per medicine, day and part
// of the day, saved by the tap. A record of what happened: it shows no schedule and says nothing about what to give.
// Kept in this component's state only: nothing is queued or stored.
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { careLabel } from '../care/PatternBlock';
import { Chip } from '../checkin/Chip';
import type { CareLogSettings } from '../condition';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { logCareDose, removeSharedCareDose } from './contactsRepository';
import { formatDay } from './format';
import type { SharedCareDose, SharedCareMedication } from './sharedRecord';

const DAY_MS = 86_400_000;

type Problem = 'refused' | 'limit' | 'closed' | 'offline' | 'error';
const PROBLEM_KEY: ReadonlyMap<Problem, MessageKey> = new Map([
  ['refused', 'care.med.refused'],
  ['limit', 'care.sheet.limit'],
  ['closed', 'care.med.closed'],
  ['offline', 'care.med.offline'],
  ['error', 'care.med.error'],
]);

/** An answer tapped and not yet read back: shown as chosen while it is on its way, and until the record is read again. */
interface Tapped {
  status: string;
  /** The answers the record had when it was tapped: once they are read again, the record's own answer shows. */
  over: readonly SharedCareDose[];
}
const NO_TAPS: ReadonlyMap<string, Tapped> = new Map();
const NO_SLOTS: ReadonlySet<string> = new Set();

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

export function DayMedications({
  grantId,
  today,
  medications,
  doses,
  settings,
  onChanged,
  onOpenList,
  onDone,
}: {
  grantId: string;
  /** The owner's calendar day, from their record: "Today" is theirs, not this phone's. */
  today: string;
  medications: readonly SharedCareMedication[];
  /** The answers the record has: each row shows the chosen day's. */
  doses: readonly SharedCareDose[];
  settings: CareLogSettings;
  /** An answer was saved or removed, or the record changed under the form: it is read again. */
  onChanged: () => void;
  onOpenList: () => void;
  onDone: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  // The chosen day is a date, not a place in the row: when the owner's day turns and the record is read again, a tap
  // still goes to the day that was chosen.
  const [date, setDate] = useState(today);
  const [picked, setPicked] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The entry whose chosen answer was tapped: taking an answer back asks first. */
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tapped, setTapped] = useState<ReadonlyMap<string, Tapped>>(NO_TAPS);
  /** The medicine, day and part each call in flight is for, for what is drawn. */
  const [flying, setFlying] = useState<ReadonlySet<string>>(NO_SLOTS);
  // State updates land after the tap that set them: this stops a second tap for the same answer sent before the first
  // re-render. One medicine's answer on its way does not hold back a tap for another.
  const sending = useRef(new Set<string>());

  const offered = Array.from({ length: settings.sheet.editDays }, (_, back) => daysBefore(today, back));
  const open = offered.includes(date);
  const localDate = open ? date : today;
  // A chosen day the owner's calendar has left behind is not swapped for another: the part is asked again, so no tap
  // goes to a day the writer did not pick.
  const part = open ? picked : null;
  const ofDay = doses.filter((dose) => dose.localDate === localDate);
  const parts = settings.dayParts.map((item) => item.key);
  const slotOf = (medicationId: string): string => `${medicationId}:${localDate}:${part ?? ''}`;
  const chosen = (medicationId: string): string | null => {
    if (part === null) return null;
    const slot = slotOf(medicationId);
    const tap = tapped.get(slot);
    if (tap !== undefined && (flying.has(slot) || tap.over === doses)) return tap.status;
    return ofDay.find((dose) => dose.medicationId === medicationId && dose.dayPart === part)?.status ?? null;
  };
  const land = (slot: string, keep: boolean): void => {
    sending.current.delete(slot);
    setFlying((current) => new Set([...current].filter((other) => other !== slot)));
    if (!keep) setTapped((current) => new Map([...current].filter(([other]) => other !== slot)));
  };

  const note = async (medicationId: string, status: string): Promise<void> => {
    const slot = slotOf(medicationId);
    if (part === null || sending.current.has(slot)) return;
    sending.current.add(slot);
    setFlying((current) => new Set(current).add(slot));
    setTapped((current) => new Map(current).set(slot, { status, over: doses }));
    setProblem(null);
    setAsking(null);
    let saved = false;
    try {
      const result = await logCareDose(grantId, { medicationId, localDate, dayPart: part, status });
      saved = result.ok && result.value === 'saved';
      if (!result.ok) {
        setProblem(result.kind === 'network' ? 'offline' : 'error');
        // An answer the server would not take can come from rows that show what the record no longer holds.
        if (result.kind !== 'network') onChanged();
      } else {
        if (result.value !== 'saved') setProblem(result.value);
        // Closed: the day passed, or the entry was retired or deleted meanwhile. The next read takes its row away.
        if (result.value === 'saved' || result.value === 'closed') onChanged();
      }
    } finally {
      // Saved: the mark stays until the record is read again. Anything else takes it back.
      land(slot, saved);
    }
  };

  const takeBack = async (medicationId: string): Promise<void> => {
    const slot = slotOf(medicationId);
    if (part === null || sending.current.has(slot)) return;
    sending.current.add(slot);
    setBusy(true);
    setProblem(null);
    try {
      const result = await removeSharedCareDose(grantId, { medicationId, localDate, dayPart: part });
      if (!result.ok) setProblem(result.kind === 'network' ? 'offline' : 'error');
      else {
        // Removed, or already gone: either way the record is read again.
        setAsking(null);
        onChanged();
      }
    } finally {
      land(slot, false);
      setBusy(false);
    }
  };

  const pick = (change: () => void): void => {
    change();
    setAsking(null);
    setProblem(null);
  };
  const listed = medications.filter((entry) => entry.retiredOn === null);

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('care.med.title')}
      </Text>
      <Question label={t('moment.day')}>
        {offered.map((day, back) => (
          <Chip
            key={day}
            testID={back === 0 ? 'med-day-today' : `med-day-${String(back)}`}
            role="radio"
            label={back === 0 ? t('moment.day.today') : back === 1 ? t('moment.day.yesterday') : formatDay(day, locale)}
            selected={localDate === day}
            onPress={() => {
              pick(() => {
                setDate(day);
              });
            }}
          />
        ))}
      </Question>
      <Question label={t('care.med.q.part')}>
        {settings.dayParts.flatMap((item) => {
          const label = careLabel(settings.dayParts, item.key, t);
          return label === null
            ? []
            : [
                <Chip
                  key={item.key}
                  testID={`med-part-${item.key}`}
                  role="radio"
                  label={label}
                  selected={part === item.key}
                  onPress={() => {
                    pick(() => {
                      if (!open) setDate(today);
                      setPicked(item.key);
                    });
                  }}
                />,
              ];
        })}
      </Question>
      {listed.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('care.med.list.none')}</Text> : null}
      {listed.map((entry) => {
        const noted = ofDay
          .filter((dose) => dose.medicationId === entry.id)
          .sort((a, b) => parts.indexOf(a.dayPart) - parts.indexOf(b.dayPart))
          .map((dose) => `${careLabel(settings.dayParts, dose.dayPart, t) ?? ''}, ${careLabel(settings.medications.doseStatus, dose.status, t) ?? ''}`.toLocaleLowerCase(locale));
        return (
          <View key={entry.id} testID="med-row" style={styles.question}>
            <Text style={[styles.label, { color: color.text }]}>{entry.doseText === null ? entry.name : `${entry.name} · ${entry.doseText}`}</Text>
            {part === null ? null : (
              <View style={styles.chips}>
                {settings.medications.doseStatus.flatMap((item) => {
                  const label = careLabel(settings.medications.doseStatus, item.key, t);
                  return label === null
                    ? []
                    : [
                        <Chip
                          key={item.key}
                          testID={`med-dose-${item.key}`}
                          role="radio"
                          label={label}
                          spoken={`${entry.name}, ${label}`}
                          selected={chosen(entry.id) === item.key}
                          onPress={() => {
                            // A tap on the chosen answer takes it back, after asking.
                            if (chosen(entry.id) === item.key) setAsking(entry.id);
                            else void note(entry.id, item.key);
                          }}
                        />,
                      ];
                })}
              </View>
            )}
            {noted.length === 0 ? null : (
              <Text testID="med-noted" style={[styles.sub, { color: color.textMuted }]}>
                {t('care.med.noted', { list: noted.join(' · ') })}
              </Text>
            )}
            {asking !== entry.id ? null : (
              <>
                <Text style={[styles.body, { color: color.text }]}>{t('care.med.dose.remove.confirm')}</Text>
                <Button
                  testID="med-dose-remove-confirm"
                  variant="danger"
                  label={t('care.log.remove')}
                  loading={busy}
                  loadingLabel={t('common.saving')}
                  onPress={() => {
                    void takeBack(entry.id);
                  }}
                />
                <Button
                  variant="secondary"
                  label={t('common.cancel')}
                  disabled={busy}
                  onPress={() => {
                    setAsking(null);
                  }}
                />
              </>
            )}
          </View>
        );
      })}
      {problem === null ? null : <Notice {...(problem === 'closed' ? { testID: 'med-closed' } : {})} tone="danger" title={t(PROBLEM_KEY.get(problem) ?? 'moment.error')} />}
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.med.fixed')}</Text>
      <Button testID="med-list-open" variant="secondary" label={t('care.med.list.edit')} onPress={onOpenList} />
      <Button testID="med-day-close" variant="secondary" label={t('common.close')} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  question: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  label: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
