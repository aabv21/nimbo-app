// Today's card for the records others share with the caregiver: read online on every visit, kept in memory only, so
// nothing of another person is stored here. With none, it leads to the code.
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fetchSharedWithMe } from '../contacts/contactsRepository';
import type { SharedWithMe } from '../contacts/contactsRepository';
import { useI18n } from '../i18n';
import { useOncePerFocus } from '../lib/useOncePerFocus';
import { Button } from '../ui/Button';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

export function AccompanyCard(): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const once = useOncePerFocus();
  // Null while the first read is out; `failed` when it could not ask.
  const [shared, setShared] = useState<readonly SharedWithMe[] | 'failed' | null>(null);
  const reads = useRef(0);

  const load = useCallback((): void => {
    reads.current += 1;
    const read = reads.current;
    void fetchSharedWithMe().then((result) => {
      if (read === reads.current) setShared(result.ok ? result.value : 'failed');
    });
  }, []);
  useFocusEffect(load);

  const records = shared === null || shared === 'failed' ? [] : shared;
  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('today.accompany.title')}
      </Text>
      {shared === 'failed' ? <Text style={[styles.sub, { color: color.textMuted }]}>{t('today.accompany.offline')}</Text> : null}
      {shared !== null && shared !== 'failed' && shared.length === 0 ? <Text style={[styles.sub, { color: color.textMuted }]}>{t('today.accompany.none')}</Text> : null}
      {records.map((record) => (
        <Pressable
          key={record.id}
          testID="today-accompany-open"
          accessibilityRole="button"
          onPress={() => {
            once(() => {
              // The route carries the grant's id only, never a name or anything of the record.
              router.push({ pathname: '/shared', params: { id: record.id } });
            });
          }}
          style={[styles.row, { borderColor: color.border }]}
        >
          <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{t('today.accompany.open', { name: record.sharedName })}</Text>
          <ChevronRight size={20} color={color.textMuted} />
        </Pressable>
      ))}
      {records.length > 0 ? null : (
        <Button
          testID="today-accompany"
          variant="secondary"
          label={t('today.accompany.code')}
          onPress={() => {
            once(() => {
              router.push('/contacts');
            });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  title: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderTopWidth: 1 },
  rowLabel: { flex: 1, flexShrink: 1 },
});
