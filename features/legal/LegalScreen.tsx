import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../types/navigationTypes';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import { getDesktopContentMaxWidth, getTopSafeAreaInset, isDesktopWebWidth } from '../shared/responsiveLayout';
import { LEGAL_NOTICE, LEGAL_UPDATED_ON } from '../../content/legal/legalNotice';
import { PRESSED_DIM } from '../shared/uiPrimitives';

export default function LegalScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktopWeb = isDesktopWebWidth(windowWidth, undefined, windowHeight);
  const desktopContentMaxWidth = getDesktopContentMaxWidth(windowWidth, 'fit', windowHeight);
  const topContentInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);

  return (
    <DesktopTypographyProvider mode="fit">
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topContentInset, paddingBottom: insets.bottom + 40 }}
      >
        <View style={[styles.contentWrap, isDesktopWeb && { maxWidth: desktopContentMaxWidth }]}>
          <BackButton onPress={() => navigation.goBack()} />
          <View style={styles.column}>
            <View>
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                Mentions légales et confidentialité
              </Text>
              <Text style={[styles.updated, { color: colors.secondaryText }]}>Mis à jour le {LEGAL_UPDATED_ON}</Text>
            </View>

            {LEGAL_NOTICE.map((section) => (
              <View
                key={section.title}
                style={[
                  styles.card,
                  section.summary
                    ? { backgroundColor: colors.primarySoft, borderColor: colors.primary }
                    : { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
                  {section.title}
                </Text>
                {section.lines.map((line) => (
                  <View key={line} style={styles.lineRow}>
                    <View style={[styles.dot, { backgroundColor: section.summary ? colors.primary : colors.secondaryText }]} />
                    <Text style={[styles.paragraph, { color: section.summary ? colors.text : colors.secondaryText }]}>{line}</Text>
                  </View>
                ))}
              </View>
            ))}

            <Pressable
              onPress={() => navigation.navigate('OpenSourceLicenses')}
              accessibilityRole="button"
              accessibilityLabel="Licences open source"
              style={({ pressed }) => [styles.card, styles.linkRow, { backgroundColor: colors.card, borderColor: colors.border }, pressed && PRESSED_DIM]}
            >
              <MaterialIcons name="code" size={22} color={colors.primary} />
              <Text style={[styles.sectionTitle, styles.linkText, { color: colors.text }]}>Licences open source</Text>
              <MaterialIcons name="chevron-right" size={24} color={colors.secondaryText} />
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contentWrap: { width: '100%', alignSelf: 'center' },
  column: { gap: 14, paddingHorizontal: 20 },
  title: { fontWeight: '900', fontSize: 28, lineHeight: 34 },
  updated: { fontWeight: '600', fontSize: 14, marginTop: 4 },
  card: { borderRadius: 18, borderWidth: 1.5, padding: 16, gap: 8 },
  sectionTitle: { fontWeight: '800', fontSize: 18, lineHeight: 24 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  paragraph: { flex: 1, fontWeight: '500', fontSize: 15, lineHeight: 22 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkText: { flex: 1 },
});
