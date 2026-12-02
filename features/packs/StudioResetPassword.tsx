import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { resetStudentPassword } from './teacherPackApi';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import { Banner } from './StudioParts';

// Set a new password for a student who forgot theirs.
export function ResetPasswordCard() {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const canReset = username.trim().length >= 3 && password.length >= 6 && !isBusy;

  const reset = async () => {
    setIsBusy(true);
    setResult(null);
    try {
      const done = await resetStudentPassword(username, password);
      setResult({ kind: 'info', text: t('resetDone', { username: done }) });
      setPassword('');
    } catch (caught) {
      setResult({ kind: 'error', text: caught instanceof Error ? caught.message : t('somethingWrong') });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{t('resetTitle')}</Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>{t('resetHelp')}</Text>
      <TextInput
        value={username}
        onChangeText={setUsername}
        placeholder={t('resetUsername')}
        placeholderTextColor={colors.secondaryText}
        autoCapitalize="none"
        autoCorrect={false}
        style={[styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
        accessibilityLabel={t('resetUsername')}
      />
      {/* Shown as typed on purpose: the owner has to read it out to the student. */}
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={t('resetPassword')}
        placeholderTextColor={colors.secondaryText}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={72}
        style={[styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
        accessibilityLabel={t('resetPassword')}
      />
      <Pressable
        onPress={reset}
        disabled={!canReset}
        style={[styles.button, styles.buttonAuto, { backgroundColor: colors.primary }, !canReset && styles.disabled]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{t('resetButton')}</Text>
      </Pressable>
      {result && <Banner kind={result.kind} text={result.text} onClose={() => setResult(null)} />}
    </View>
  );
}
