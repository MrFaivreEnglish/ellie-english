import { Platform, StyleSheet, Text, View } from 'react-native';

// Shown instead of Ellie when someone opens a teacher link on a site where teacher features are off.
// No buttons and no links: the address is meant to lead nowhere. Plain colours, so it needs no theme.
export default function UnavailableLinkScreen() {
  return (
    <View style={styles.screen} accessibilityRole="alert">
      <Text style={styles.title}>This link isn’t available.</Text>
      <Text style={styles.body}>Ask your teacher for the right link.</Text>
      <Text style={styles.title}>Ce lien n’est pas disponible.</Text>
      <Text style={styles.body}>Demande le bon lien à ton prof.</Text>
    </View>
  );
}

const FONT_FAMILY = Platform.select({
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8, backgroundColor: '#F4F6F9' },
  title: { fontFamily: FONT_FAMILY, fontSize: 20, fontWeight: '800', color: '#1B2430', textAlign: 'center', marginTop: 12 },
  body: { fontFamily: FONT_FAMILY, fontSize: 15, color: '#3A4655', textAlign: 'center' },
});
