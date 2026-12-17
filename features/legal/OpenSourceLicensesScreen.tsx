import React from 'react';
import { FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import { getDesktopContentMaxWidth, getTopSafeAreaInset, isDesktopWebWidth } from '../shared/responsiveLayout';
import { PRESSED_DIM } from '../shared/uiPrimitives';

type LicensePackage = { name: string; version: string; license: string; text: number };
type Licenses = { packages: LicensePackage[]; texts: string[] };
let licenses: Licenses | null = null;
// Built by scripts/open-source-licenses.js (npm run legal:licenses). Read on first open, not at app start.
const loadLicenses = (): Licenses => {
  if (!licenses) licenses = require('../../content/legal/openSourceLicenses.json') as Licenses;
  return licenses;
};

export default function OpenSourceLicensesScreen() {
  const LICENSES = loadLicenses();
  const navigation = useNavigation();
  const { colors, isAndroidStatusBarEnabled } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktopWeb = isDesktopWebWidth(windowWidth, undefined, windowHeight);
  const desktopContentMaxWidth = getDesktopContentMaxWidth(windowWidth, 'fit', windowHeight);
  const topContentInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);
  const [openKey, setOpenKey] = React.useState<string | null>(null);

  return (
    <DesktopTypographyProvider mode="fit">
      <FlatList
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={[
          styles.list,
          { paddingTop: topContentInset, paddingBottom: insets.bottom + 40 },
          isDesktopWeb && { maxWidth: desktopContentMaxWidth, alignSelf: 'center', width: '100%' },
        ]}
        data={LICENSES.packages}
        keyExtractor={(item) => `${item.name}@${item.version}`}
        initialNumToRender={30}
        ListHeaderComponent={
          <View style={styles.header}>
            <BackButton onPress={() => navigation.goBack()} />
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Licences open source</Text>
            <Text style={[styles.intro, { color: colors.secondaryText }]}>
              Ellie est construite avec ces {LICENSES.packages.length} bibliothèques et polices libres. Merci à leurs auteurs.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const key = `${item.name}@${item.version}`;
          const isOpen = openKey === key;
          const text = item.text >= 0 ? LICENSES.texts[item.text] : '';
          return (
            <Pressable
              onPress={() => setOpenKey(isOpen ? null : key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${item.name}, ${item.license}`}
              style={({ pressed }) => [styles.row, { backgroundColor: colors.card, borderColor: colors.border }, pressed && PRESSED_DIM]}
            >
              <View style={styles.rowHeader}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                  <Text style={[styles.meta, { color: colors.secondaryText }]}>{item.version} · {item.license}</Text>
                </View>
                <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={24} color={colors.secondaryText} />
              </View>
              {isOpen && (
                <Text style={[styles.licenseText, { color: colors.secondaryText }]} selectable>
                  {text || `Publié sous licence ${item.license}. Le texte complet est dans le dépôt du paquet ${item.name}.`}
                </Text>
              )}
            </Pressable>
          );
        }}
      />
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { paddingHorizontal: 20, gap: 8 },
  header: { gap: 6, marginBottom: 8, marginHorizontal: -20 },
  title: { fontWeight: '900', fontSize: 28, lineHeight: 34, paddingHorizontal: 20 },
  intro: { fontWeight: '500', fontSize: 15, lineHeight: 22, paddingHorizontal: 20 },
  row: { borderRadius: 14, borderWidth: 1.5, padding: 12, gap: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowCopy: { flex: 1 },
  name: { fontWeight: '800', fontSize: 15 },
  meta: { fontWeight: '600', fontSize: 13 },
  licenseText: { fontSize: 12, lineHeight: 17 },
});
