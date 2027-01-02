// Inviting a trusted contact: what they will and will not see, the two names, the consent, then the code to hand over.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useModule } from '../condition/ConditionProvider';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { useRedFlagCheck } from '../redflags/useRedFlagCheck';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { Notice } from '../ui/Notice';
import { TextField } from '../ui/TextField';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { inviteContact, LABEL_MAX } from './contactsRepository';
import type { ContactRole, Invitation } from './contactsRepository';
import { formatCode, formatDay } from './format';
import { RoleChoice } from './RoleSetting';

const SEES: readonly MessageKey[] = [
  'contacts.consent.sees.episodes',
  'contacts.consent.sees.medications',
  'contacts.consent.sees.checkins',
  'contacts.consent.sees.habits',
  'contacts.consent.sees.moments',
  'contacts.consent.sees.sheet',
  'contacts.consent.sees.care_medications',
];
const TERMS: readonly MessageKey[] = ['contacts.consent.never', 'contacts.consent.only_followed', 'contacts.consent.revoke', 'contacts.consent.not_legal'];

/** `onDone` runs when the code was shown and put away, or the form was cancelled; `created` says which. */
export function InviteForm({ onDone }: { onDone: (created: boolean) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const checkRedFlags = useRedFlagCheck();
  const [label, setLabel] = useState('');
  const [sharedName, setSharedName] = useState('');
  // Letting a contact write belongs to the care record: someone who does not follow it is never asked.
  const withRole = useModule('carelog') !== null;
  const [role, setRole] = useState<ContactRole>('viewer');
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<'limit' | 'daily' | 'error' | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const ready = agreed && label.trim() !== '' && sharedName.trim() !== '';

  const create = async (): Promise<void> => {
    setProblem(null);
    // Free text, so it is checked like every other: a hit opens urgent care and the invitation waits.
    if (checkRedFlags(`${label} ${sharedName}`, 'text')) return;
    setSaving(true);
    try {
      const result = await inviteContact(label.trim(), sharedName.trim(), role, locale);
      if (result.ok) setInvitation(result.value);
      else setProblem(result.kind === 'limit' || result.kind === 'daily' ? result.kind : 'error');
    } finally {
      setSaving(false);
    }
  };

  if (invitation !== null) {
    const code = formatCode(invitation.code);
    return (
      <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.accent }]}>
        <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
          {t('contacts.code.title')}
        </Text>
        {/* Read letter by letter: a screen reader would otherwise try to say it as a word. */}
        <Text testID="contacts-code" selectable accessibilityLabel={t('contacts.code.a11y', { code: code.split('').join(' ') })} style={[styles.code, { color: color.text }]}>
          {code}
        </Text>
        <Text style={[styles.body, { color: color.text }]}>{t('contacts.code.body', { date: formatDay(invitation.expiresAt, locale) })}</Text>
        <Button
          testID="contacts-code-done"
          label={t('common.done')}
          onPress={() => {
            onDone(true);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('contacts.consent.title')}
      </Text>
      <Text style={[styles.body, { color: color.text }]}>{t('contacts.consent.sees.title')}</Text>
      <View style={styles.list}>
        {SEES.map((key) => (
          <Text key={key} style={[styles.body, { color: color.text }]}>
            {`• ${t(key)}`}
          </Text>
        ))}
      </View>
      {TERMS.map((key) => (
        <Text key={key} style={[styles.body, { color: color.text }]}>
          {t(key)}
        </Text>
      ))}
      <TextField testID="contacts-label" label={t('contacts.label')} help={t('contacts.label.help')} value={label} onChangeText={setLabel} maxLength={LABEL_MAX} />
      <TextField
        testID="contacts-shared-name"
        label={t('contacts.shared_name')}
        help={t('contacts.shared_name.help')}
        value={sharedName}
        onChangeText={setSharedName}
        maxLength={LABEL_MAX}
      />
      {withRole ? (
        <RoleChoice
          role={role}
          onChange={(next) => {
            // The consent is to what is chosen: a new choice asks for it again.
            setRole(next);
            setAgreed(false);
          }}
        />
      ) : null}
      <CheckRow testID="contacts-consent" label={t(role === 'writer' ? 'contacts.role.check.writer' : 'contacts.consent.check')} checked={agreed} onChange={setAgreed} />
      {problem === null ? null : <Notice tone="danger" title={t(`contacts.${problem}` satisfies MessageKey)} />}
      <Button
        testID="contacts-create-code"
        label={t('contacts.create_code')}
        disabled={!ready}
        loading={saving}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void create();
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
  list: { gap: space[1] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  code: { fontFamily: fonts.bodyBold, fontSize: type.display, lineHeight: 40, letterSpacing: 4, textAlign: 'center' },
});
