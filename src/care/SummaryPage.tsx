// The care record's summary on screen: the counts of a period in plain lines, for the person and for a contact whose
// grant covers the daily part. It draws an answer already computed: no read, no file, no sharing.
import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '../checkin/Chip';
import type { CareLogSettings } from '../condition';
import { useI18n } from '../i18n';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import type { CareSummary } from './index';
import { summaryText } from './summaryText';

export function SummaryPage({
  summary,
  settings,
  title,
  onPeriod,
  testID,
}: {
  summary: CareSummary;
  settings: CareLogSettings;
  /** The person's own page says what it is; a shared record adds the name its owner shares. */
  title: string;
  /** Another period was chosen: the caller counts again from what it already holds. */
  onPeriod: (days: number) => void;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const text = summaryText(summary, settings, t, locale);
  const body = [styles.body, { color: color.text }];
  const heading = [styles.heading, { color: color.text }];
  const muted = [styles.small, { color: color.textMuted }];

  return (
    <View testID={testID} style={styles.page}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {title}
      </Text>
      <Text style={body}>{text.period}</Text>
      <Text style={muted}>{text.wrote}</Text>
      <View accessibilityRole="radiogroup" style={styles.periods}>
        {settings.summary.periods.map((days) => (
          <Chip
            key={days}
            testID={`summary-period-${String(days)}`}
            role="radio"
            label={t('care.summary.period.pick', { days })}
            selected={summary.days === days}
            onPress={() => {
              onPeriod(days);
            }}
          />
        ))}
      </View>

      <Text testID="summary-moments-total" accessibilityRole="header" style={heading}>
        {text.moments.title}
      </Text>
      {text.moments.none === null ? null : (
        <Text testID="summary-empty-moments" style={body}>
          {text.moments.none}
        </Text>
      )}
      {text.moments.lines.map((line) => (
        <Text key={line} style={body}>
          {line}
        </Text>
      ))}

      <Text testID="summary-days-written" accessibilityRole="header" style={heading}>
        {text.sheet.title}
      </Text>
      {text.sheet.none === null ? null : (
        <Text testID="summary-empty-sheet" style={body}>
          {text.sheet.none}
        </Text>
      )}
      {text.sheet.lines.map((line) => (
        <Text key={line} style={body}>
          {line}
        </Text>
      ))}

      <Text accessibilityRole="header" style={heading}>
        {text.medications.title}
      </Text>
      {text.medications.none === null ? null : (
        <Text testID="summary-empty-medications" style={body}>
          {text.medications.none}
        </Text>
      )}
      {text.medications.rows.map((row, index) => (
        // Two entries can carry the same words, so the place in the list is the key.
        <View key={`${String(index)} ${row.label}`} testID="summary-med-row" style={styles.row}>
          <Text style={[styles.strong, { color: color.text }]}>{row.label}</Text>
          <Text style={body}>{text.medications.columns.map((column, at) => `${column} ${String(row.counts.at(at) ?? 0)}`).join(' · ')}</Text>
        </View>
      ))}

      <Text style={[muted, styles.made]}>{text.made}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space[1] },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24, marginTop: space[2] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24, flexShrink: 1 },
  small: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1], marginTop: space[1] },
  row: { gap: 0 },
  made: { marginTop: space[2] },
});
