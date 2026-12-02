import { StyleSheet, TouchableOpacity } from 'react-native';
import Text from './ThemedText';
import MaterialIcons from './ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { uiRadii } from './uiPrimitives';

type MyWordsPillProps = {
  onPress: () => void;
  // Icon only, for rows too narrow for the label.
  iconOnly?: boolean;
  backgroundColor?: string;
  borderColor?: string;
  // Desktop growth factor, the same one the button beside it uses, so both stay the same size.
  scale?: number;
};

// A small "My words" shortcut that sits beside another control, styled like it.
export default function MyWordsPill({ onPress, iconOnly = false, backgroundColor, borderColor, scale = 1 }: MyWordsPillProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.84}
      style={[
        styles.pill,
        scale !== 1 && {
          minHeight: Math.round(42 * scale),
          paddingHorizontal: Math.round(12 * scale),
          gap: Math.round(7 * scale),
        },
        iconOnly && styles.pillIconOnly,
        iconOnly && scale !== 1 && { width: Math.round(42 * scale) },
        { backgroundColor: backgroundColor ?? colors.card, borderColor: borderColor ?? colors.border },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Open My words: what you've learnt and what to review"
    >
      <MaterialIcons name="menu-book" size={Math.round(18 * scale)} color={colors.success} />
      {!iconOnly && (
        <Text style={[styles.label, { color: colors.text, fontSize: Math.round(14 * scale) }]} numberOfLines={1}>
          My words
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: uiRadii.control,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 0,
  },
  pillIconOnly: { width: 42, paddingHorizontal: 0, justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '800' },
});
