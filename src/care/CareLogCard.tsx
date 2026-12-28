// Today's card for the care log: how many moments, how many since the owner last looked, and a way to let someone write
// when nobody can yet.
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useModule } from '../condition/ConditionProvider';
import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { Button } from '../ui/Button';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { readCareLogSeen } from './careLogRepository';
import { useCareLog } from './useCareLog';

export function CareLogCard({ userId, today }: { userId: string; today: string }): React.JSX.Element | null {
  const settings = useModule('carelog');
  return settings === null ? null : <Card userId={userId} today={today} windowDays={settings.windowDays} />;
}

function Card({ userId, today, windowDays }: { userId: string; today: string; windowDays: number }): React.JSX.Element {
  const { t, tp } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  const { moments, days, live, writers, dailyWriters } = useCareLog(userId, today, windowDays);
  const seen = readCareLogSeen(userId);
  const count = moments?.length ?? 0;
  // Written after the newest moment the owner has looked at; every one, before the first look.
  const unseen = (moments ?? []).filter((moment) => seen === null || moment.createdAt > seen).length;

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('today.carelog.title')}
      </Text>
      {moments === null ? null : <Text style={[styles.body, { color: color.text }]}>{count === 0 ? t('care.log.count.none') : tp('care.log.count', count)}</Text>}
      {unseen === 0 ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{tp('care.log.new', unseen)}</Text>}
      {writers === 0 ? (
        <>
          <Text style={[styles.body, { color: color.text }]}>{t('care.log.nobody')}</Text>
          <Button
            variant="secondary"
            label={t('care.log.nobody.action')}
            onPress={() => {
              once(() => {
                router.push('/contacts');
              });
            }}
          />
        </>
      ) : dailyWriters === 0 ? (
        // Someone writes moments, and nobody's grant is on the text that brought the daily sheet yet.
        <>
          <Text style={[styles.body, { color: color.text }]}>{t('today.carelog.sheet.nobody')}</Text>
          <Button
            testID="today-carelog-sheet-nobody"
            variant="secondary"
            label={t('contacts.role.review')}
            onPress={() => {
              once(() => {
                router.push('/contacts');
              });
            }}
          />
        </>
      ) : !live || days === null || dailyWriters === null ? null : (
        <Text testID="today-carelog-sheet" style={[styles.body, { color: color.text }]}>
          {t(days.some((day) => day.localDate === today) ? 'today.carelog.sheet.done' : 'today.carelog.sheet.pending')}
        </Text>
      )}
      <Pressable
        testID="today-carelog"
        accessibilityRole="button"
        onPress={() => {
          once(() => {
            router.push('/care-log');
          });
        }}
        style={[styles.row, { borderColor: color.border }]}
      >
        <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{t('care.log.open')}</Text>
        <ChevronRight size={20} color={color.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  title: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderTopWidth: 1 },
  rowLabel: { flex: 1, flexShrink: 1 },
});
