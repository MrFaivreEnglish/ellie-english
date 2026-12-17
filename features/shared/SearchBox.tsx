import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ThemedTextInput as TextInput } from './ThemedText';
import MaterialIcons from './ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { getInsetSurfaceStyle, getStudySurfaceColors, uiRadii } from './uiPrimitives';
import { useSearchFocusAnimation } from './useSearchFocusAnimation';

// The search box of the Grammar and Vocabulary lists.
export default function SearchBox({
  value,
  onChange,
  placeholder,
  clearLabel = 'Clear the search',
  desktopScale = 1,
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  clearLabel?: string;
  desktopScale?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDarkMode } = useTheme();
  const surface = getStudySurfaceColors(colors, isDarkMode);
  const focus = useSearchFocusAnimation(!!value.trim(), surface.searchBorder, surface.searchActive);
  const scaled = desktopScale > 1;
  return (
    <Animated.View
      style={[
        styles.shell,
        getInsetSurfaceStyle(colors, isDarkMode),
        { backgroundColor: surface.search, borderRadius: uiRadii.control },
        scaled && { borderRadius: Math.round(uiRadii.control * desktopScale) },
        focus.animatedStyle,
        style,
      ]}
    >
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.secondaryText}
        style={[
          styles.input,
          { backgroundColor: 'transparent', color: colors.text, borderWidth: 0, paddingRight: 45, paddingLeft: 44, paddingVertical: 14, fontSize: 16 },
          scaled && {
            minHeight: Math.round(46 * desktopScale),
            paddingRight: Math.round(45 * desktopScale),
            paddingLeft: Math.round(44 * desktopScale),
            paddingVertical: Math.round(14 * desktopScale),
          },
        ]}
      />
      <View style={[styles.icon, scaled && { left: Math.round(16 * desktopScale), width: Math.round(24 * desktopScale) }]}>
        <MaterialIcons name="search" size={Math.round(20 * desktopScale)} color={surface.searchActive} />
      </View>
      {value.length > 0 && (
        <Animated.View
          entering={FadeIn.duration(140)}
          exiting={FadeOut.duration(110)}
          style={[styles.clear, scaled && { right: Math.round(18 * desktopScale), width: Math.round(40 * desktopScale) }]}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => onChange('')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
          >
            <MaterialIcons name="close" size={Math.round(20 * desktopScale)} color={surface.searchActive} />
          </TouchableOpacity>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 20,
    borderWidth: 1.5,
    borderRadius: uiRadii.control,
    overflow: 'hidden',
    position: 'relative',
  },
  input: { minHeight: 46, padding: 14, fontSize: 16 },
  icon: {
    position: 'absolute',
    left: 16,
    top: 0,
    bottom: 0,
    width: 24,
    paddingTop: 15,
    paddingBottom: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clear: {
    position: 'absolute',
    right: 18,
    top: 0,
    bottom: 0,
    width: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
