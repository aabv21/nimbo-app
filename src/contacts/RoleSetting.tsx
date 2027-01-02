// What a trusted contact can do: only see, or also write difficult moments. Saving records the owner's consent to this
// build's share text for that contact, which is also how a grant made under an earlier text gains the care record.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { ChoiceGroup } from '../ui/ChoiceGroup';
import { Notice } from '../ui/Notice';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { setContactRole } from './contactsRepository';
import type { Contact, ContactRole } from './contactsRepository';

/** The role choice and what writing means, shared by the invitation and a contact's setting. */
export function RoleChoice({ role, onChange }: { role: ContactRole; onChange: (role: ContactRole) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  return (
    <>
      {/* The group's label is read by a screen reader only: shown here too. */}
      <Text style={[styles.strong, { color: color.text }]}>{t('contacts.role.title')}</Text>
      <ChoiceGroup<ContactRole>
        label={t('contacts.role.title')}
        layout="list"
        value={role}
        onChange={onChange}
        choices={[
          { value: 'viewer', label: t('contacts.role.viewer'), testID: 'contacts-role-viewer' },
          { value: 'writer', label: t('contacts.role.writer'), testID: 'contacts-role-writer' },
        ]}
      />
      {role === 'writer' ? <Text style={[styles.body, { color: color.text }]}>{t('contacts.role.about')}</Text> : null}
    </>
  );
}

/** `onDone` runs when the role was saved or the setting was closed; `changed` says which. */
export function RoleSetting({ contact, onDone }: { contact: Contact; onDone: (changed: boolean) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const [role, setRole] = useState<ContactRole>(contact.role);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (): Promise<void> => {
    setSaving(true);
    setFailed(false);
    try {
      const result = await setContactRole(contact.id, role, locale);
      if (result.ok) onDone(true);
      else setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.block}>
      {(['contacts.consent.sees.moments', 'contacts.consent.sees.sheet', 'contacts.consent.sees.care_medications'] as const).map((key) => (
        <Text key={key} style={[styles.body, { color: color.text }]}>{`• ${t(key)}`}</Text>
      ))}
      <RoleChoice
        role={role}
        onChange={(next) => {
          // The consent is to what is chosen: a new choice asks for it again.
          setRole(next);
          setAgreed(false);
        }}
      />
      <CheckRow testID="contacts-role-consent" label={t(role === 'writer' ? 'contacts.role.check.writer' : 'contacts.role.check.viewer')} checked={agreed} onChange={setAgreed} />
      {failed ? <Notice tone="danger" title={t('contacts.error')} /> : null}
      <Button
        testID="contacts-role-save"
        label={t('common.save')}
        disabled={!agreed}
        loading={saving}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void save();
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
  block: { gap: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
});
