import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { useStudioText } from './studioText';
import { styles as studio } from './studioStyles';
import { Banner } from './StudioParts';
import { AccordionRow, Button, Card, SectionTitle, Segmented } from './StudioUI';
import { addNameRule, checkStudentName, fetchNameRules, removeNameRule } from './teacherPackApi';
import type { NameRule, NameRuleKind } from '../account/nameFilter';

const KINDS: NameRuleKind[] = ['part', 'exact', 'allow'];

// The words a student's name cannot contain. Each change applies at once, to new accounts, name changes and
// sign-ins, and the students' leaderboard shows a saved name that breaks it as dots.
// The groups start closed so the words are not on screen when Studio is shown to a class.
export function NameFilterCard({ onChanged }: { onChanged: () => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [rules, setRules] = useState<NameRule[] | null>(null);
  const [error, setError] = useState('');
  const [word, setWord] = useState('');
  const [kind, setKind] = useState<NameRuleKind>('part');
  const [open, setOpen] = useState<NameRuleKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [testName, setTestName] = useState('');
  const [testResult, setTestResult] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const kindLabel = (value: NameRuleKind) =>
    value === 'part' ? t('nfKindPart') : value === 'exact' ? t('nfKindExact') : t('nfKindAllow');
  const kindHelp = (value: NameRuleKind) =>
    value === 'part' ? t('nfKindPartHelp') : value === 'exact' ? t('nfKindExactHelp') : t('nfKindAllowHelp');

  const load = useCallback(async () => {
    setError('');
    try {
      setRules(await fetchNameRules());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('somethingWrong'));
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(async () => {
      const added = await addNameRule(word, kind);
      setRules((current) => [...(current ?? []).filter((rule) => rule.word !== added.word), added].sort((a, b) => a.word.localeCompare(b.word)));
      setWord('');
      setOpen(kind);
    });

  const remove = (target: string) =>
    run(async () => {
      await removeNameRule(target);
      setRules((current) => (current ?? []).filter((rule) => rule.word !== target));
    });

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
      {!!error && <Banner kind="error" text={error} onClose={() => setError('')} />}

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
          onChangeText={setWord}
          onSubmitEditing={() => word.trim() && void add()}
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

      {!rules && !error && <ActivityIndicator color={colors.primary} />}
      {rules && (
        <View style={[s.groups, { borderColor: colors.border }]}>
          {KINDS.map((group, index) => {
            const words = rules.filter((rule) => rule.kind === group);
            return (
              <AccordionRow
                key={group}
                title={kindLabel(group)}
                preview={t('nfShowWords')}
                countLabel={t('nfWordCount', { count: words.length })}
                open={open === group}
                onToggle={() => setOpen(open === group ? null : group)}
                last={index === KINDS.length - 1}
              >
                {words.length === 0 ? (
                  <Text style={[s.help, { color: colors.muted }]}>{t('nfEmpty')}</Text>
                ) : (
                  <View style={s.chips}>
                    {words.map((rule) => (
                      <View key={rule.word} style={[s.chip, { borderColor: colors.inputBorder, backgroundColor: colors.card }]}>
                        <Text style={[s.chipText, { color: colors.text }]}>{rule.word}</Text>
                        <Pressable
                          onPress={() => void remove(rule.word)}
                          disabled={busy}
                          accessibilityRole="button"
                          accessibilityLabel={t('nfRemove', { word: rule.word })}
                          style={s.chipRemove}
                        >
                          <MaterialIcons name="close" size={16} color={colors.secondaryText} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </AccordionRow>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22 },
  help: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexBasis: 200 },
  divider: { height: 1 },
  groups: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingLeft: 12, minHeight: 36 },
  chipText: { fontSize: 14, fontWeight: '700' },
  chipRemove: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
