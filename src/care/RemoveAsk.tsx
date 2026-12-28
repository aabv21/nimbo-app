// The delete on an entry of a care record: it asks first, says when it failed, and leaves the row to the next read.
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { fonts, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export interface RemoveControl {
  testID: string;
  confirmTestID: string;
  /** Resolves false when nothing was removed; the row then says so and stays. */
  onRemove: () => Promise<boolean>;
}

export function RemoveAsk({ control, question }: { control: RemoveControl; question: string }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const confirm = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      // On success the list is read again and this row goes with it.
      if (!(await control.onRemove())) setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (!asking) {
    return (
      <Button
        testID={control.testID}
        variant="secondary"
        label={t('care.log.remove')}
        onPress={() => {
          setAsking(true);
        }}
      />
    );
  }
  return (
    <>
      <Text style={[styles.body, { color: color.text }]}>{question}</Text>
      {failed ? <Notice tone="danger" title={t('care.log.remove.error')} /> : null}
      <Button
        testID={control.confirmTestID}
        variant="danger"
        label={t('care.log.remove')}
        loading={busy}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void confirm();
        }}
      />
      <Button
        variant="secondary"
        label={t('common.cancel')}
        disabled={busy}
        onPress={() => {
          setAsking(false);
          setFailed(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
});
