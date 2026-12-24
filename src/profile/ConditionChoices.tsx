// One row per condition this build knows, each with what following it gives: the choice screen and Profile share it.
import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CONDITION_IDS } from '../condition';
import { isMessageKey, useI18n } from '../i18n';
import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

interface ConditionChoicesProps {
  selected: readonly string[];
  /** The selection after a tap; the caller decides whether it stands. */
  onChange: (selected: readonly string[]) => void;
  disabled?: boolean;
}

export function ConditionChoices({ selected, onChange, disabled = false }: ConditionChoicesProps): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  return (
    <View style={styles.list}>
      {CONDITION_IDS.map((id) => {
        const nameKey = `condition.name.${id}`;
        const aboutKey = `condition.about.${id}`;
        if (!isMessageKey(nameKey) || !isMessageKey(aboutKey)) return null;
        const checked = selected.includes(id);
        return (
          <Pressable
            key={id}
            testID={`follow-${id}`}
            accessibilityRole="checkbox"
            accessibilityLabel={`${t(nameKey)}. ${t(aboutKey)}`}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => {
              onChange(checked ? selected.filter((item) => item !== id) : [...selected, id]);
            }}
            style={[styles.row, { borderColor: checked ? color.accent : color.border, backgroundColor: color.surface }]}
          >
            <View style={[styles.box, { borderColor: checked ? color.accent : color.textMuted, backgroundColor: checked ? color.accent : 'transparent' }]}>
              {checked ? <Check size={18} color={color.onAccent} /> : null}
            </View>
            <View style={styles.text}>
              <Text style={[styles.name, { color: color.text }]}>{t(nameKey)}</Text>
              <Text style={[styles.about, { color: color.textMuted }]}>{t(aboutKey)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2], minHeight: controlHeight, padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  text: { flex: 1, gap: space[0] },
  name: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  about: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 21 },
});
