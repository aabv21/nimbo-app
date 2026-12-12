// A record someone shares with the user, read-only. Read from the server each time it opens and kept in memory only:
// nothing of another person is written to this phone, and a removed access shows from the next read.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { endContact, fetchSharedRecord } from '../contacts/contactsRepository';
import type { SharedRecord } from '../contacts/sharedRecord';
import { SharedSections } from '../contacts/SharedSections';
import { SharedProvider } from '../condition/SharedProvider';
import { useI18n } from '../i18n';
import { UUID } from '../lib/guards';
import { useOnResume } from '../lib/useOnResume';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

type State = { kind: 'loading' } | { kind: 'failed'; offline: boolean } | { kind: 'gone' } | { kind: 'record'; record: SharedRecord };

export default function Shared(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  // Anything but a grant's id reads as no access: the route is never a way to ask for something else.
  const id = typeof params.id === 'string' && UUID.test(params.id) ? params.id : null;
  const [state, setState] = useState<State>(id === null ? { kind: 'gone' } : { kind: 'loading' });
  const reads = useRef(0);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  // On every visit and on Refresh. Only the newest read is shown.
  const load = useCallback((): void => {
    if (id === null) return;
    reads.current += 1;
    const read = reads.current;
    void fetchSharedRecord(id).then((result) => {
      if (read !== reads.current) return;
      // A failed read never leaves an earlier answer on screen: access may have ended since.
      if (!result.ok) setState({ kind: 'failed', offline: result.kind === 'network' });
      else if (result.value === null) setState({ kind: 'gone' });
      else setState({ kind: 'record', record: result.value });
    });
  }, [id]);

  useFocusEffect(load);
  // Back from the background, or back online: a record left open is read again, so access removed meanwhile shows.
  useOnResume(load);

  const leave = async (): Promise<void> => {
    if (id === null) return;
    setBusy(true);
    setProblem(false);
    try {
      const result = await endContact(id);
      if (result.ok) router.back();
      else setProblem(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="shared-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      {state.kind === 'loading' ? <Text style={[styles.body, { color: color.textMuted }]}>{t('shared.loading')}</Text> : null}
      {state.kind === 'gone' ? <Notice testID="shared-gone" tone="info" title={t('shared.gone')} /> : null}
      {state.kind === 'failed' ? (
        <Notice
          tone="danger"
          title={t(state.offline ? 'shared.offline' : 'shared.failed')}
          action={{
            label: t('common.retry'),
            onPress: load,
          }}
        />
      ) : null}
      {state.kind === 'record' ? (
        <>
          <View style={styles.head}>
            <Text accessibilityRole="header" testID="shared-title" style={[styles.title, { color: color.text }]}>
              {t('shared.title', { name: state.record.sharedName })}
            </Text>
            <Text style={[styles.pill, { color: color.textMuted, borderColor: color.border }]}>{t('shared.readonly')}</Text>
          </View>
          {/* What the owner follows decides the sections and their numbers, not what the viewer follows. */}
          <SharedProvider following={state.record.following}>
            <SharedSections record={state.record} />
          </SharedProvider>
          <Button
            testID="shared-refresh"
            variant="secondary"
            label={t('shared.refresh')}
            onPress={load}
          />
          {leaving ? (
            <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
              <Text style={[styles.body, { color: color.text }]}>{t('shared.leave.confirm', { name: state.record.sharedName })}</Text>
              {problem ? <Notice tone="danger" title={t('contacts.error')} /> : null}
              <Button
                testID="shared-leave-confirm"
                variant="danger"
                label={t('shared.leave')}
                loading={busy}
                loadingLabel={t('common.saving')}
                onPress={() => {
                  void leave();
                }}
              />
              <Button
                variant="secondary"
                label={t('common.cancel')}
                disabled={busy}
                onPress={() => {
                  setLeaving(false);
                  setProblem(false);
                }}
              />
            </View>
          ) : (
            <Button
              testID="shared-leave"
              variant="secondary"
              label={t('shared.leave')}
              onPress={() => {
                setLeaving(true);
              }}
            />
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  head: { gap: space[1], alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  pill: { fontFamily: fonts.body, fontSize: type.caption, lineHeight: 18, paddingHorizontal: space[1], borderRadius: radius.control, borderWidth: 1 },
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
});
