// Accepting an invitation: the code, then what it means to read another person's health data, then the consent.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { Notice } from '../ui/Notice';
import { TextField } from '../ui/TextField';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { acceptInvite } from './contactsRepository';

// What writing means is part of the contact's text: accepting under it is the consent a writer needs.
const TERMS: readonly MessageKey[] = ['contacts.accept.body', 'contacts.accept.writing', 'contacts.accept.revoke', 'contacts.accept.logged'];
/** The fewest characters a code has once its hyphen and spaces are gone. */
const CODE_LENGTH = 8;

/** `onDone` runs when the invitation was accepted, or the form was cancelled; `accepted` says which. */
export function AcceptForm({ onDone }: { onDone: (accepted: boolean) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const [code, setCode] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<'refused' | 'locked' | 'error' | null>(null);
  const ready = agreed && code.replace(/[^A-Za-z0-9]/g, '').length >= CODE_LENGTH;

  const accept = async (): Promise<void> => {
    setProblem(null);
    setSaving(true);
    try {
      const result = await acceptInvite(code, locale);
      if (!result.ok) setProblem('error');
      else if (result.value === 'accepted') onDone(true);
      else setProblem(result.value);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <TextField
        testID="contacts-code-field"
        label={t('contacts.code.field')}
        value={code}
        onChangeText={(text) => {
          setCode(text);
          setProblem(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={16}
        {...(problem === 'refused' || problem === 'locked' ? { error: t(`contacts.accept.${problem}` satisfies MessageKey) } : {})}
      />
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('contacts.accept.title')}
      </Text>
      {TERMS.map((key) => (
        <Text key={key} style={[styles.body, { color: color.text }]}>
          {t(key)}
        </Text>
      ))}
      <CheckRow testID="contacts-accept-consent" label={t('contacts.accept.check')} checked={agreed} onChange={setAgreed} />
      {problem === 'error' ? <Notice tone="danger" title={t('contacts.error')} /> : null}
      <Button
        testID="contacts-accept"
        label={t('contacts.accept')}
        disabled={!ready}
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
