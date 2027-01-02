// The sections of a shared record, each shown only when what the owner follows declares its module. They read the pack
// `SharedProvider` puts in view, which is the owner's and not the viewer's.
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DayRow } from '../care/DayRow';
import { DoseRows } from '../care/DoseRow';
import { MedicationList } from '../care/MedicationList';
import { MomentRow } from '../care/MomentRow';
import { PatternBlock } from '../care/PatternBlock';
import { useModule } from '../condition/ConditionProvider';
import { weekOf } from '../habits/week';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { formatDuration } from '../i18n/format';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { removeMoment } from './contactsRepository';
import { formatDay } from './format';
import type { SharedRecord } from './sharedRecord';

function Section({ title, empty, children }: { title: string; empty: string | null; children: React.ReactNode }): React.JSX.Element {
  const { color } = useTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {title}
      </Text>
      {empty === null ? children : <Text style={[styles.body, { color: color.textMuted }]}>{empty}</Text>}
    </View>
  );
}

/** `onChanged` runs after the reader removed a moment of their own, so the record is read again. */
export function SharedSections({ record, onChanged }: { record: SharedRecord; onChanged: () => void }): React.JSX.Element {
  const { t, tp, locale } = useI18n();
  const { color } = useTheme();
  const episodes = useModule('episodes') === null ? null : record.episodes;
  const medications = useModule('cabinet') === null ? null : record.medications;
  const checkins = useModule('checkin') === null ? null : record.checkins;
  const habitSettings = useModule('habits');
  const habitDays = habitSettings === null ? null : record.habitDays;
  const careSettings = useModule('carelog');
  const moments = careSettings === null ? null : record.moments;
  const careDays = careSettings === null ? null : record.careDays;
  const careMedications = careSettings === null ? null : record.careMedications;
  const careDoses = careSettings === null ? null : record.careDoses;
  // Alcohol and tobacco are not shared, so the week counts neither.
  const week = useMemo(
    () => (habitSettings === null || habitDays === null ? null : weekOf(habitDays.map((day) => ({ ...day, alcohol: false, smoked: false })), record.today, habitSettings).current),
    [habitSettings, habitDays, record.today],
  );
  const body = [styles.body, { color: color.text }];

  if (episodes === null && medications === null && checkins === null && week === null && moments === null) {
    return <Text style={[styles.body, { color: color.textMuted }]}>{t('shared.nothing')}</Text>;
  }

  return (
    <>
      {episodes === null ? null : (
        <Section title={t('shared.episodes.title')} empty={episodes.length === 0 ? t('shared.episodes.none') : null}>
          {episodes.map((episode, index) => {
            const duration = episode.minutes === null ? t('shared.episodes.open') : formatDuration(episode.minutes);
            // The owner's calendar day, as the server counted it: the viewer's own time zone never moves it.
            const date = formatDay(episode.localDate, locale);
            return (
              // Two attacks can share a day; the list never reorders, so its place is a stable key.
              <Text key={`${String(index)}-${episode.localDate}`} style={body}>
                {episode.intensity === null
                  ? t('shared.episodes.row.no_intensity', { date, duration })
                  : t('shared.episodes.row', { date, duration, intensity: episode.intensity })}
              </Text>
            );
          })}
        </Section>
      )}
      {medications === null ? null : (
        <Section title={t('shared.medications.title')} empty={medications.length === 0 ? t('shared.medications.none') : null}>
          {medications.map((medication, index) => (
            // A name can repeat; the list never reorders, so its place is a stable key.
            <Text key={`${String(index)}-${medication.name}`} style={body}>
              {`${medication.name} · ${tp('shared.medications.days', medication.doseDaysThisMonth)}`}
            </Text>
          ))}
        </Section>
      )}
      {checkins === null ? null : (
        <Section title={t('shared.checkins.title')} empty={checkins.length === 0 ? t('shared.checkins.none') : null}>
          {checkins.map((checkin) => (
            <Text key={checkin.localDate} style={body}>
              {t('shared.checkins.row', {
                date: formatDay(checkin.localDate, locale),
                sleep: checkin.sleepBand === null ? t('shared.checkins.unanswered') : t(`checkin.sleep.${checkin.sleepBand}` satisfies MessageKey),
                stress: checkin.stress === null ? t('shared.checkins.unanswered') : t(`checkin.stress.${checkin.stress}` satisfies MessageKey),
              })}
            </Text>
          ))}
        </Section>
      )}
      {week === null || habitSettings === null ? null : (
        <Section title={t('shared.habits.title')} empty={week.answered === 0 ? t('habits.week.empty') : null}>
          <Text testID="shared-habits-total" style={body}>
            {t(week.atLeast ? 'habits.week.total.atLeast' : 'habits.week.total', { minutes: week.minutes, goal: habitSettings.weeklyMinutes })}
          </Text>
          <Text style={body}>{[tp('habits.week.social', week.social), tp('habits.week.mental', week.mental)].join(' · ')}</Text>
        </Section>
      )}
      {careSettings === null || careDays === null ? null : (
        <Section title={t('care.sheet.title')} empty={careDays.length === 0 ? t('care.sheet.none') : null}>
          {/* Who saved a sheet is the owner's to see: a contact reads the answers alone. */}
          {careDays.map((day) => (
            <DayRow key={day.localDate} testID="shared-day" day={day} settings={careSettings} />
          ))}
        </Section>
      )}
      {careSettings === null || careMedications === null || careDoses === null ? null : (
        <Section title={t('care.med.title')} empty={null}>
          {/* The list as it is and each answer: who saved either is the owner's to see. Changing them is the care area's. */}
          <MedicationList testID="shared-medications" medications={careMedications} settings={careSettings} today={record.today} />
          {careDoses.length === 0 ? <Text style={[styles.body, { color: color.textMuted }]}>{t('care.med.dose.none')}</Text> : null}
          <DoseRows testID="shared-dose" doses={careDoses} medications={careMedications} settings={careSettings} />
        </Section>
      )}
      {careSettings === null || moments === null ? null : (
        <Section title={t('shared.moments.title')} empty={moments.length === 0 ? t('shared.moments.none') : null}>
          <PatternBlock moments={moments} settings={careSettings} own={false} testID="shared-pattern" />
          {moments.map((moment) => (
            <MomentRow
              key={moment.id}
              testID="shared-moment"
              moment={moment}
              // A contact never learns who the other contacts are.
              author={t(moment.mine ? 'care.moment.author.you' : 'care.moment.author.other')}
              settings={careSettings}
              {...(moment.mine
                ? {
                    remove: {
                      testID: 'shared-moment-remove',
                      confirmTestID: 'shared-moment-remove-confirm',
                      onRemove: async (): Promise<boolean> => {
                        const result = await removeMoment(moment.id);
                        if (!result.ok) return false;
                        onChanged();
                        return true;
                      },
                    },
                  }
                : {})}
            />
          ))}
        </Section>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[1] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
});
