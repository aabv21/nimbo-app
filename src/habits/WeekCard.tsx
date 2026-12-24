// The habits week: a strip of seven days that opens each one, the total against the weekly amount, and the days counted.
// Facts only: no streak, no score, and a week under the amount reads as a number.
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import type { HabitSettings } from '../condition';
import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { showUrgentInfo } from '../redflags/urgentCare';
import { ChoiceGroup } from '../ui/ChoiceGroup';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import type { HabitWeeks, WeekSummary } from './week';

interface WeekCardProps {
  weeks: HabitWeeks;
  settings: HabitSettings;
  /** The day open in the entry above. */
  selected: string;
  onPickDay: (localDate: string) => void;
}

type Shown = 'this' | 'last';

/** A week's minutes as the card writes them: a floor when a day was "that or more". */
function minutesText(week: WeekSummary): string {
  return week.atLeast ? `${String(week.minutes)}+` : String(week.minutes);
}

function LinkRow({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }): React.JSX.Element {
  const { color } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[styles.row, { borderColor: color.border }]}>
      <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{label}</Text>
      <ChevronRight size={20} color={color.textMuted} />
    </Pressable>
  );
}

export function WeekCard({ weeks, settings, selected, onPickDay }: WeekCardProps): React.JSX.Element {
  const { t, tp, locale } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  // The week before can be opened to log or correct a day; older weeks are totals only.
  const [shown, setShown] = useState<Shown>('this');
  const week = shown === 'this' ? weeks.current : (weeks.past[0] ?? weeks.current);
  const formats = useMemo(
    () => ({
      narrow: new Intl.DateTimeFormat(locale, { weekday: 'narrow' }),
      long: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }),
    }),
    [locale],
  );
  const counts = [
    tp('habits.week.social', week.social),
    tp('habits.week.mental', week.mental),
    ...(week.alcohol > 0 ? [tp('habits.week.alcohol', week.alcohol)] : []),
    // Tobacco is named only once a week shown has it, so someone who never smokes never reads about it.
    ...(weeks.anySmoked ? [tp('habits.week.smoked', week.smoked)] : []),
  ];
  const past = weeks.past.map((earlier) => (earlier.answered === 0 ? t('habits.week.past.none') : minutesText(earlier)));

  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('habits.week.title')}
      </Text>
      <ChoiceGroup
        label={t('habits.week.title')}
        layout="segmented"
        value={shown}
        choices={[
          { value: 'this', label: t('habits.week.this'), testID: 'habits-week-this' },
          { value: 'last', label: t('habits.week.last'), testID: 'habits-week-last' },
        ]}
        onChange={setShown}
      />
      <View style={styles.strip}>
        {week.days.map((day, index) => {
          const date = new Date(`${day.localDate}T12:00:00`);
          const name = formats.long.format(date);
          const label = day.future
            ? t('habits.week.day.future', { day: name })
            : day.minutes === null
              ? t('habits.week.day.none', { day: name })
              : t('habits.week.day.minutes', { day: name, n: day.minutes });
          const open = day.localDate === selected;
          return (
            <Pressable
              key={day.localDate}
              testID={`habits-week-day-${String(index)}`}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: day.future, selected: open }}
              disabled={day.future}
              onPress={() => {
                onPickDay(day.localDate);
                AccessibilityInfo.announceForAccessibility(t('habits.title.day', { day: name }));
              }}
              style={[styles.day, { borderColor: open ? color.accent : color.border, backgroundColor: color.surface }]}
            >
              <Text style={[styles.dayName, { color: color.textMuted }]}>{formats.narrow.format(date)}</Text>
              <Text style={[styles.dayValue, { color: day.future ? color.textMuted : color.text }]}>
                {day.future ? '·' : day.minutes === null ? '—' : String(day.minutes)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {week.answered === 0 ? (
        <Text testID="habits-week-total" style={[styles.body, { color: color.text }]}>
          {t('habits.week.empty')}
        </Text>
      ) : (
        <>
          <Text testID="habits-week-total" style={[styles.total, { color: color.text }]}>
            {t(week.atLeast ? 'habits.week.total.atLeast' : 'habits.week.total', { minutes: week.minutes, goal: settings.weeklyMinutes })}
          </Text>
          <Text style={[styles.body, { color: color.text }]}>{counts.join(' · ')}</Text>
        </>
      )}
      <Text style={[styles.small, { color: color.textMuted }]}>{t('habits.week.past', { list: past.join(' · ') })}</Text>
      <Text style={[styles.small, { color: color.textMuted }]}>
        {t('habits.week.guideline', { moderate: settings.weeklyMinutes, vigorous: settings.weeklyMinutes / settings.vigorousFactor })}
      </Text>
      <View>
        <LinkRow
          testID="habits-evidence"
          label={t('habits.link.evidence')}
          onPress={() => {
            once(() => {
              router.push('/evidence');
            });
          }}
        />
        <LinkRow
          testID="habits-urgent"
          label={t('habits.link.urgent')}
          onPress={() => {
            once(showUrgentInfo);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 21 },
  total: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  // Seven cells: a 2 pt gap keeps each at least 44 pt wide on a 360 pt screen.
  strip: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minHeight: controlHeight, alignItems: 'center', justifyContent: 'center', paddingVertical: space[1], borderRadius: radius.card, borderWidth: 1 },
  dayName: { fontFamily: fonts.body, fontSize: type.caption, lineHeight: 18 },
  dayValue: { fontFamily: fonts.bodySemiBold, fontSize: type.label, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderBottomWidth: 1 },
  rowLabel: { flex: 1 },
});
