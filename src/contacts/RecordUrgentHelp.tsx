// Urgent help for a record someone shares: the signs for a person who accompanies another, in the third person, and
// the emergency call. The number is the viewer's own, so it says to use the local one where the person is.
import { StyleSheet, Text, View } from 'react-native';

import type { RecordSign } from '../condition';
import { isMessageKey, useI18n } from '../i18n';
import { EmergencyCallRow } from '../redflags/EmergencyCall';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export function RecordUrgentHelp({ signs, sharedName }: { signs: readonly RecordSign[]; sharedName: string }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.danger }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('shared.urgent.title')}
      </Text>
      {signs.flatMap((sign) =>
        isMessageKey(sign.whyKey)
          ? [
              <Text key={sign.key} style={[styles.body, { color: color.text }]}>
                {t(sign.whyKey)}
              </Text>,
            ]
          : [],
      )}
      <EmergencyCallRow testID="shared-urgent-call" />
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('shared.urgent.elsewhere', { name: sharedName })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
