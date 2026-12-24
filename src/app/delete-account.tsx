// "Delete my account": says what goes, offers the export first, and needs an explicit acknowledgement before the only
// filled button, the danger one. The flow: docs/app.md#account-deletion-on-the-phone.
import { router, Stack } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { ReverifyFields } from '../account/ReverifyFields';
import { usePrivacyActions } from '../account/usePrivacyActions';
import { useReverify } from '../account/useReverify';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { DockedScreen } from '../ui/DockedScreen';
import { Notice } from '../ui/Notice';
import { TextLink } from '../ui/TextLink';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export default function DeleteAccount(): React.JSX.Element | null {
  const { userId } = useAuth();
  // Registered only for a signed-in account; a deletion that ends signs out, and the gate takes this screen away.
  if (userId === null) return null;
  return <DeleteScreen key={userId} userId={userId} />;
}

function DeleteScreen({ userId }: { userId: string }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const { email } = useAuth();
  const { deleting } = usePrivacyActions(userId);
  const form = useReverify(userId, email ?? '', deleting.runVerified);
  const [understood, setUnderstood] = useState(false);
  // A stale sign-in on an email account: the same danger button confirms with the password or code, then deletes.
  const verifying = deleting.verifying && email !== null;

  // While the deletion runs the screen can't be left (back button, swipe or Android back), so its result is always seen.
  useEffect(() => {
    if (!deleting.busy) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      subscription.remove();
    };
  }, [deleting.busy]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <DockedScreen
        dock={
          <View style={styles.dockRow}>
            <Button
              variant="secondary"
              label={t('common.cancel')}
              disabled={deleting.busy}
              onPress={() => {
                router.back();
              }}
            />
            <Button
              testID="delete-run"
              variant="danger"
              label={t(verifying ? 'delete.verify.submit' : 'delete.cta')}
              icon={Trash2}
              disabled={!understood || (verifying && !form.ready)}
              loading={form.busy || deleting.busy}
              // Only the deletion itself is "Deleting…"; checking the password or code first is not.
              loadingLabel={t(form.busy && !deleting.busy ? 'delete.verify.checking' : 'delete.busy')}
              onPress={verifying ? form.submit : deleting.run}
              style={styles.grow}
            />
          </View>
        }
      >
        <Stack.Screen options={{ gestureEnabled: !deleting.busy }} />
        <View testID="screen-profile-delete">
          <BackButton
            testID="delete-back"
            disabled={deleting.busy}
            label={t('common.back')}
            onPress={() => {
              router.back();
            }}
          />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {t('delete.title')}
        </Text>
        <Text style={[styles.body, { color: color.text }]}>{t('delete.body')}</Text>
        <TextLink
          testID="delete-export-first"
          label={t('delete.export_first')}
          disabled={deleting.busy}
          onPress={() => {
            router.push('/export');
          }}
        />
        <CheckRow testID="delete-confirm" label={t('delete.confirm')} checked={understood} onChange={setUnderstood} />
        {verifying ? <ReverifyFields form={form} email={email} disabled={form.busy || deleting.busy} /> : null}
        {deleting.error === undefined ? null : <Notice tone="danger" title={t(deleting.error)} />}
      </DockedScreen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  dockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  grow: { flexGrow: 1 },
});
