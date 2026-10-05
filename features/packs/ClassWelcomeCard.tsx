import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import { getActivePackSettings, type ActivePackSettings } from './packStorage';

// Shows the joined class's name and the teacher's welcome message. Renders nothing for default
// Ellie, or when the teacher left the message empty.
export default function ClassWelcomeCard() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<ActivePackSettings | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getActivePackSettings()
        .then((next) => {
          if (active) setSettings(next);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  if (!settings || !settings.welcome.trim()) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {!!settings.name && <Text style={[styles.name, { color: colors.secondaryText }]}>{settings.name}</Text>}
      <Text style={[styles.message, { color: colors.text }]}>{settings.welcome}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 14, borderWidth: 1.5, padding: 14 },
  name: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  message: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
});
