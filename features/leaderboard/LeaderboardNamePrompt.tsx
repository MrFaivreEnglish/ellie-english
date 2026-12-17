import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text, { ThemedTextInput as TextInput } from '../shared/ThemedText';
import { looksLikeEmail } from '../shared/looksLikeEmail';
import { useBoardColors } from './LeaderboardParts';
import { maskIdentifier } from './leaderboardLogic';
import { PRESSED_DIM } from '../shared/uiPrimitives';
import { isNetworkError } from '../shared/networkErrors';

// Shown to a student whose name is an e-mail address: the board shows only an initial for them, so they are
// asked for a nickname. The explanation is in French (the students' language); button labels stay English.

const BLUE = '#1A7FD4';
const BLUE_EDGE = '#13609F';

type Props = {
  currentName: string;
  onSave: (name: string) => Promise<void>;
};

export default function LeaderboardNamePrompt({ currentName, onSave }: Props) {
  const board = useBoardColors();
  const [value, setValue] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  if (dismissed) return null;

  const save = async () => {
    const nickname = value.trim().replace(/\s+/g, ' ');
    if (!nickname) {
      setMessage('Écris un pseudo.');
      return;
    }
    if (looksLikeEmail(nickname)) {
      setMessage('Ce pseudo ressemble encore à une adresse e-mail. Essaie un autre pseudo.');
      return;
    }

    setSaving(true);
    setMessage('');
    try {
      await onSave(nickname);
    } catch (error) {
      setMessage(isNetworkError(error) || !(error instanceof Error)
        ? 'Impossible d’enregistrer ce pseudo. Vérifie ta connexion et réessaie.'
        : error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: board.card, boxShadow: `0px 3px 0px ${board.shadow}` }]}>
      <Text style={[styles.title, { color: board.text }]} accessibilityRole="header">Choose your name</Text>
      <Text style={[styles.body, { color: board.muted }]}>
        {`Ton nom ressemble à une adresse e-mail. Pour protéger ta vie privée, les autres élèves voient seulement « ${maskIdentifier(currentName)} » dans le classement. Choisis un pseudo, sans ton nom de famille ni ton adresse e-mail.`}
      </Text>
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder="Your nickname"
        placeholderTextColor={board.muted}
        maxLength={30}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!saving}
        onSubmitEditing={() => void save()}
        returnKeyType="done"
        accessibilityLabel="Your nickname"
        style={[styles.input, { color: board.text, backgroundColor: board.rowBackground }]}
      />
      {message ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          onPress={() => void save()}
          disabled={saving}
          style={({ pressed }) => [
            styles.primary,
            { boxShadow: pressed ? `0px 1px 0px ${BLUE_EDGE}` : `0px 4px 0px ${BLUE_EDGE}`, transform: [{ translateY: pressed ? 3 : 0 }], opacity: saving ? 0.7 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Save name"
        >
          <Text style={styles.primaryText}>Save name</Text>
        </Pressable>
        <Pressable
          onPress={() => setDismissed(true)}
          style={({ pressed }) => [styles.later, pressed && PRESSED_DIM]}
          accessibilityRole="button"
          accessibilityLabel="Not now"
        >
          <Text style={[styles.laterText, { color: board.muted }]}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 18, marginBottom: 3, gap: 10 },
  title: { fontSize: 18, fontWeight: '900' },
  body: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  input: { minHeight: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, fontWeight: '700' },
  error: { color: '#D6594A', fontSize: 14, fontWeight: '700', lineHeight: 19 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  primary: { minHeight: 48, borderRadius: 16, backgroundColor: BLUE, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  later: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },
});
