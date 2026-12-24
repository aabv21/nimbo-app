// Today's card for the caregiver's weekly check: asks for this week until it is answered, then says so.
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { mondayOf } from '../habits/week';
import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { useCarerCheck } from './carerCheckStore';

export function CarerCheckCard({ userId, today }: { userId: string; today: string }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  const answered = useCarerCheck(userId, mondayOf(today)) !== null;
  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('today.strain.title')}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t(answered ? 'today.strain.done' : 'today.strain.sub')}</Text>
      <Pressable
        testID="today-strain"
        accessibilityRole="button"
        onPress={() => {
          once(() => {
            router.push('/carer-check');
          });
        }}
        style={[styles.row, { borderColor: color.border }]}
      >
        <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{t(answered ? 'common.change' : 'today.strain.answer')}</Text>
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
