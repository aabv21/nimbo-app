// What writing in another person's record means, asked once before a contact's first moment.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { Notice } from '../ui/Notice';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { acceptWriting } from './contactsRepository';

/** `onDone` runs when the consent was recorded or the question was closed; `accepted` says which. */
export function WritingConsent({ grantId, sharedName, onDone }: { grantId: string; sharedName: string; onDone: (accepted: boolean) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const accept = async (): Promise<void> => {
    setSaving(true);
    setFailed(false);
    try {
      const result = await acceptWriting(grantId, locale);
      if (result.ok) onDone(true);
      else setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('shared.writing.title')}
      </Text>
      <Text style={[styles.body, { color: color.text }]}>{t('shared.writing.body', { name: sharedName })}</Text>
      <CheckRow testID="shared-writing-consent" label={t('shared.writing.check')} checked={agreed} onChange={setAgreed} />
      {failed ? <Notice tone="danger" title={t('contacts.error')} /> : null}
      <Button
        testID="shared-writing-accept"
        label={t('common.continue')}
        disabled={!agreed}
        loading={saving}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void accept();
        }}
      />
      <Button
        variant="secondary"
        label={t('common.cancel')}
        disabled={saving}
        onPress={() => {
          onDone(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
});
