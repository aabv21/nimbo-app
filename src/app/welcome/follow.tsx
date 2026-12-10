// What to follow: asked once, after the terms. The AI question and the setup steps that come next are those of the answer.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CONDITION_IDS } from '../../condition';
import { useI18n } from '../../i18n';
import { ConditionChoices } from '../../profile/ConditionChoices';
import { useFollowing } from '../../profile/useFollowing';
import { Button } from '../../ui/Button';
import { DockedScreen } from '../../ui/DockedScreen';
import { Notice } from '../../ui/Notice';
import { fonts, space, type } from '../../ui/theme';
import { useTheme } from '../../ui/themeContext';

export default function Follow(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const { following, save, saving, failed } = useFollowing();
  const [selected, setSelected] = useState<readonly string[]>(() => CONDITION_IDS.filter((id) => following.includes(id)));

  return (
    <DockedScreen
      dock={
        <Button
          testID="follow-continue"
          label={t('common.continue')}
          disabled={selected.length === 0}
          loading={saving}
          loadingLabel={t('common.saving')}
          onPress={() => {
            // The saved choice is the answer: once it shows, the gate moves on by itself.
            void save(selected);
          }}
        />
      }
    >
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {t('follow.title')}
        </Text>
        <Text style={[styles.body, { color: color.textMuted }]}>{t('follow.sub')}</Text>
      </View>
      <ConditionChoices selected={selected} onChange={setSelected} />
      {failed ? <Notice tone="danger" title={t('error.generic')} /> : null}
    </DockedScreen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[1] },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
});
