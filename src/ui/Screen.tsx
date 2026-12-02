import { StatusBar } from 'expo-status-bar';
import type { ReactNode, Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from './theme';
import { useTheme } from './themeContext';

interface ScreenProps {
  children: ReactNode;
  /** A screen scrolls unless its content is fixed (a sheet, a full-screen state). */
  scroll?: boolean;
  /** Extra room at the end for what floats over the content (the tab bar, a docked action). */
  bottomInset?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** For a screen that scrolls to one of its parts (Today's check-in). */
  scrollRef?: Ref<KeyboardAwareScrollViewRef>;
}

/** A screen's ground: the theme background, the safe area, and the design's gutters and rhythm. */
export function Screen({ children, scroll = true, bottomInset = 0, contentStyle, scrollRef }: ScreenProps): React.JSX.Element {
  const { name, color } = useTheme();
  const insets = useSafeAreaInsets();
  const padding = {
    paddingTop: insets.top + space[2],
    paddingBottom: Math.max(insets.bottom, space[5]) + bottomInset,
    paddingLeft: insets.left + space[3],
    paddingRight: insets.right + space[3],
  };

  return (
    <View style={[styles.root, { backgroundColor: color.bg }]}>
      <StatusBar style={name === 'day' ? 'dark' : 'light'} />
      {scroll ? (
        // Android draws edge to edge, so the window no longer shrinks for the keyboard: this scrolls a focused field above it.
        <KeyboardAwareScrollView
          ref={scrollRef}
          bottomOffset={space[4]}
          style={styles.root}
          contentContainerStyle={[styles.content, padding, contentStyle]}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View style={[styles.root, styles.content, padding, contentStyle]}>{children}</View>
      )}
      {/* The status bar is transparent edge to edge: scrolled content passes under this band, not under the clock. */}
      {scroll ? <View pointerEvents="none" style={[styles.statusBand, { height: insets.top, backgroundColor: color.bg }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  statusBand: { position: 'absolute', top: 0, left: 0, right: 0 },
  content: { flexGrow: 1, gap: space[4] },
});
