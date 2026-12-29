// What was noted for one medicine, day and part of the day: its line, who noted it last when the reader may know, and a
// delete that asks first.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CareLogSettings } from '../condition';
import { formatDay } from '../contacts/format';
import type { SharedCareDose, SharedCareMedication } from '../contacts/sharedRecord';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { careLabel } from './PatternBlock';
import { RemoveAsk } from './RemoveAsk';
import type { RemoveControl } from './RemoveAsk';

/**
 * The answers as a screen lists them, each with its medicine's name: the newest day first, then by the part of the day,
 * then by name. An answer whose entry is not in the list read with it is left out.
 */
export function doseLines<D extends SharedCareDose>(doses: readonly D[], medications: readonly SharedCareMedication[], settings: CareLogSettings): { dose: D; name: string }[] {
  const names = new Map(medications.map((entry) => [entry.id, entry.name]));
  const parts = settings.dayParts.map((item) => item.key);
  return doses
    .flatMap((dose) => {
      const name = names.get(dose.medicationId);
      return name === undefined ? [] : [{ dose, name }];
    })
    .sort((a, b) => b.dose.localDate.localeCompare(a.dose.localDate) || parts.indexOf(a.dose.dayPart) - parts.indexOf(b.dose.dayPart) || a.name.localeCompare(b.name));
}

export function DoseRow({
  dose,
  name,
  settings,
  author,
  remove,
  testID,
}: {
  dose: SharedCareDose;
  name: string;
  settings: CareLogSettings;
  /** Who noted it last, by the label the owner gave: only the owner's own screen passes it. */
  author?: string;
  remove?: RemoveControl;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text style={[styles.strong, { color: color.text }]}>
        {t('care.med.dose.line', {
          date: formatDay(dose.localDate, locale),
          part: careLabel(settings.dayParts, dose.dayPart, t) ?? '',
          name,
          answer: careLabel(settings.medications.doseStatus, dose.status, t) ?? '',
        })}
      </Text>
      {author === undefined ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{author}</Text>}
      {remove === undefined ? null : <RemoveAsk control={remove} question={t('care.med.dose.remove.confirm')} />}
    </View>
  );
}

/** Rows drawn at first and added by each "show more": a list answered a few times a day passes a thousand rows within the window. */
const ROWS_STEP = 30;

/** The answers of a record, newest first: thirty, and thirty more at each tap, so the screen never draws the window at once. */
export function DoseRows<D extends SharedCareDose>({
  doses,
  medications,
  settings,
  author,
  remove,
  testID,
}: {
  doses: readonly D[];
  medications: readonly SharedCareMedication[];
  settings: CareLogSettings;
  /** Only the owner's own screen passes it. */
  author?: (dose: D) => string;
  remove?: (dose: D) => RemoveControl;
  testID: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const [count, setCount] = useState(ROWS_STEP);
  const lines = doseLines(doses, medications, settings);
  return (
    <>
      {lines.slice(0, count).map(({ dose, name }) => (
        <DoseRow
          key={`${dose.medicationId}:${dose.localDate}:${dose.dayPart}`}
          testID={testID}
          dose={dose}
          name={name}
          settings={settings}
          {...(author === undefined ? {} : { author: author(dose) })}
          {...(remove === undefined ? {} : { remove: remove(dose) })}
        />
      ))}
      {lines.length <= count ? null : (
        <Button
          testID={`${testID}-more`}
          variant="secondary"
          label={t('care.med.dose.more')}
          onPress={() => {
            setCount((shown) => shown + ROWS_STEP);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
