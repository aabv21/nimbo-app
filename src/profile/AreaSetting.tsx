// Profile's way to give the approximate area again, or erase it: the setup step asks only once, and turning off what
// used the area erases it. The area is written, never read back, so this shows what was just done, not what is stored.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { captureCoarseLocation } from '../onboarding/coarseLocation';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { TextLink } from '../ui/TextLink';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { updateProfile } from './profileRepository';

type Outcome = 'saved' | 'erased' | 'unread' | 'failed';

export function AreaSetting(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const write = async (read: () => Promise<{ lat: number; lon: number } | null>, done: 'saved' | 'erased'): Promise<void> => {
    setBusy(true);
    setOutcome(null);
    try {
      const area = await read();
      // No fix or no permission: nothing is written, so an area saved before stays.
      if (done === 'saved' && area === null) {
        setOutcome('unread');
        return;
      }
      const result = await updateProfile({ coarseLocation: area });
      setOutcome(result.ok ? done : 'failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.body, { color: color.text }]}>{t('profile.area.title')}</Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('profile.area.sub')}</Text>
      {outcome === null ? null : <Notice tone={outcome === 'saved' || outcome === 'erased' ? 'info' : 'danger'} title={t(`profile.area.${outcome}` satisfies MessageKey)} />}
      <Button
        testID="profile-area-use"
        variant="secondary"
        label={t('profile.area.use')}
        loading={busy}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void write(captureCoarseLocation, 'saved');
        }}
      />
      <TextLink
        testID="profile-area-erase"
        label={t('profile.area.erase')}
        onPress={() => {
          if (!busy) void write(() => Promise.resolve(null), 'erased');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
