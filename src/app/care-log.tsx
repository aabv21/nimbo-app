// The person's care record: the way to its summary, the daily sheets, what was noted for each medicine and the difficult
// moments, each with a delete. Read online; offline it shows the copy on this phone with deletes off.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { removeCareDay, removeCareDose } from '../care/careDailyRepository';
import type { OwnCareDose } from '../care/careDailyRepository';
import { writeCareLogSeen } from '../care/careLogRepository';
import { DayRow } from '../care/DayRow';
import { DoseRows } from '../care/DoseRow';
import { MomentRow } from '../care/MomentRow';
import { PatternBlock } from '../care/PatternBlock';
import { useCareLog } from '../care/useCareLog';
import { useCareMedications } from '../care/useCareMedications';
import type { CareLogSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { removeMoment } from '../contacts/contactsRepository';
import { useMinuteClock } from '../crisis/useMinuteClock';
import { useI18n } from '../i18n';
import { localDate } from '../lib/localDate';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export default function CareLog(): React.JSX.Element | null {
  const { userId } = useAuth();
  const settings = useModule('carelog');
  // Registered only for a signed-in account that follows the care record; this keeps the types honest.
  if (userId === null || settings === null) return null;
  return <Log key={userId} userId={userId} settings={settings} />;
}

function Log({ userId, settings }: { userId: string; settings: CareLogSettings }): React.JSX.Element {
  const { t, tp } = useI18n();
  const { color } = useTheme();
  const today = localDate(useMinuteClock());
  const { moments, days, live, readError: logError, refresh: refreshLog } = useCareLog(userId, today, settings.windowDays);
  const list = useCareMedications(userId, today, settings.windowDays);
  const readError = logError ?? list.readError;
  const refresh = (): void => {
    refreshLog();
    list.refresh();
  };

  // Looking at a live list is what "since you last looked" on Today counts from.
  useEffect(() => {
    const newest = (moments ?? []).reduce<string | null>((latest, moment) => (latest === null || moment.createdAt > latest ? moment.createdAt : latest), null);
    if (live && newest !== null) writeCareLogSeen(userId, newest);
  }, [live, moments, userId]);

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="care-log-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('care.record.title')}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.record.intro')}</Text>
      {readError === undefined ? null : moments === null ? (
        <Notice tone="danger" title={t('care.log.error')} action={{ label: t('common.retry'), onPress: refresh }} />
      ) : (
        <Notice tone="info" title={t('care.log.offline')} announce={false} />
      )}
      {moments === null ? null : (
        <Button
          testID="care-summary-open"
          variant="secondary"
          label={t('care.summary.open')}
          onPress={() => {
            router.push('/care-summary');
          }}
        />
      )}
      {days === null ? null : (
        <>
          <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
            {t('care.sheet.title')}
          </Text>
          {days.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('care.sheet.none')}</Text> : null}
          {days.map((day) => (
            <DayRow
              key={day.localDate}
              testID="care-log-day"
              day={day}
              author={day.authorLabel}
              settings={settings}
              {...(live
                ? {
                    remove: {
                      testID: 'care-log-day-remove',
                      confirmTestID: 'care-log-day-remove-confirm',
                      onRemove: async (): Promise<boolean> => {
                        const result = await removeCareDay(day.localDate);
                        // Removed, or already gone since this list was read: either way it is read again.
                        if (!result.ok) return false;
                        refresh();
                        return true;
                      },
                    },
                  }
                : {})}
            />
          ))}
        </>
      )}
      {list.medications === null || list.doses === null ? null : (
        <>
          <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
            {t('care.med.title')}
          </Text>
          <Button
            testID="care-meds-open"
            variant="secondary"
            label={t('care.med.list.open')}
            onPress={() => {
              router.push('/care-medications');
            }}
          />
          {list.doses.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('care.med.dose.none')}</Text> : null}
          <DoseRows<OwnCareDose>
            testID="care-log-dose"
            doses={list.doses}
            medications={list.medications}
            settings={settings}
            author={(dose) => dose.authorLabel}
            {...(list.live
              ? {
                  remove: (dose) => ({
                    testID: 'care-log-dose-remove',
                    confirmTestID: 'care-log-dose-remove-confirm',
                    onRemove: async (): Promise<boolean> => {
                      const result = await removeCareDose({ medicationId: dose.medicationId, localDate: dose.localDate, dayPart: dose.dayPart });
                      // Removed, or already gone since this list was read: either way it is read again.
                      if (!result.ok) return false;
                      list.refresh();
                      return true;
                    },
                  }),
                }
              : {})}
          />
        </>
      )}
      {moments === null ? null : (
        <>
          <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
            {t('care.log.title')}
          </Text>
          <Text testID="care-log-count" style={[styles.body, { color: color.text }]}>
            {moments.length === 0 ? t('care.log.count.none') : tp('care.log.count', moments.length)}
          </Text>
          {moments.length === 0 ? null : <PatternBlock moments={moments} settings={settings} own testID="care-log-pattern" />}
          {moments.map((moment) => (
            <MomentRow
              key={moment.id}
              testID="care-log-moment"
              moment={moment}
              author={moment.authorLabel}
              settings={settings}
              {...(live
                ? {
                    remove: {
                      testID: 'care-log-remove',
                      confirmTestID: 'care-log-remove-confirm',
                      onRemove: async (): Promise<boolean> => {
                        const result = await removeMoment(moment.id);
                        if (!result.ok) return false;
                        refresh();
                        return true;
                      },
                    },
                  }
                : {})}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24, marginTop: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20, marginBottom: space[1] },
});
