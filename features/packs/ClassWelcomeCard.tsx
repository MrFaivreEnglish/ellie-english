import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import { getActivePackSettings, type ActivePackSettings } from './packStorage';

// Shows the joined teacher's name and welcome message. Renders nothing for default Ellie, or
// when the teacher set neither.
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

  if (!settings || (!settings.name.trim() && !settings.welcome.trim())) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.secondaryText }]}>Your teacher</Text>
      {!!settings.name.trim() && <Text style={[styles.name, { color: colors.text }]}>{settings.name}</Text>}
      {!!settings.welcome.trim() && <Text style={[styles.message, { color: colors.text }]}>{settings.welcome}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 14, borderWidth: 1.5, padding: 14 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 2 },
  name: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  message: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
});
