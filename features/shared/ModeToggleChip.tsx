import React from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { toast } from 'sonner-native';
import Text from './ThemedText';
import MaterialIcons from './ThemedMaterialIcon';
import type { ThemeColors } from '../settings/ThemeContext';

// Game Mode in grammar, Timer Mode in vocabulary matching: a mode the student can switch on
// in a lesson where it has been unlocked. One component, so both look and behave the same.

export type ModeToggle = {
  label: string;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  active: boolean;
  onPress: () => void;
};

// The one accent of these two buttons. Change it here.
export const MODE_TOGGLE_ACCENT = '#7B3FE4';

// Desktop and tablet: icon and label. Phone: icon only, in a circle that fits the rows it
// shares without making them taller; hitSlop brings the tap target to 44.
export const MODE_TOGGLE_HEIGHT = 44;
export const MODE_TOGGLE_COMPACT_SIZE = 36;
const COMPACT_HIT_SLOP = (MODE_TOGGLE_HEIGHT - MODE_TOGGLE_COMPACT_SIZE) / 2;

type Props = {
  toggle: ModeToggle;
  colors: ThemeColors;
  // Phone layout: icon only.
  compact?: boolean;
  style?: ViewStyle;
};

export default function ModeToggleChip({ toggle, colors, compact = false, style }: Props) {
  const foreground = toggle.active ? '#FFFFFF' : MODE_TOGGLE_ACCENT;

  const handlePress = () => {
    // With no label on screen, say what the tap did.
    if (compact) {
      toast(`${toggle.label} ${toggle.active ? 'off' : 'on'}`, { id: 'mode-toggle', duration: 1600 });
    }
    toggle.onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      role="button"
      aria-pressed={toggle.active}
      aria-label={toggle.label}
      accessibilityState={{ selected: toggle.active }}
      hitSlop={compact ? COMPACT_HIT_SLOP : 0}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.labelled,
        {
          backgroundColor: toggle.active ? MODE_TOGGLE_ACCENT : colors.card,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <MaterialIcons name={toggle.icon} size={compact ? 20 : 24} color={foreground} />
      {!compact && (
        <Text numberOfLines={1} style={[styles.label, { color: foreground }]}>
          {toggle.label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: MODE_TOGGLE_ACCENT,
    flexShrink: 0,
  },
  labelled: {
    height: MODE_TOGGLE_HEIGHT,
    paddingHorizontal: 16,
    gap: 8,
  },
  compact: {
    width: MODE_TOGGLE_COMPACT_SIZE,
    height: MODE_TOGGLE_COMPACT_SIZE,
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
  },
});
