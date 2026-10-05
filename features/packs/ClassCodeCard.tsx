import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import { bilingual } from '../shared/bilingual';
import { getButtonStyle, getButtonTextColor, getPixelSurfaceStyle } from '../shared/uiPrimitives';
import { getActivePack, joinClass, leaveClass, type ActivePack } from './packStorage';

const FONT_FAMILY = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

const joinErrorMessage = (reason: 'empty' | 'not-found' | 'network') => {
  if (reason === 'empty') return bilingual('Type your class code.', 'Écris le code de ta classe.');
  if (reason === 'not-found') {
    return bilingual('This class code does not exist. Check it and try again.', 'Ce code de classe n’existe pas. Vérifie-le et réessaie.');
  }
  return bilingual('Could not reach the server. Check your connection.', 'Impossible de joindre le serveur. Vérifie ta connexion.');
};

// Joining a class swaps Ellie's lessons and vocabulary for that teacher's pack.
// Without a class, Ellie is unchanged.
export default function ClassCodeCard() {
  const { colors, isDarkMode } = useTheme();
  const [activePack, setActivePack] = useState<ActivePack | null>(null);
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getActivePack().then((pack) => {
      if (active) setActivePack(pack);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleJoin = useCallback(async () => {
    setIsBusy(true);
    try {
      const result = await joinClass(code);
      if (!result.ok) {
        Alert.alert(bilingual('Class not joined', 'Classe non rejointe'), joinErrorMessage(result.reason));
        return;
      }
      setActivePack(result.pack);
      setCode('');
    } finally {
      setIsBusy(false);
    }
  }, [code]);

  const handleLeave = useCallback(() => {
    Alert.alert(
      bilingual('Leave this class?', 'Quitter cette classe ?'),
      bilingual('Ellie goes back to the default lessons. Your progress is kept.', 'Ellie reprend les leçons par défaut. Ta progression est conservée.'),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            setIsBusy(true);
            try {
              await leaveClass();
              setActivePack(null);
            } finally {
              setIsBusy(false);
            }
          },
        },
      ]
    );
  }, []);

  const primaryButtonStyle = getButtonStyle(colors, isDarkMode, 'primary');
  const primaryButtonTextColor = getButtonTextColor(colors, isDarkMode, 'primary');

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        getPixelSurfaceStyle(colors, isDarkMode, 'soft'),
      ]}
    >
      <Text style={[styles.title, { color: colors.text }]}>Class</Text>
      {activePack ? (
        <>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {activePack.name ? `${activePack.name} (${activePack.code})` : activePack.code}
          </Text>
          <Pressable
            onPress={handleLeave}
            disabled={isBusy}
            style={[styles.button, primaryButtonStyle]}
            accessibilityRole="button"
            accessibilityLabel="Leave class"
          >
            <Text style={[styles.buttonText, { color: primaryButtonTextColor }]}>Leave class</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {bilingual('Does your teacher use Ellie? Enter the class code.', 'Ton prof utilise Ellie ? Entre le code de la classe.')}
          </Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="CODE"
            placeholderTextColor={colors.secondaryText}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={16}
            editable={!isBusy}
            onSubmitEditing={handleJoin}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel="Class code"
          />
          <Pressable
            onPress={handleJoin}
            disabled={isBusy}
            style={[styles.button, primaryButtonStyle]}
            accessibilityRole="button"
            accessibilityLabel="Join class"
          >
            {isBusy ? (
              <ActivityIndicator color={primaryButtonTextColor} />
            ) : (
              <Text style={[styles.buttonText, { color: primaryButtonTextColor }]}>Join class</Text>
            )}
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  title: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
    marginBottom: 7,
  },
  body: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  input: {
    fontFamily: FONT_FAMILY,
    fontSize: 16,
    letterSpacing: 1,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingVertical: 10,
  },
  buttonText: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '700',
  },
});
