// One day's sheet: its day, the answers that were given, who saved it last when the reader may know, and a delete that
// asks first.
import { StyleSheet, Text, View } from 'react-native';

import type { CareLogSettings } from '../condition';
import { formatDay } from '../contacts/format';
import type { SharedCareDay } from '../contacts/sharedRecord';
import { useI18n } from '../i18n';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { careLabel } from './PatternBlock';
import { RemoveAsk } from './RemoveAsk';
import type { RemoveControl } from './RemoveAsk';

export function DayRow({
  day,
  settings,
  author,
  remove,
  testID,
}: {
  day: SharedCareDay;
  settings: CareLogSettings;
  /** Who saved it last, by the label the owner gave: only the owner's own screen passes it. */
  author?: string;
  remove?: RemoveControl;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const separator = t('common.list.separator');
  const sleep = day.sleep === null ? null : careLabel(settings.sheet.sleep, day.sleep, t);
  const ate = day.ate === null ? null : careLabel(settings.sheet.intake, day.ate, t);
  const drank = day.drank === null ? null : careLabel(settings.sheet.intake, day.drank, t);
  const answers = [
    sleep === null ? null : t('care.sheet.sleep', { answer: sleep }),
    ate === null ? null : t('care.sheet.ate', { answer: ate }),
    drank === null ? null : t('care.sheet.drank', { answer: drank }),
  ].filter((line) => line !== null);
  const fall = day.fell === null ? null : !day.fell ? t('care.sheet.fell.no') : day.hitHead === null ? t('care.sheet.fell.yes') : `${t('care.sheet.fell.yes')}${separator}${t(day.hitHead ? 'care.sheet.head.yes' : 'care.sheet.head.no')}`;
  const events = [day.pain === null ? null : t(day.pain ? 'care.sheet.pain.yes' : 'care.sheet.pain.no'), fall].filter((line) => line !== null);

  return (
    <View testID={testID} style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text style={[styles.strong, { color: color.text }]}>{formatDay(day.localDate, locale)}</Text>
      {author === undefined ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{author}</Text>}
      {answers.length === 0 ? null : <Text style={[styles.body, { color: color.text }]}>{answers.join(' · ')}</Text>}
      {events.length === 0 ? null : <Text style={[styles.body, { color: color.text }]}>{events.join(' · ')}</Text>}
      {remove === undefined ? null : <RemoveAsk control={remove} question={t('care.sheet.remove.confirm')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
