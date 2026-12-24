// People who can help someone who accompanies another person: one link to the international directory of national
// associations, under the directory's own name, a crisis line where one was verified, and urgent help. No association
// is listed by name: their own numbers were not checked.
import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { useModule } from '../condition/ConditionProvider';
import { useI18n } from '../i18n';
import { dial, phoneRegion } from '../redflags/EmergencyCall';
import { showUrgentInfo } from '../redflags/urgentCare';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export default function Support(): React.JSX.Element | null {
  const { t } = useI18n();
  const { color } = useTheme();
  const settings = useModule('strain');
  if (settings === null) return null;
  const region = phoneRegion();
  // The phone's region, not the app language, as for the emergency number.
  const crisisLine = region === null ? undefined : new Map(Object.entries(settings.crisisLines)).get(region.toUpperCase());

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="support-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('support.title')}
      </Text>
      <Text style={[styles.body, { color: color.text }]}>{t('support.intro')}</Text>

      <View style={styles.block}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('support.directory.title')}
        </Text>
        <Text style={[styles.body, { color: color.text }]}>{t('support.directory.body')}</Text>
        <Text style={[styles.sub, { color: color.textMuted }]}>{t('support.source.directory')}</Text>
        <Button
          testID="support-directory"
          variant="secondary"
          label={t('support.directory.open')}
          onPress={() => {
            Linking.openURL(settings.directoryUrl).catch(() => undefined);
          }}
        />
      </View>

      {crisisLine === undefined ? null : (
        <View style={styles.block}>
          <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
            {t('support.crisis.title')}
          </Text>
          <Text style={[styles.body, { color: color.text }]}>{t('support.crisis.body')}</Text>
          <Button
            testID="support-crisis"
            label={t('support.crisis.call', { number: crisisLine })}
            onPress={() => {
              dial(crisisLine.replace(/\s/g, ''));
            }}
          />
        </View>
      )}

      <Button
        testID="strain-help-now"
        variant="secondary"
        label={t('strain.help_now')}
        onPress={() => {
          showUrgentInfo();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  block: { gap: space[2] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
