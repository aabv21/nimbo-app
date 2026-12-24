import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '../../auth/AuthProvider';
import { Chip } from '../../checkin/Chip';
import { useModule } from '../../condition/ConditionProvider';
import { isMessageKey, useI18n } from '../../i18n';
import { OnboardingStep } from '../../onboarding/OnboardingStep';
import { useSetupStep } from '../../onboarding/useSetupStep';
import { useProfileChange } from '../../profile/useProfileChange';
import { Button } from '../../ui/Button';
import { space } from '../../ui/theme';

// Only pack keys are offered, so the server's catalog check on `known_triggers` always passes.
export default function Triggers(): React.JSX.Element {
  const { t } = useI18n();
  const { profile } = useAuth();
  const { change } = useProfileChange();
  const settings = useModule('episodes');
  const step = useSetupStep('triggers');
  // In the order picked, as the user ranks them.
  const [picked, setPicked] = useState<readonly string[]>(() => profile?.knownTriggers ?? []);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (): Promise<void> => {
    setFailed(false);
    setSaving(true);
    try {
      if (await change({ knownTriggers: picked })) step.advance();
      else setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingStep
      done={step.done}
      total={step.total}
      onSkip={step.advance}
      title={t('onb.triggers.title')}
      lede={t('onb.triggers.lede')}
      error={failed || step.failed ? t('consent.error') : undefined}
      dock={
        <Button
          label={t('common.next')}
          loading={saving}
          loadingLabel={t('common.saving')}
          onPress={() => {
            void save();
          }}
        />
      }
    >
      <View style={styles.chips}>
        {(settings?.triggers ?? []).map((item) => {
          const selected = picked.includes(item.key);
          return (
            <Chip
              key={item.key}
              role="checkbox"
              label={isMessageKey(item.labelKey) ? t(item.labelKey) : item.key}
              selected={selected}
              onPress={() => {
                setPicked(selected ? picked.filter((key) => key !== item.key) : [...picked, item.key]);
              }}
            />
          );
        })}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
});
