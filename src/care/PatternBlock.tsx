// What repeats in a care log: count lines only, each "N of M", and what they are for. Shown to the owner and, with the
// owner's settings, to a contact.
import { StyleSheet, Text, View } from 'react-native';

import type { CareLogSettings, CatalogItem } from '../condition';
import { isMessageKey, useI18n } from '../i18n';
import type { Translate } from '../i18n';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { momentPatterns } from './index';
import type { PatternGroup, PatternInput } from './index';

/** A catalog key in words; a key this build does not know has none, and is left out rather than shown raw. */
export function careLabel(catalog: readonly CatalogItem[], key: string, t: Translate): string | null {
  const labelKey = catalog.find((item) => item.key === key)?.labelKey;
  return labelKey !== undefined && isMessageKey(labelKey) ? t(labelKey) : null;
}

function catalogOf(settings: CareLogSettings, group: PatternGroup): readonly CatalogItem[] {
  switch (group) {
    case 'dayPart':
      return settings.dayParts;
    case 'kind':
      return settings.kinds;
    case 'before':
      return settings.before;
    case 'helped':
      return settings.helped;
  }
}

/** `own`: the reader is the person the log is about; otherwise someone who accompanies them. */
export function PatternBlock({ moments, settings, own, testID }: { moments: readonly PatternInput[]; settings: CareLogSettings; own: boolean; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const lines = momentPatterns(moments, settings);
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('care.pattern.title')}
      </Text>
      {lines === null ? (
        <Text style={[styles.body, { color: color.textMuted }]}>{t('care.pattern.wait')}</Text>
      ) : lines.length === 0 ? (
        <Text style={[styles.body, { color: color.textMuted }]}>{t('care.pattern.none')}</Text>
      ) : (
        <>
          {lines.map((line) => {
            const label = careLabel(catalogOf(settings, line.group), line.key, t);
            return label === null ? null : (
              <Text key={`${line.group}-${line.key}`} testID={`${testID}-${line.group}-${line.key}`} style={[styles.body, { color: color.text }]}>
                {t(`care.pattern.${line.group}`, { label, count: line.count, of: line.of })}
              </Text>
            );
          })}
          <Text style={[styles.sub, { color: color.textMuted }]}>{t(own ? 'care.pattern.footer.own' : 'care.pattern.footer.shared')}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space[1] },
  heading: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
