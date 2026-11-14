import React from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import Text from './ThemedText';
import MaterialIcons from './ThemedMaterialIcon';
import { withColorAlpha } from './uiPrimitives';

// Game Mode in grammar, Timer Mode in vocabulary matching: a mode the student can switch on
// in a lesson where it has been unlocked. Drawn at the right end of the exercise's progress
// bar, the same place in both games.

export type ModeToggle = {
  label: string;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  active: boolean;
  onPress: () => void;
  accessibilityLabel: string;
};

// Warm accent, distinct from the blue of the progress bar and the selected exercise, so
// "Game Mode on" never reads as just another selected tab.
const ACCENT = '#E8792B';
export const MODE_TOGGLE_HEIGHT = 28;

type Props = {
  toggle: ModeToggle;
  isDarkMode: boolean;
  // Lets a caller sink the chip into a thinner row without making that row taller.
  style?: ViewStyle;
};

export default function ModeToggleChip({ toggle, isDarkMode, style }: Props) {
  const foreground = toggle.active ? '#FFFFFF' : ACCENT;

  return (
    <Pressable
      onPress={toggle.onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={toggle.accessibilityLabel}
      accessibilityState={{ selected: toggle.active }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: toggle.active ? ACCENT : withColorAlpha(ACCENT, isDarkMode ? 0.18 : 0.1),
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <MaterialIcons name={toggle.icon} size={16} color={foreground} />
      <Text numberOfLines={1} style={[styles.label, { color: foreground }]}>
        {toggle.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: MODE_TOGGLE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: ACCENT,
    flexShrink: 0,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
