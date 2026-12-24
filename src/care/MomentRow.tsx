// One difficult moment: its day and part of the day, what happened, how much it affected the person, what was answered
// besides, the note, who wrote it, and a delete that asks first.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CareLogSettings, CatalogItem } from '../condition';
import { formatDay } from '../contacts/format';
import type { SharedMoment } from '../contacts/sharedRecord';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { careLabel } from './PatternBlock';

const DISTRESS = ['care.distress.1', 'care.distress.2', 'care.distress.3'] as const;

export interface RemoveControl {
  testID: string;
  confirmTestID: string;
  /** Resolves false when nothing was removed; the row then says so and stays. */
  onRemove: () => Promise<boolean>;
}

export function MomentRow({
  moment,
  author,
  settings,
  remove,
  testID,
}: {
  moment: Omit<SharedMoment, 'mine'>;
  /** Who wrote it, in the reader's terms: a label the owner gave, or "You". */
  author: string;
  settings: CareLogSettings;
  remove?: RemoveControl;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const separator = t('common.list.separator');
  const words = (catalog: readonly CatalogItem[], keys: readonly string[]): string => keys.flatMap((key) => careLabel(catalog, key, t) ?? []).join(separator);
  const length = moment.length === null ? null : careLabel(settings.lengths, moment.length, t);

  const confirm = async (control: RemoveControl): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      // On success the list is read again and this row goes with it.
      if (!(await control.onRemove())) setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID={testID} style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text style={[styles.strong, { color: color.text }]}>
        {t('care.moment.line', {
          date: formatDay(moment.localDate, locale),
          part: careLabel(settings.dayParts, moment.dayPart, t) ?? '',
          kinds: words(settings.kinds, moment.kinds),
          distress: t(DISTRESS[moment.distress - 1] ?? 'care.distress.2'),
        })}
      </Text>
      <Text style={[styles.sub, { color: color.textMuted }]}>{author}</Text>
      {moment.before.length === 0 ? null : <Text style={[styles.body, { color: color.text }]}>{t('care.moment.before', { list: words(settings.before, moment.before) })}</Text>}
      {moment.helped.length === 0 ? null : <Text style={[styles.body, { color: color.text }]}>{t('care.moment.helped', { list: words(settings.helped, moment.helped) })}</Text>}
      {length === null ? null : <Text style={[styles.body, { color: color.text }]}>{t('care.moment.length', { length })}</Text>}
      {moment.note === null ? null : <Text style={[styles.body, { color: color.text }]}>{`“${moment.note}”`}</Text>}
      {remove === undefined ? null : asking ? (
        <>
          <Text style={[styles.body, { color: color.text }]}>{t('care.log.remove.confirm')}</Text>
          {failed ? <Notice tone="danger" title={t('care.log.remove.error')} /> : null}
          <Button
            testID={remove.confirmTestID}
            variant="danger"
            label={t('care.log.remove')}
            loading={busy}
            loadingLabel={t('common.saving')}
            onPress={() => {
              void confirm(remove);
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
      ) : (
        <Button
          testID={remove.testID}
          variant="secondary"
          label={t('care.log.remove')}
          onPress={() => {
            setAsking(true);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
