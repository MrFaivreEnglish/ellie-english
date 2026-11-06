import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from '../features/packs/StudioFontText';
import { useTheme } from '../features/packs/studioTokens';
import {
  createSupabaseAccount,
  signInWithEmail,
  signInWithSupabase,
  type AccountSession,
} from '../features/account/accountStorage';
import { useStudioText } from '../features/packs/studioText';
import { useStudioTones } from '../features/packs/StudioParts';
import { LanguageSegmented, ThemeButton } from '../features/packs/StudioShell';

const FONT_FAMILY = Platform.select({
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

// Teachers use the same Ellie accounts as students (username and password), so an existing
// account works. Anyone can create one; becoming a teacher is the next step, inside the studio.
export default function StudioLogin({ onSignedIn }: { onSignedIn: (session: AccountSession) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [mode, setMode] = useState<'signin' | 'create'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const submit = async () => {
    setError('');
    setIsBusy(true);
    try {
      // An email address is the owner's separate account; anything else is a normal Ellie username.
      const session = mode === 'signin'
        ? username.includes('@')
          ? await signInWithEmail(username, password)
          : await signInWithSupabase(username, password)
        : await createSupabaseAccount(username, password, 0);
      onSignedIn(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setIsBusy(false);
    }
  };

  const canSubmit = username.trim().length > 0 && password.length > 0 && !isBusy;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.header}>
          <Text style={[styles.brand, { color: colors.primary }]}>{t('loginTitle')}</Text>
          <View style={styles.headerTools}>
            <LanguageSegmented />
            <ThemeButton />
          </View>
        </View>
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          {mode === 'signin' ? t('loginIntroSignIn') : t('loginIntroCreate')}
        </Text>
        <TextInput
          value={username}
          onChangeText={setUsername}
          placeholder={mode === 'signin' ? t('usernameOrEmail') : t('username')}
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={mode === 'signin' ? t('usernameOrEmail') : t('username')}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder={t('password')}
          placeholderTextColor={colors.secondaryText}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={canSubmit ? submit : undefined}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('password')}
        />
        {!!error && <Text style={[styles.error, { color: tones.error }]}>{error}</Text>}
        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          style={[styles.button, { backgroundColor: colors.primary }, !canSubmit && styles.disabled]}
          accessibilityRole="button"
        >
          {isBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{mode === 'signin' ? t('signIn') : t('createAccount')}</Text>}
        </Pressable>
        <Pressable
          onPress={() => {
            setMode(mode === 'signin' ? 'create' : 'signin');
            setError('');
          }}
          style={styles.switch}
          accessibilityRole="button"
        >
          <Text style={[styles.switchText, { color: colors.primary }]}>
            {mode === 'signin' ? t('noAccount') : t('haveAccount')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 420, borderWidth: 1.5, borderRadius: 16, padding: 24, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  headerTools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: FONT_FAMILY, fontSize: 28, fontWeight: '800' },
  body: { fontFamily: FONT_FAMILY, fontSize: 14, lineHeight: 20 },
  input: { fontFamily: FONT_FAMILY, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44 },
  error: { color: '#B91C1C', fontFamily: FONT_FAMILY, fontSize: 13, lineHeight: 18 },
  button: { minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  switchText: { fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '700' },
});
