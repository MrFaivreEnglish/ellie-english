import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import { useTheme } from './studioTokens';
import { useStudioText } from './studioText';
import { styles as studio } from './studioStyles';
import { Banner } from './StudioParts';
import { Button, Card, SectionTitle, Segmented } from './StudioUI';
import { addNameRule, checkStudentName } from './teacherPackApi';
import type { NameRuleKind } from '../account/nameFilter';

const KINDS: NameRuleKind[] = ['part', 'exact', 'allow'];

// Adds words a student's name cannot contain, and tests a name. Each word applies at once, to new accounts,
// name changes and sign-ins, and a student whose saved name breaks it is banned. The list itself is not shown,
// so the words are never on screen when Studio is shown to a class.
export function NameFilterCard({ onChanged }: { onChanged: () => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [word, setWord] = useState('');
  const [kind, setKind] = useState<NameRuleKind>('part');
  const [busy, setBusy] = useState(false);
  const [addResult, setAddResult] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [testName, setTestName] = useState('');
  const [testResult, setTestResult] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const kindLabel = (value: NameRuleKind) =>
    value === 'part' ? t('nfKindPart') : value === 'exact' ? t('nfKindExact') : t('nfKindAllow');
  const kindHelp = (value: NameRuleKind) =>
    value === 'part' ? t('nfKindPartHelp') : value === 'exact' ? t('nfKindExactHelp') : t('nfKindAllowHelp');

  const add = async () => {
    setBusy(true);
    setAddResult(null);
    try {
      const added = await addNameRule(word, kind);
      setAddResult({ kind: 'info', text: t('nfAdded', { word: added.word, kind: kindLabel(added.kind) }) });
      setWord('');
      onChanged();
    } catch (caught) {
      setAddResult({ kind: 'error', text: caught instanceof Error ? caught.message : t('somethingWrong') });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTestResult(null);
    try {
      const blockedBy = await checkStudentName(testName);
      setTestResult(blockedBy
        ? { kind: 'error', text: t('nfTestBlocked', { word: blockedBy }) }
        : { kind: 'info', text: t('nfTestAllowed') });
    } catch (caught) {
      setTestResult({ kind: 'error', text: caught instanceof Error ? caught.message : t('somethingWrong') });
    }
  };

  const inputStyle = [studio.input, s.grow, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }];

  return (
    <Card>
      <SectionTitle title={t('nfTitle')} />
      <Text style={[s.body, { color: colors.secondaryText }]}>{t('nfHelp')}</Text>

      <View style={s.row}>
        <TextInput
          value={testName}
          onChangeText={(value) => {
            setTestName(value);
            setTestResult(null);
          }}
          onSubmitEditing={() => void test()}
          placeholder={t('nfTestPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          accessibilityLabel={t('nfTestPlaceholder')}
          style={inputStyle}
        />
        <Button label={t('nfTest')} onPress={() => void test()} variant="outline" small disabled={!testName.trim()} />
      </View>
      {testResult && <Banner kind={testResult.kind} text={testResult.text} onClose={() => setTestResult(null)} />}

      <View style={[s.divider, { backgroundColor: colors.divider }]} />

      <Segmented<NameRuleKind>
        label={t('nfKindLabel')}
        value={kind}
        onChange={setKind}
        options={KINDS.map((id) => ({ id, label: kindLabel(id) }))}
      />
      <Text style={[s.help, { color: colors.muted }]}>{kindHelp(kind)}</Text>
      <View style={s.row}>
        <TextInput
          value={word}
          onChangeText={(value) => {
            setWord(value);
            setAddResult(null);
          }}
          onSubmitEditing={() => word.trim().length >= 2 && void add()}
          placeholder={t('nfWordPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={40}
          editable={!busy}
          accessibilityLabel={t('nfWordPlaceholder')}
          style={inputStyle}
        />
        <Button label={t('nfAdd')} onPress={() => void add()} icon="add" small disabled={busy || word.trim().length < 2} />
      </View>
      {addResult && <Banner kind={addResult.kind} text={addResult.text} onClose={() => setAddResult(null)} />}
    </Card>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22 },
  help: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexBasis: 200 },
  divider: { height: 1 },
});
