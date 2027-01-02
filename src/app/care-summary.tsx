// The person's own care summary: the counts of the last days from what their care record holds, for a visit, and the
// same page as a PDF they send where they choose. Read online; offline it shows the copy on this phone, with no file.
import { getLocales } from 'expo-localization';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { removeSummaries } from '../account/deviceFiles';
import { useAuth } from '../auth/AuthProvider';
import { currentUserId } from '../auth/currentUser';
import { careSummary } from '../care';
import { shareSummary } from '../care/summaryFile';
import { summaryHtml } from '../care/summaryHtml';
import { SummaryPage } from '../care/SummaryPage';
import { useCareLog } from '../care/useCareLog';
import { useCareMedications } from '../care/useCareMedications';
import type { CareLogSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { useMinuteClock } from '../crisis/useMinuteClock';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { localDate } from '../lib/localDate';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export default function CareSummaryRoute(): React.JSX.Element | null {
  const { userId } = useAuth();
  const settings = useModule('carelog');
  // Registered only for a signed-in account that follows the care record; this keeps the types honest.
  if (userId === null || settings === null) return null;
  return <Summary key={userId} userId={userId} settings={settings} />;
}

function Summary({ userId, settings }: { userId: string; settings: CareLogSettings }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const today = localDate(useMinuteClock());
  const log = useCareLog(userId, today, settings.windowDays);
  const list = useCareMedications(userId, today, settings.windowDays);
  const { moments, days, readError: logError, refresh: refreshLog } = log;
  const { medications, doses, readError: listError, refresh: refreshList } = list;
  // A file is made only from reads that just succeeded: one made from the copy, or from the read before the app came
  // back, would show the days since as not written, under today's date.
  const live = log.live && list.live && !log.reading && !list.reading;
  const sharing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [shareError, setShareError] = useState<MessageKey>();
  const [period, setPeriod] = useState(settings.summary.periods[0] ?? settings.windowDays);
  const readError = logError ?? listError;
  const summary = useMemo(
    () => (moments === null || days === null || medications === null || doses === null ? null : careSummary({ moments, days, medications, doses }, settings, { today, days: period })),
    [moments, days, medications, doses, settings, today, period],
  );

  // The file of an earlier visit has been sent where it was going.
  useEffect(() => {
    try {
      removeSummaries();
    } catch {
      // The cache directory is the OS's to purge; the next file or sign-out removes it.
    }
  }, []);

  const share = (): void => {
    if (summary === null || !live || sharing.current) return;
    sharing.current = true;
    setBusy(true);
    setShareError(undefined);
    void shareSummary(summaryHtml(summary, settings, t, locale), summary.to, getLocales()[0].regionCode ?? null, t('care.summary.title')).then((outcome) => {
      sharing.current = false;
      // Signed out or deleted meanwhile: the cleanup ran before this file was there.
      if (currentUserId() !== userId) {
        try {
          removeSummaries();
        } catch {
          // As above.
        }
        return;
      }
      setBusy(false);
      if (outcome !== 'shared') setShareError(outcome === 'unavailable' ? 'care.summary.share.unavailable' : 'care.summary.share.failed');
    });
  };

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="care-summary-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      {readError === undefined ? null : summary === null ? (
        <Notice
          tone="danger"
          title={t('care.log.error')}
          action={{
            label: t('common.retry'),
            onPress: () => {
              refreshLog();
              refreshList();
            },
          }}
        />
      ) : (
        <Notice tone="info" title={t('care.log.offline')} announce={false} />
      )}
      {summary === null ? null : <SummaryPage testID="care-summary" summary={summary} settings={settings} title={t('care.summary.title')} onPeriod={setPeriod} />}
      {summary === null || summary.empty ? null : (
        <>
          <Button testID="summary-share" label={t('care.summary.share')} disabled={!live} loading={busy} loadingLabel={t('care.summary.share.busy')} onPress={share} />
          {live ? (
            <Text style={[styles.small, { color: color.textMuted }]}>{t('care.summary.share.note')}</Text>
          ) : readError === undefined ? null : (
            <Text testID="summary-offline" style={[styles.small, { color: color.textMuted }]}>
              {t('care.summary.share.offline')}
            </Text>
          )}
          {shareError === undefined ? null : <Notice tone="danger" title={t(shareError)} />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  small: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
