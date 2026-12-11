import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Text from './ThemedText';
import MaterialIcons from './ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { uiRadii } from './uiPrimitives';

type MyWordsPillProps = {
  onPress: () => void;
  // Words in the dictionary, shown beside the label so students see it fill up.
  count?: number;
  // Icon and count only, for phones where the label does not fit beside the page title.
  compact?: boolean;
  backgroundColor?: string;
  borderColor?: string;
  // Desktop growth factor, the same one the button beside it uses, so both stay the same size.
  scale?: number;
};

// The "My dictionary" shortcut at the top of Vocabulary, styled like the control beside it.
export default function MyWordsPill({ onPress, count, compact = false, backgroundColor, borderColor, scale = 1 }: MyWordsPillProps) {
  const { colors } = useTheme();
  const countLabel = count == null ? '' : count === 1 ? '1 word' : `${count} words`;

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
        compact && styles.pillCompact,
        { backgroundColor: backgroundColor ?? colors.card, borderColor: borderColor ?? colors.border },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Open My dictionary${countLabel ? `, ${countLabel}` : ''}: every word you added from the flashcards`}
    >
      <MaterialIcons name="menu-book" size={Math.round(18 * scale)} color={colors.success} />
      {!compact && (
        <Text style={[styles.label, { color: colors.text, fontSize: Math.round(14 * scale) }]} numberOfLines={1}>
          My dictionary
        </Text>
      )}
      {count != null && (
        <View style={[styles.count, { backgroundColor: colors.success }]}>
          <Text style={[styles.countText, { fontSize: Math.round(12 * scale) }]} numberOfLines={1}>
            {count}
          </Text>
        </View>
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
  pillCompact: { paddingHorizontal: 8, gap: 4 },
  label: { fontSize: 14, fontWeight: '800' },
  count: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { color: '#FFFFFF', fontWeight: '900' },
});
