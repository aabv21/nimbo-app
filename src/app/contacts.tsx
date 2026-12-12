// Trusted contacts: who can see the user's record (invite, see when they looked, remove), and the records others share
// with the user (accept a code, open one). Online only; the list is read each time the screen opens.
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useModule } from '../condition/ConditionProvider';
import { AcceptForm } from '../contacts/AcceptForm';
import { endContact, fetchContacts, fetchSharedWithMe } from '../contacts/contactsRepository';
import type { Contact, SharedWithMe } from '../contacts/contactsRepository';
import { formatDay } from '../contacts/format';
import { InviteForm } from '../contacts/InviteForm';
import { RoleSetting } from '../contacts/RoleSetting';
import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

type Lists = { contacts: Contact[]; shared: SharedWithMe[] };

export default function Contacts(): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  const [lists, setLists] = useState<Lists | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<'invite' | 'accept' | null>(null);
  // The contact the user is about to remove, while they read what it does.
  const [removing, setRemoving] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  // What a contact can do belongs to the care record; the contact whose setting is open.
  const withRole = useModule('carelog') !== null;
  const [roleFor, setRoleFor] = useState<string | null>(null);

  const reads = useRef(0);

  // On every visit, so coming back from a shared record shows what changed there. Only the newest read is shown.
  const load = useCallback((): void => {
    reads.current += 1;
    const read = reads.current;
    void Promise.all([fetchContacts(), fetchSharedWithMe()]).then(([contacts, shared]) => {
      if (read !== reads.current) return;
      if (contacts.ok && shared.ok) {
        setLists({ contacts: contacts.value, shared: shared.value });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
  }, []);

  useFocusEffect(load);

  const end = async (contact: Contact): Promise<void> => {
    setBusy(true);
    setProblem(false);
    try {
      const result = await endContact(contact.id);
      if (!result.ok) {
        setProblem(true);
        return;
      }
      setRemoving(null);
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="contacts-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('contacts.title')}
      </Text>
      {failed ? (
        <Notice
          tone="danger"
          title={t('contacts.offline')}
          action={{
            label: t('common.retry'),
            onPress: load,
          }}
        />
      ) : null}

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('contacts.mine.title')}
        </Text>
        <Text style={[styles.sub, { color: color.textMuted }]}>{t('contacts.mine.intro')}</Text>
        {lists !== null && lists.contacts.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('contacts.mine.empty')}</Text> : null}
        {(lists?.contacts ?? []).map((contact) => (
          <View key={contact.id} testID={`contacts-row-${contact.status}`} style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
            <Text style={[styles.strong, { color: color.text }]}>{contact.label}</Text>
            {contact.status === 'invited' ? (
              <Text style={[styles.sub, { color: color.textMuted }]}>{t('contacts.status.invited', { date: formatDay(contact.codeExpiresAt, locale) })}</Text>
            ) : (
              <>
                <Text style={[styles.sub, { color: color.textMuted }]}>{t(contact.role === 'writer' ? 'contacts.status.writer' : 'contacts.status.active')}</Text>
                {contact.lastViewedAt === null ? (
                  <Text testID="contacts-not-viewed" style={[styles.sub, { color: color.textMuted }]}>
                    {t('contacts.status.never')}
                  </Text>
                ) : (
                  <Text testID="contacts-viewed" style={[styles.sub, { color: color.textMuted }]}>
                    {t('contacts.status.viewed', { date: formatDay(contact.lastViewedAt, locale) })}
                  </Text>
                )}
              </>
            )}
            {withRole && !contact.current ? <Text style={[styles.body, { color: color.text }]}>{t('contacts.role.outdated')}</Text> : null}
            {roleFor === contact.id ? (
              <RoleSetting
                contact={contact}
                onDone={(changed) => {
                  setRoleFor(null);
                  if (changed) load();
                }}
              />
            ) : removing?.id === contact.id ? (
              <>
                {contact.status === 'active' ? <Text style={[styles.body, { color: color.text }]}>{t('contacts.revoke.confirm', { name: contact.label })}</Text> : null}
                {problem ? <Notice tone="danger" title={t('contacts.error')} /> : null}
                <Button
                  testID="contacts-end-confirm"
                  variant="danger"
                  label={t(contact.status === 'active' ? 'contacts.revoke' : 'contacts.cancel_invite')}
                  loading={busy}
                  loadingLabel={t('common.saving')}
                  onPress={() => {
                    void end(contact);
                  }}
                />
                <Button
                  variant="secondary"
                  label={t('common.cancel')}
                  disabled={busy}
                  onPress={() => {
                    setRemoving(null);
                    setProblem(false);
                  }}
                />
              </>
            ) : (
              <>
                {withRole ? (
                  <Button
                    testID="contacts-role-open"
                    variant="secondary"
                    label={t(contact.current ? 'contacts.role.open' : 'contacts.role.review')}
                    onPress={() => {
                      setRoleFor(contact.id);
                    }}
                  />
                ) : null}
              <Button
                testID={`contacts-end-${contact.status}`}
                variant="secondary"
                label={t(contact.status === 'active' ? 'contacts.revoke' : 'contacts.cancel_invite')}
                onPress={() => {
                  setProblem(false);
                  setRemoving(contact);
                }}
              />
              </>
            )}
          </View>
        ))}
        {form === 'invite' ? (
          <InviteForm
            onDone={(created) => {
              setForm(null);
              if (created) load();
            }}
          />
        ) : (
          <Button
            testID="contacts-invite"
            label={t('contacts.invite')}
            disabled={form !== null}
            onPress={() => {
              setForm('invite');
            }}
          />
        )}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('contacts.shared.title')}
        </Text>
        {lists !== null && lists.shared.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('contacts.shared.empty')}</Text> : null}
        {(lists?.shared ?? []).map((record) => (
          <Pressable
            key={record.id}
            testID="contacts-shared-open"
            accessibilityRole="button"
            onPress={() => {
              once(() => {
                // The route carries the grant's id only, never a name or anything of the record.
                router.push({ pathname: '/shared', params: { id: record.id } });
              });
            }}
            style={[styles.row, { borderColor: color.border }]}
          >
            <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{t('contacts.shared.open', { name: record.sharedName })}</Text>
            <ChevronRight size={20} color={color.textMuted} />
          </Pressable>
        ))}
        {form === 'accept' ? (
          <AcceptForm
            onDone={(accepted) => {
              setForm(null);
              if (accepted) load();
            }}
          />
        ) : (
          <Button
            testID="contacts-have-code"
            variant="secondary"
            label={t('contacts.have_code')}
            disabled={form !== null}
            onPress={() => {
              setForm('accept');
            }}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  section: { gap: space[3] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderTopWidth: 1, borderBottomWidth: 1 },
  rowLabel: { flex: 1, flexShrink: 1 },
});
