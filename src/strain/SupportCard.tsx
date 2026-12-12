// Today's card that leads to the people who can help, with "I need help now" under it: the weekly check asks nothing
// about self-harm, so urgent help is one tap from Today.
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { showUrgentInfo } from '../redflags/urgentCare';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export function SupportCard(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Pressable
        testID="today-support"
        accessibilityRole="button"
        onPress={() => {
          once(() => {
            router.push('/support');
          });
        }}
        style={styles.row}
      >
        <Text style={[styles.title, styles.label, { color: color.text }]}>{t('today.support.title')}</Text>
        <ChevronRight size={20} color={color.textMuted} />
      </Pressable>
      <Pressable
        testID="today-help-now"
        accessibilityRole="button"
        onPress={() => {
          once(() => {
            showUrgentInfo();
          });
        }}
        style={[styles.row, styles.second, { borderColor: color.border }]}
      >
        <Text style={[styles.body, styles.label, { color: color.text }]}>{t('strain.help_now')}</Text>
        <ChevronRight size={20} color={color.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space[3], borderRadius: radius.card, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, paddingVertical: space[2] },
  second: { borderTopWidth: 1 },
  title: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  label: { flex: 1, flexShrink: 1 },
});
