// What the evidence says about the habits: one scrolling page, every line with its source and how strong it is.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { hasModules } from '../condition';
import { useFollowed } from '../condition/ConditionProvider';
import { EVIDENCE_FAMILY, EVIDENCE_GROUPS, EVIDENCE_INTRO } from '../habits/evidence';
import type { EvidenceLine } from '../habits/evidence';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { BackButton } from '../ui/BackButton';
import { Screen } from '../ui/Screen';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

function Line({ line }: { line: EvidenceLine }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const sources = line.sources.map((source) => t(`evidence.source.${source}` satisfies MessageKey)).join('; ');
  return (
    <View style={styles.line}>
      <Text style={[styles.body, { color: color.text }]}>{t(line.textKey)}</Text>
      <Text style={[styles.source, { color: color.textMuted }]}>{t('evidence.source.label', { source: sources })}</Text>
    </View>
  );
}

function Family(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('evidence.family.title')}
      </Text>
      {EVIDENCE_FAMILY.map((line) => (
        <Line key={line.textKey} line={line} />
      ))}
    </View>
  );
}

export default function Evidence(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const { profile } = useAuth();
  // The family question of the condition these habits belong to; answered yes, its part comes first. Nothing else changes.
  const familyKey = useFollowed().find((pack) => hasModules(pack, 'habits'))?.familyKey ?? null;
  const familyFirst = familyKey !== null && profile?.familyHistory[familyKey] === 'yes';

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="evidence-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('evidence.title')}
      </Text>
      {EVIDENCE_INTRO.map((line) => (
        <Line key={line.textKey} line={line} />
      ))}
      {familyFirst ? <Family /> : null}
      {EVIDENCE_GROUPS.map((group) => (
        <View key={group.strength} style={styles.group}>
          <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
            {t(`evidence.strength.${group.strength}` satisfies MessageKey)}
          </Text>
          {group.lines.map((line) => (
            <Line key={line.textKey} line={line} />
          ))}
        </View>
      ))}
      {familyFirst ? null : <Family />}
      <Text style={[styles.body, { color: color.text }]}>{t('evidence.close')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  source: { fontFamily: fonts.body, fontSize: type.caption, lineHeight: 18 },
  line: { gap: space[0] },
  group: { gap: space[2] },
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
});
