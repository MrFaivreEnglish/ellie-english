import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { confirmDestructive, notify } from '../lessons/admin/adminDialogs';
import Text from '../shared/ThemedText';
import { useTheme } from '../settings/ThemeContext';
import { bilingual } from '../shared/bilingual';
import { getButtonStyle, getButtonTextColor, getPixelSurfaceStyle } from '../shared/uiPrimitives';
import { teacherFeaturesEnabled } from '../../lib/config';
import { getActivePack, isTeacherCodeLocked, joinClass, leaveClass, type ActivePack } from './packStorage';

const FONT_FAMILY = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

const joinErrorMessage = (reason: 'empty' | 'not-found' | 'network') => {
  if (reason === 'empty') return bilingual('Type your teacher’s code.', 'Écris le code de ton prof.');
  if (reason === 'not-found') {
    return bilingual('This code does not exist. Check it and try again.', 'Ce code n’existe pas. Vérifie-le et réessaie.');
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
        notify(bilingual('Could not join', 'Impossible de rejoindre'), joinErrorMessage(result.reason));
        return;
      }
      setActivePack(result.pack);
      setCode('');
    } finally {
      setIsBusy(false);
    }
  }, [code]);

  // confirmDestructive works on the web too, where React Native's Alert shows nothing.
  const handleLeave = useCallback(() => {
    confirmDestructive(
      bilingual('Leave this teacher’s Ellie?', 'Quitter l’Ellie de ce prof ?'),
      bilingual('Ellie goes back to the default lessons. Your progress is kept.', 'Ellie reprend les leçons par défaut. Ta progression est conservée.'),
      async () => {
        setIsBusy(true);
        try {
          await leaveClass();
          setActivePack(null);
        } finally {
          setIsBusy(false);
        }
      }
    );
  }, []);

  // Nothing to show while teacher features are off, and a teacher's own build is tied to that teacher.
  if (!teacherFeaturesEnabled || isTeacherCodeLocked()) return null;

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
      <Text style={[styles.title, { color: colors.text }]}>Teacher code</Text>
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
            accessibilityLabel="Leave"
          >
            <Text style={[styles.buttonText, { color: primaryButtonTextColor }]}>Leave</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {bilingual('Does your teacher use Ellie? Enter your teacher’s code.', 'Ton prof utilise Ellie ? Entre le code de ton prof.')}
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
            accessibilityLabel="Teacher code"
          />
          <Pressable
            onPress={handleJoin}
            disabled={isBusy}
            style={[styles.button, primaryButtonStyle]}
            accessibilityRole="button"
            accessibilityLabel="Join"
          >
            {isBusy ? (
              <ActivityIndicator color={primaryButtonTextColor} />
            ) : (
              <Text style={[styles.buttonText, { color: primaryButtonTextColor }]}>Join</Text>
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
