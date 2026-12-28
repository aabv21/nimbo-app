// The person's own medication list in their care record: what is on it and what was retired. They and the contacts who
// can write keep it. Read online; offline it shows the copy on this phone with every control off. The person's changes
// are online calls: the record lives on the server and several people write in it.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { removeCareMedication, saveCareMedication } from '../care/careDailyRepository';
import { MedicationList } from '../care/MedicationList';
import { useCareMedications } from '../care/useCareMedications';
import type { CareLogSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { useMinuteClock } from '../crisis/useMinuteClock';
import { useI18n } from '../i18n';
import { localDate } from '../lib/localDate';
import { useRedFlagCheck } from '../redflags/useRedFlagCheck';
import { BackButton } from '../ui/BackButton';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export default function CareMedications(): React.JSX.Element | null {
  const { userId } = useAuth();
  const settings = useModule('carelog');
  // Registered only for a signed-in account that follows the care record; this keeps the types honest.
  if (userId === null || settings === null) return null;
  return <List key={userId} userId={userId} settings={settings} />;
}

function List({ userId, settings }: { userId: string; settings: CareLogSettings }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const today = localDate(useMinuteClock());
  const { medications, live, readError, refresh } = useCareMedications(userId, today, settings.windowDays);
  const checkRedFlags = useRedFlagCheck();

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="care-meds-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('care.med.list.title')}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.med.list.intro')}</Text>
      {readError === undefined ? null : medications === null ? (
        <Notice tone="danger" title={t('care.log.error')} action={{ label: t('common.retry'), onPress: refresh }} />
      ) : (
        <Notice tone="info" title={t('care.log.offline')} announce={false} />
      )}
      {medications === null ? null : (
        <MedicationList
          testID="care-meds"
          medications={medications}
          settings={settings}
          today={today}
          authors={new Map(medications.flatMap((entry) => (entry.authorLabel === null ? [] : [[entry.id, entry.authorLabel]])))}
          {...(live
            ? {
                edit: {
                  checkText: (text: string): void => {
                    checkRedFlags(text, 'text');
                  },
                  onSave: async (entry) => {
                    const result = await saveCareMedication(entry);
                    if (!result.ok) return result.kind === 'network' ? 'offline' : 'failed';
                    if (result.value === 'saved') refresh();
                    return result.value;
                  },
                  onRemove: async (id) => {
                    const result = await removeCareMedication(id);
                    // Deleted, or already gone since this list was read: either way it is read again.
                    if (!result.ok) return false;
                    refresh();
                    return true;
                  },
                },
              }
            : {})}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20, marginBottom: space[1] },
});
