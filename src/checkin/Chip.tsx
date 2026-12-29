import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { controlHeight, fonts, radius, space, type } from '../ui/theme';
import { useTheme, useTones } from '../ui/themeContext';
import { usePressFeedback } from '../ui/usePressFeedback';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `radio` for one answer out of a few, `checkbox` for a toggle. */
  role: 'radio' | 'checkbox';
  /** A stable English id for the Maestro flows; never copy. */
  testID?: string;
  /** What a screen reader says in place of `label`, when the same answers repeat on several rows. */
  spoken?: string;
}

const MARK = 18;

/**
 * A rounded answer chip, 48 pt tall. Unselected, the mark's slot holds an empty ring (a circle for `radio`, a rounded
 * square for `checkbox`), so the slot reads as "tap to mark" rather than a gap; selecting never moves the label.
 */
export function Chip({ label, selected, onPress, role, testID, spoken }: ChipProps): React.JSX.Element {
  const { color } = useTheme();
  const tones = useTones();
  const { scaleStyle, pressedStyle, onPressIn, onPressOut } = usePressFeedback();
  return (
    <Animated.View style={scaleStyle}>
      <Pressable
        {...(testID === undefined ? {} : { testID })}
        accessibilityRole={role}
        accessibilityLabel={spoken ?? label}
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[styles.chip, { borderColor: selected ? color.accent : color.border }, selected && { backgroundColor: tones.opaquePill }]}
      >
        <Animated.View pointerEvents="none" style={[styles.pressed, { backgroundColor: tones.pressSecondary }, pressedStyle]} />
        {selected ? (
          <Check size={MARK} color={color.text} />
        ) : (
          <View style={[styles.markSlot, styles.ring, role === 'radio' ? styles.round : styles.square, { borderColor: color.textMuted }]} />
        )}
        <Text style={[styles.label, { color: selected ? color.text : color.textMuted }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // At most the row's width, with a label that wraps at large text sizes rather than running past the edge.
  chip: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: controlHeight,
    paddingHorizontal: space[2],
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pressed: { ...StyleSheet.absoluteFill, opacity: 0 },
  markSlot: { width: MARK, height: MARK },
  ring: { borderWidth: 1.5 },
  round: { borderRadius: MARK / 2 },
  square: { borderRadius: 4 },
  label: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: type.label, lineHeight: 20 },
});
