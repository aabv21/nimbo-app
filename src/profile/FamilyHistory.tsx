// Profile's "About me": whether a close relative had what the person follows. Optional, asked once, shown back and
// exported. No calculation, card or warning reads it, and it is never sent to the companion.
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { useFollowed } from '../condition/ConditionProvider';
import { isMessageKey, useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { ChoiceGroup } from '../ui/ChoiceGroup';
import { TextLink } from '../ui/TextLink';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import type { EditableProfile, FamilyAnswer } from './profileRepository';

const ANSWERS: readonly FamilyAnswer[] = ['yes', 'no', 'unsure'];

/** `change` is Profile's own, so a failed save shows in its notice. Renders nothing when no followed condition asks. */
export function FamilyHistory({ change }: { change: (changes: Partial<EditableProfile>) => Promise<boolean> }): React.JSX.Element | null {
  const { t } = useI18n();
  const { color } = useTheme();
  const { profile } = useAuth();
  // Each followed condition brings its own question.
  const keys = useFollowed().flatMap((pack) => (pack.familyKey === null ? [] : [pack.familyKey]));
  if (profile === null || keys.length === 0) return null;
  const answers = profile.familyHistory;

  return (
    <View style={styles.root}>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('profile.about.intro')}</Text>
      {keys.map((key) => {
        const labelKey = `family.q.${key}`;
        if (!isMessageKey(labelKey)) return null;
        const answer = answers[key] ?? null;
        return (
          <View key={key} style={styles.question}>
            <Text style={[styles.body, { color: color.text }]}>{t(labelKey)}</Text>
            <ChoiceGroup
              label={t(labelKey)}
              layout="segmented"
              value={answer}
              choices={ANSWERS.map((value) => ({ value, label: t(`family.${value}` satisfies MessageKey) }))}
              onChange={(value) => {
                void change({ familyHistory: { ...answers, [key]: value } });
              }}
            />
            {answer === null ? null : (
              <TextLink
                testID={`family-clear-${key}`}
                label={t('family.clear')}
                onPress={() => {
                  void change({ familyHistory: Object.fromEntries(Object.entries(answers).filter(([name]) => name !== key)) });
                }}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  question: { gap: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
