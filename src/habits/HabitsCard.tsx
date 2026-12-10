// The day's habits entry: minutes moved, then what else the day had. One Save, on the phone first.
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import { Question } from '../checkin/CheckinCard';
import { Chip } from '../checkin/Chip';
import type { HabitSettings } from '../condition';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { controlHeight, fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { saveHabitDay, useHabitDays } from './habitStore';
import type { HabitFields } from './habitStore';

type Mark = 'social' | 'mental' | 'alcohol' | 'smoked';
const MARKS: readonly Mark[] = ['social', 'mental', 'alcohol', 'smoked'];

interface HabitsCardProps {
  userId: string;
  /** The device's calendar day. */
  today: string;
  /** The day being logged or corrected: `today`, or one picked on the week card. */
  localDate: string;
  settings: HabitSettings;
  /** False where another followed module already asks about alcohol, so it is asked in one place. */
  askAlcohol: boolean;
  onBackToToday: () => void;
}

export function HabitsCard({ userId, today, localDate, settings, askAlcohol, onBackToToday }: HabitsCardProps): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const stored = useHabitDays(userId, localDate, localDate)[0] ?? null;
  // Only what the person changed in this visit: a save sends those keys, so a value that arrived from another phone stays.
  const [edits, setEdits] = useState<HabitFields>({});
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);

  const other = localDate !== today;
  const dayName = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }).format(new Date(`${localDate}T12:00:00`)),
    [locale, localDate],
  );
  const minutes = edits.activityMinutes ?? stored?.activityMinutes ?? null;
  const vigorous = edits.vigorous ?? stored?.vigorous ?? false;
  const top = Math.max(...settings.minuteChoices);
  const marks = MARKS.filter((mark) => mark !== 'alcohol' || askAlcohol);

  const change = (fields: HabitFields): void => {
    setEdits((current) => ({ ...current, ...fields }));
    setSaved(false);
    setFailed(false);
  };

  const save = (): void => {
    try {
      // Only the keys changed: a new row starts at none on both sides, and one that exists on another phone keeps its values.
      saveHabitDay(userId, localDate, edits);
    } catch {
      // The local store refused the write: nothing was queued, and the answers stay for another try.
      setFailed(true);
      return;
    }
    setEdits({});
    setSaved(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(t('habits.saved'));
  };

  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {other ? t('habits.title.day', { day: dayName }) : t('habits.title')}
      </Text>
      {other ? (
        <Pressable testID="habits-back-today" accessibilityRole="button" onPress={onBackToToday} style={styles.link}>
          <Text style={[styles.linkLabel, { color: color.accentText }]}>{t('habits.back_today')}</Text>
        </Pressable>
      ) : null}
      <Question
        label={t('habits.minutes.label')}
        choices={settings.minuteChoices.map((value) => ({
          value: String(value),
          testID: `habits-minutes-${String(value)}`,
          label: value === 0 ? t('habits.minutes.none') : t(value === top ? 'habits.minutes.top' : 'habits.minutes.n', { n: value }),
        }))}
        value={minutes === null ? null : String(Math.min(minutes, top))}
        onChange={(value) => {
          change({ activityMinutes: Number(value) });
        }}
      />
      <View style={styles.chips}>
        <Chip
          role="checkbox"
          label={t('habits.vigorous')}
          selected={vigorous}
          onPress={() => {
            change({ vigorous: !vigorous });
          }}
        />
      </View>
      <Text style={[styles.small, { color: color.textMuted }]}>{t('habits.hint')}</Text>

      <Text style={[styles.strong, { color: color.text }]}>{t(other ? 'habits.also.day' : 'habits.also')}</Text>
      <View style={styles.chips}>
        {marks.map((mark) => {
          const on = edits[mark] ?? stored?.[mark] ?? false;
          return (
            <Chip
              key={mark}
              role="checkbox"
              label={t(`habits.${mark}` satisfies MessageKey)}
              selected={on}
              onPress={() => {
                change({ [mark]: !on });
              }}
            />
          );
        })}
      </View>
      {failed ? <Notice tone="danger" title={t('habits.error')} /> : null}
      {saved ? (
        <Text testID="habits-saved" style={[styles.small, { color: color.textMuted }]}>
          {t('habits.saved')}
        </Text>
      ) : null}
      <Button testID="habits-save" variant="secondary" label={t('common.save')} onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  small: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 21 },
  strong: { fontFamily: fonts.bodySemiBold, fontSize: type.body, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
  link: { minHeight: controlHeight, alignSelf: 'flex-start', justifyContent: 'center' },
  linkLabel: { fontFamily: fonts.bodySemiBold, fontSize: type.label, lineHeight: 20 },
});
