// The care log: the difficult moments the user's trusted contacts wrote in their record, what repeats in them, and a
// delete on each. Read online; offline it shows the copy on this phone with deletes off.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { writeCareLogSeen } from '../care/careLogRepository';
import { MomentRow } from '../care/MomentRow';
import { PatternBlock } from '../care/PatternBlock';
import { useCareLog } from '../care/useCareLog';
import type { CareLogSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { removeMoment } from '../contacts/contactsRepository';
import { useMinuteClock } from '../crisis/useMinuteClock';
import { useI18n } from '../i18n';
import { localDate } from '../lib/localDate';
import { BackButton } from '../ui/BackButton';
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
  const { moments, live, readError, refresh } = useCareLog(userId, today, settings.windowDays);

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
        {t('care.log.title')}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.log.intro')}</Text>
      {readError === undefined ? null : moments === null ? (
        <Notice tone="danger" title={t('care.log.error')} action={{ label: t('common.retry'), onPress: refresh }} />
      ) : (
        <Notice tone="info" title={t('care.log.offline')} announce={false} />
      )}
      {moments === null ? null : (
        <>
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
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20, marginBottom: space[1] },
});
