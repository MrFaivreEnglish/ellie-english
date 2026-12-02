import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { GRAMMAR_LEVELS, grammarCategories } from '../../content/lessons/grammarRegistry';
import type { GrammarTextAccent } from '../../types/lessonTypes';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { GRAMMAR_LIMITS, normalizeCustomGrammarLesson, validateCustomGrammarLesson, type CustomGrammarLesson } from '../grammar/customGrammar';
import {
  MAX_WRONG_ANSWERS,
  emptyChoiceRow,
  emptyFillRow,
  emptyGrammarCard,
  emptyGrammarExample,
  emptyGrammarNote,
  emptyGrammarTable,
  emptyReorderRow,
  emptyTranslateRow,
  emptyTrueFalseRow,
  formToLesson,
  parseQuizText,
  parseReorderText,
  parseTranslateText,
  reorderBlocks,
  rowsFromQuizExercises,
  rowsFromTranslateExercises,
  type GrammarCardForm,
  type GrammarForm,
  type GrammarMode,
} from '../grammar/grammarDraft';
import { LESSON_IMAGE_MAX_SIDE } from './teacherImages';
import type { PackDraft } from './teacherPackLogic';
import { useEditorRegistration, type RegisterEditor } from './studioEditor';
import { ImageSlot, useStudioTones } from './StudioParts';
import { BackLink, Button, Card, ChoiceChip, FieldLabel, HelpText, IconButton, PageHeader, Pill, RichHelp, SectionTitle } from './StudioUI';
import { useStudioText, type StudioKey } from './studioText';
import { styles } from './studioStyles';

type Draft = PackDraft;

const ACCENT_COLOURS: Record<GrammarTextAccent, string> = {
  blue: '#1671B6',
  coral: '#E0644B',
  amber: '#D9962B',
  teal: '#1F9D8F',
  green: '#3E9B4F',
};

const ACCENT_NAMES: Record<GrammarTextAccent, StudioKey> = {
  blue: 'colourBlue',
  coral: 'colourCoral',
  amber: 'colourAmber',
  teal: 'colourTeal',
  green: 'colourGreen',
};

const replaceAt = <T,>(items: T[], index: number, patch: Partial<T>) => items.map((item, at) => (at === index ? { ...item, ...patch } : item));
const removeAt = <T,>(items: T[], index: number) => items.filter((_, at) => at !== index);

// Writing or changing one of the owner's grammar lessons: the sheet (picture and optional text version) and the
// four ways students practise it, each with one row per exercise.
export function GrammarLessonEditor({
  initial,
  lessons,
  accent,
  register,
  onClose,
  builtIn = false,
  onSaved,
  extraTopics = [],
}: {
  initial: GrammarForm;
  lessons: CustomGrammarLesson[];
  accent: string;
  register: RegisterEditor;
  onClose: () => void;
  // One of Ellie's own lessons: it keeps its place, and what is saved replaces it for students.
  builtIn?: boolean;
  // What else changes when the lesson is saved (the old title or picture edits of that lesson go).
  onSaved?: (lesson: CustomGrammarLesson) => Partial<Draft>;
  // Topics the owner added that have no lesson yet.
  extraTopics?: Array<{ level: string; topic: string }>;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [form, setForm] = useState<GrammarForm>(initial);
  const startJson = useRef(JSON.stringify(initial));
  const dirty = JSON.stringify(form) !== startJson.current;
  const isNew = !lessons.some((item) => item.id === form.id);

  const topicChoices = useMemo(() => {
    const builtIn = grammarCategories.filter((level) => level.group === form.level).flatMap((level) => level.subcategories.map((sub) => sub.title));
    const own = lessons.filter((lesson) => lesson.level === form.level).map((lesson) => lesson.topic);
    const added = extraTopics.filter((item) => item.level === form.level).map((item) => item.topic);
    return [...new Set([...builtIn, ...own, ...added])];
  }, [form.level, lessons, extraTopics]);

  const result = useMemo(() => formToLesson(form), [form]);
  const modeNames: Record<GrammarMode, string> = {
    choice: `${t('modeQuiz')} · ${t('choiceTitle')}`,
    trueFalse: `${t('modeQuiz')} · ${t('trueFalseTitle')}`,
    fill: t('modeFill'),
    reorder: t('modeReorder'),
    translate: t('modeTranslate'),
  };
  const problems = useMemo(() => {
    const found: string[] = [];
    const codes = validateCustomGrammarLesson(result.lesson);
    const unfinished: string[] = [];
    (Object.keys(result.incomplete) as GrammarMode[]).forEach((mode) =>
      result.incomplete[mode].forEach((n) => unfinished.push(t('exerciseIncomplete', { mode: modeNames[mode], n })))
    );
    if (codes.includes('titleMissing')) found.push(t('grammarProblemTitle'));
    if (codes.includes('imageNotHttps')) found.push(t('grammarProblemImage'));
    found.push(...unfinished);
    // A half-written exercise is already something inside: say which one to finish instead.
    if (codes.includes('nothingInside') && unfinished.length === 0) found.push(t('grammarProblemEmpty'));
    return found;
    // modeNames only changes with the language, which `t` already tracks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, t]);

  const update = (patch: Partial<GrammarForm>) => setForm((current) => ({ ...current, ...patch }));
  const updateCard = (index: number, patch: Partial<GrammarCardForm>) => update({ cards: replaceAt(form.cards, index, patch) });

  // What gets stored is exactly what the app will read, so nothing unusable is kept.
  const save = (): Partial<Draft> | null => {
    if (problems.length > 0) return null;
    const lesson = normalizeCustomGrammarLesson(result.lesson);
    if (!lesson) return null;
    const next: CustomGrammarLesson[] = lessons.some((item) => item.id === lesson.id) ? lessons.map((item) => (item.id === lesson.id ? lesson : item)) : [...lessons, lesson];
    onClose();
    return { grammarLessons: next, ...(onSaved?.(lesson) ?? {}) };
  };

  useEditorRegistration(register, {
    meta: { dirty, canSave: problems.length === 0, blockedReason: problems[0] ?? '', context: 'grammar' },
    save,
    discard: onClose,
  });

  const goBack = () => (dirty ? confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), onClose) : onClose());

  // Adding several at once is all or nothing: if a line is wrong, nothing is added and the author is told which.
  const addQuizLines = (text: string) => {
    const { exercises, bad } = parseQuizText(text);
    if (bad.length) return bad;
    const rows = rowsFromQuizExercises(exercises);
    update({ choice: [...form.choice, ...rows.choice], trueFalse: [...form.trueFalse, ...rows.trueFalse], fill: [...form.fill, ...rows.fill] });
    return [];
  };
  const addReorderLines = (text: string) => {
    const { rows, bad } = parseReorderText(text);
    if (bad.length) return bad;
    update({ reorder: [...form.reorder, ...rows] });
    return [];
  };
  const addTranslateLines = (text: string) => {
    const { exercises, bad } = parseTranslateText(text);
    if (bad.length) return bad;
    update({ translate: [...form.translate, ...rowsFromTranslateExercises(exercises)] });
    return [];
  };

  return (
    <View style={s.page}>
      <BackLink label={t('backToGrammar')} onPress={goBack} />
      <PageHeader
        title={builtIn ? t('adjustTitle', { title: initial.title }) : isNew ? t('newGrammarTitle') : t('editGrammarTitle')}
        description={builtIn ? t('builtInEditNote') : t('answerOnceHint')}
      />

      <Card>
        <FieldLabel text={t('lessonNameLabel')} required />
        <LineInput value={form.title} onChangeText={(title) => update({ title })} maxLength={GRAMMAR_LIMITS.title} placeholder={t('lessonTitlePlaceholder')} name={t('lessonNameLabel')} />
        <FieldLabel text={t('descriptionLabel')} />
        <LineInput value={form.description} onChangeText={(description) => update({ description })} maxLength={GRAMMAR_LIMITS.description} placeholder={t('descriptionPlaceholder')} name={t('descriptionLabel')} />

        {!builtIn && (
          <>
            <FieldLabel text={t('levelLabel')} />
            <View accessibilityRole="radiogroup" accessibilityLabel={t('levelLabel')} style={s.chips}>
              {GRAMMAR_LEVELS.map((level) => (
                <ChoiceChip key={level} label={level} selected={form.level === level} onPress={() => update({ level })} />
              ))}
            </View>

            <FieldLabel text={t('topicLabel')} />
            <HelpText text={t('topicHelp')} />
            <LineInput value={form.topic} onChangeText={(topic) => update({ topic })} maxLength={GRAMMAR_LIMITS.topic} placeholder={t('topicLabel')} name={t('topicLabel')} />
            <View accessibilityRole="radiogroup" accessibilityLabel={t('topicHelp')} style={s.chips}>
              {topicChoices.map((name) => (
                <ChoiceChip key={name} label={name} selected={form.topic === name} onPress={() => update({ topic: name })} />
              ))}
            </View>
          </>
        )}

        <View style={s.slots}>
          <ImageSlot label={t('lessonImage')} hint={t('lessonImageHint')} url={form.imageUrl} maxSide={LESSON_IMAGE_MAX_SIDE} frameStyle={styles.slotSheet} onChange={(imageUrl) => update({ imageUrl })} accent={accent} />
        </View>
      </Card>

      <Card>
        <SectionTitle title={t('cardsLabel')} />
        <HelpText text={t('cardsHelp')} />
        {form.cards.length === 0 && <HelpText text={t('cardsEmpty')} />}
        {form.cards.map((card, index) => (
          <SectionCard
            key={index}
            card={card}
            n={index + 1}
            onChange={(patch) => updateCard(index, patch)}
            onRemove={() => update({ cards: removeAt(form.cards, index) })}
          />
        ))}
        <Button label={t('addCard')} icon="add" variant="outline" onPress={() => update({ cards: [...form.cards, emptyGrammarCard()] })} style={s.alignStart} />
      </Card>

      <View style={s.practice}>
        <SectionTitle title={t('practiceTitle')} />
        <HelpText text={t('practiceHelp')} />

        <ModeCard icon="quiz" title={t('modeQuiz')} description={t('modeQuizDesc')} count={form.choice.length + form.trueFalse.length}>
          <ExerciseList title={t('choiceTitle')} empty={form.choice.length === 0}>
            {form.choice.map((row, index) => (
              <RowBox key={index} title={t('exerciseNumber', { n: index + 1 })} removeLabel={t('removeExercise', { n: index + 1 })} onRemove={() => update({ choice: removeAt(form.choice, index) })}>
                <Field label={t('fieldQuestion')} row={t('exerciseNumber', { n: index + 1 })} value={row.question} onChangeText={(question) => update({ choice: replaceAt(form.choice, index, { question }) })} maxLength={GRAMMAR_LIMITS.text} />
                <Field label={t('fieldCorrect')} row={t('exerciseNumber', { n: index + 1 })} value={row.answer} onChangeText={(answer) => update({ choice: replaceAt(form.choice, index, { answer }) })} maxLength={GRAMMAR_LIMITS.text} />
                {row.wrong.map((wrong, at) => (
                  <View key={at} style={s.inlineRow}>
                    <View style={s.grow}>
                      <Field label={t('fieldWrong', { n: at + 1 })} row={t('exerciseNumber', { n: index + 1 })} value={wrong} onChangeText={(text) => update({ choice: replaceAt(form.choice, index, { wrong: row.wrong.map((item, i) => (i === at ? text : item)) }) })} maxLength={GRAMMAR_LIMITS.text} />
                    </View>
                    {row.wrong.length > 1 && (
                      <IconButton icon="close" label={`${t('remove')}: ${t('fieldWrong', { n: at + 1 })}, ${t('exerciseNumber', { n: index + 1 })}`} onPress={() => update({ choice: replaceAt(form.choice, index, { wrong: removeAt(row.wrong, at) }) })} />
                    )}
                  </View>
                ))}
                {row.wrong.length < MAX_WRONG_ANSWERS && (
                  <Button label={t('addWrong')} icon="add" variant="ghost" small accessibilityLabel={`${t('addWrong')}, ${t('exerciseNumber', { n: index + 1 })}`} onPress={() => update({ choice: replaceAt(form.choice, index, { wrong: [...row.wrong, ''] }) })} style={s.alignStart} />
                )}
              </RowBox>
            ))}
            <Button label={t('addChoice')} icon="add" variant="outline" small onPress={() => update({ choice: [...form.choice, emptyChoiceRow()] })} style={s.alignStart} />
          </ExerciseList>

          <ExerciseList title={t('trueFalseTitle')} empty={form.trueFalse.length === 0}>
            {form.trueFalse.map((row, index) => (
              <RowBox key={index} title={t('exerciseNumber', { n: index + 1 })} removeLabel={`${t('removeExercise', { n: index + 1 })} (${t('trueFalseTitle')})`} onRemove={() => update({ trueFalse: removeAt(form.trueFalse, index) })}>
                <Field label={t('fieldStatement')} row={`${t('trueFalseTitle')} ${index + 1}`} value={row.statement} onChangeText={(statement) => update({ trueFalse: replaceAt(form.trueFalse, index, { statement }) })} maxLength={GRAMMAR_LIMITS.text} />
                <View accessibilityRole="radiogroup" accessibilityLabel={`${t('fieldStatement')} ${index + 1}`} style={s.chips}>
                  <ChoiceChip label={t('trueWord')} selected={row.isTrue} onPress={() => update({ trueFalse: replaceAt(form.trueFalse, index, { isTrue: true }) })} />
                  <ChoiceChip label={t('falseWord')} selected={!row.isTrue} onPress={() => update({ trueFalse: replaceAt(form.trueFalse, index, { isTrue: false }) })} />
                </View>
              </RowBox>
            ))}
            <Button label={t('addTrueFalse')} icon="add" variant="outline" small onPress={() => update({ trueFalse: [...form.trueFalse, emptyTrueFalseRow()] })} style={s.alignStart} />
          </ExerciseList>

          <BulkAdd help={t('bulkQuizHelp')} onAdd={addQuizLines} />
        </ModeCard>

        <ModeCard icon="edit" title={t('modeFill')} description={t('modeFillDesc')} count={form.fill.length}>
          {form.fill.map((row, index) => (
            <RowBox key={index} title={t('exerciseNumber', { n: index + 1 })} removeLabel={`${t('removeExercise', { n: index + 1 })} (${t('modeFill')})`} onRemove={() => update({ fill: removeAt(form.fill, index) })}>
              <Field label={t('fieldSentenceGap')} row={`${t('modeFill')} ${index + 1}`} value={row.sentence} onChangeText={(sentence) => update({ fill: replaceAt(form.fill, index, { sentence }) })} placeholder="She ___ swim." maxLength={GRAMMAR_LIMITS.text} />
              <Field label={t('fieldMissingWord')} row={`${t('modeFill')} ${index + 1}`} value={row.answer} onChangeText={(answer) => update({ fill: replaceAt(form.fill, index, { answer }) })} placeholder="can" maxLength={GRAMMAR_LIMITS.text} />
            </RowBox>
          ))}
          <Button label={t('addFillRow')} icon="add" variant="outline" small onPress={() => update({ fill: [...form.fill, emptyFillRow()] })} style={s.alignStart} />
          <BulkAdd help={t('bulkFillHelp')} onAdd={addQuizLines} />
          {(form.fill.length > 0 || form.choice.some((row) => row.question.includes('___'))) && (
            <Pressable onPress={() => update({ hideFill: !form.hideFill })} style={styles.ruleRow} accessibilityRole="checkbox" accessibilityState={{ checked: !form.hideFill }} accessibilityLabel={t('fillOffered')}>
              <MaterialIcons name={form.hideFill ? 'check-box-outline-blank' : 'check-box'} size={26} color={form.hideFill ? colors.muted : colors.primary} />
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{t('fillOffered')}</Text>
            </Pressable>
          )}
        </ModeCard>

        <ModeCard icon="reorder" title={t('modeReorder')} description={t('modeReorderDesc')} count={form.reorder.length}>
          {form.reorder.length > 0 && <HelpText text={t('blocksHelp')} />}
          {form.reorder.map((row, index) => {
            const blocks = reorderBlocks(row);
            return (
              <RowBox key={index} title={t('exerciseNumber', { n: index + 1 })} removeLabel={`${t('removeExercise', { n: index + 1 })} (${t('modeReorder')})`} onRemove={() => update({ reorder: removeAt(form.reorder, index) })}>
                <Field label={t('fieldBlocks')} row={`${t('modeReorder')} ${index + 1}`} value={row.blocks} onChangeText={(text) => update({ reorder: replaceAt(form.reorder, index, { blocks: text }) })} placeholder={t('blocksPlaceholder')} maxLength={GRAMMAR_LIMITS.text} />
                {blocks.length > 0 && (
                  <View style={s.preview}>
                    <HelpText text={t('blocksPreview')} />
                    <View style={s.chips}>
                      {blocks.map((block, at) => (
                        <View key={at} style={[s.block, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
                          <Text style={[s.blockText, { color: colors.text }]}>{block}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </RowBox>
            );
          })}
          <Button label={t('addReorderRow')} icon="add" variant="outline" small onPress={() => update({ reorder: [...form.reorder, emptyReorderRow()] })} style={s.alignStart} />
          <BulkAdd help={t('bulkReorderHelp')} onAdd={addReorderLines} />
        </ModeCard>

        <ModeCard icon="translate" title={t('modeTranslate')} description={t('modeTranslateDesc')} count={form.translate.length}>
          {form.translate.map((row, index) => (
            <RowBox key={index} title={t('exerciseNumber', { n: index + 1 })} removeLabel={`${t('removeExercise', { n: index + 1 })} (${t('modeTranslate')})`} onRemove={() => update({ translate: removeAt(form.translate, index) })}>
              <Field label={t('fieldFrench')} row={`${t('modeTranslate')} ${index + 1}`} value={row.prompt} onChangeText={(prompt) => update({ translate: replaceAt(form.translate, index, { prompt }) })} maxLength={GRAMMAR_LIMITS.text} />
              <Field label={t('fieldEnglish')} row={`${t('modeTranslate')} ${index + 1}`} value={row.answer} onChangeText={(answer) => update({ translate: replaceAt(form.translate, index, { answer }) })} maxLength={GRAMMAR_LIMITS.text} />
              <Field label={t('fieldExtraWords')} row={`${t('modeTranslate')} ${index + 1}`} value={row.extras} onChangeText={(extras) => update({ translate: replaceAt(form.translate, index, { extras }) })} maxLength={GRAMMAR_LIMITS.text} />
            </RowBox>
          ))}
          <Button label={t('addTranslateRow')} icon="add" variant="outline" small onPress={() => update({ translate: [...form.translate, emptyTranslateRow()] })} style={s.alignStart} />
          <BulkAdd help={t('bulkTranslateHelp')} onAdd={addTranslateLines} />
          {form.translate.length > 0 && (
            <Pressable onPress={() => update({ reorderFromTranslate: !form.reorderFromTranslate })} style={styles.ruleRow} accessibilityRole="checkbox" accessibilityState={{ checked: form.reorderFromTranslate }} accessibilityLabel={t('reorderLabel')}>
              <MaterialIcons name={form.reorderFromTranslate ? 'check-box' : 'check-box-outline-blank'} size={26} color={form.reorderFromTranslate ? colors.primary : colors.muted} />
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{t('reorderLabel')}</Text>
            </Pressable>
          )}
        </ModeCard>
      </View>

      {problems.map((problem) => (
        <Text key={problem} style={[s.problem, { color: tones.error }]}>{problem}</Text>
      ))}
    </View>
  );
}

// One part of the text version: a title, an explanation, a tip, tables and examples.
function SectionCard({ card, n, onChange, onRemove }: { card: GrammarCardForm; n: number; onChange: (patch: Partial<GrammarCardForm>) => void; onRemove: () => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const row = t('sectionNumber', { n });

  return (
    <RowBox title={row} removeLabel={`${t('removeCard')}: ${row}`} onRemove={onRemove}>
      <Field label={t('cardEyebrow')} row={row} value={card.eyebrow} onChangeText={(eyebrow) => onChange({ eyebrow })} maxLength={GRAMMAR_LIMITS.text} />
      <Field label={t('cardParagraph')} row={row} value={card.paragraph} onChangeText={(paragraph) => onChange({ paragraph })} multiline maxLength={GRAMMAR_LIMITS.text} />
      <Field label={t('cardTip')} row={row} value={card.tip} onChangeText={(tip) => onChange({ tip })} maxLength={GRAMMAR_LIMITS.text} />

      {card.tables.map((table, index) => {
        const tableRow = `${row}, ${t('tableNumber', { n: index + 1 })}`;
        return (
          <View key={index} style={[s.nested, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <View style={s.rowHeader}>
              <Text style={[s.rowTitle, { color: colors.text }]}>{t('tableNumber', { n: index + 1 })}</Text>
              <IconButton icon="delete-outline" label={`${t('removeTable')}: ${tableRow}`} onPress={() => onChange({ tables: removeAt(card.tables, index) })} />
            </View>
            <Field label={t('cardTableLabel')} row={tableRow} value={table.label} onChangeText={(label) => onChange({ tables: replaceAt(card.tables, index, { label }) })} maxLength={GRAMMAR_LIMITS.text} />
            <AccentPicker label={`${t('cardTableLabel')}, ${tableRow}`} value={table.accent} onChange={(accent) => onChange({ tables: replaceAt(card.tables, index, { accent }) })} />
            <Field label={t('cardTableRows')} row={tableRow} value={table.rows} onChangeText={(rows) => onChange({ tables: replaceAt(card.tables, index, { rows }) })} multiline maxLength={GRAMMAR_LIMITS.text * GRAMMAR_LIMITS.rows} />
          </View>
        );
      })}
      {card.tables.length < GRAMMAR_LIMITS.columns && (
        <Button label={t('addTable')} icon="table-chart" variant="ghost" small accessibilityLabel={`${t('addTable')}, ${row}`} onPress={() => onChange({ tables: [...card.tables, emptyGrammarTable()] })} style={s.alignStart} />
      )}

      {card.notes.map((note, index) => {
        const noteRow = `${row}, ${t('noteNumber', { n: index + 1 })}`;
        return (
          <View key={index} style={[s.nested, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <View style={s.rowHeader}>
              <Text style={[s.rowTitle, { color: colors.text }]}>{t('noteNumber', { n: index + 1 })}</Text>
              <IconButton icon="delete-outline" label={`${t('removeNote')}: ${noteRow}`} onPress={() => onChange({ notes: removeAt(card.notes, index) })} />
            </View>
            <Field label={t('noteText')} row={noteRow} value={note.text} onChangeText={(text) => onChange({ notes: replaceAt(card.notes, index, { text }) })} multiline maxLength={GRAMMAR_LIMITS.text} />
            <AccentPicker label={`${t('noteLines')}, ${noteRow}`} value={note.accent} onChange={(accent) => onChange({ notes: replaceAt(card.notes, index, { accent }) })} />
            <Field label={t('noteLines')} row={noteRow} value={note.rows} onChangeText={(rows) => onChange({ notes: replaceAt(card.notes, index, { rows }) })} multiline maxLength={GRAMMAR_LIMITS.text * GRAMMAR_LIMITS.rows} />
          </View>
        );
      })}
      {card.notes.length < GRAMMAR_LIMITS.columns && (
        <Button label={t('addNote')} icon="sticky-note-2" variant="ghost" small accessibilityLabel={`${t('addNote')}, ${row}`} onPress={() => onChange({ notes: [...card.notes, emptyGrammarNote()] })} style={s.alignStart} />
      )}

      {card.examples.length > 0 && (
        <>
          <FieldLabel text={t('examplesLabel')} />
          <RichHelp text={t('examplesHelp')} />
        </>
      )}
      {card.examples.map((example, index) => {
        const exampleRow = `${row}, ${t('examplesLabel')} ${index + 1}`;
        return (
          <View key={index} style={[s.nested, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <View style={s.inlineRow}>
              <View style={s.grow}>
                <Field label={t('exampleEnglish')} row={exampleRow} value={example.en} onChangeText={(en) => onChange({ examples: replaceAt(card.examples, index, { en }) })} maxLength={GRAMMAR_LIMITS.text} />
              </View>
              <IconButton icon="close" label={`${t('removeExample', { n: index + 1 })}: ${row}`} onPress={() => onChange({ examples: removeAt(card.examples, index) })} />
            </View>
            <Field label={t('exampleFrench')} row={exampleRow} value={example.fr} onChangeText={(fr) => onChange({ examples: replaceAt(card.examples, index, { fr }) })} maxLength={GRAMMAR_LIMITS.text} />
            <Pressable onPress={() => onChange({ examples: replaceAt(card.examples, index, { correct: !example.correct }) })} style={styles.ruleRow} accessibilityRole="checkbox" accessibilityState={{ checked: !example.correct }} accessibilityLabel={`${t('exampleWrong')}, ${exampleRow}`}>
              <MaterialIcons name={example.correct ? 'check-box-outline-blank' : 'check-box'} size={26} color={example.correct ? colors.muted : colors.primary} />
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{t('exampleWrong')}</Text>
            </Pressable>
          </View>
        );
      })}
      {card.examples.length < GRAMMAR_LIMITS.examples && (
        <Button label={t('addExample')} icon="add" variant="ghost" small accessibilityLabel={`${t('addExample')}, ${row}`} onPress={() => onChange({ examples: [...card.examples, emptyGrammarExample()] })} style={s.alignStart} />
      )}
    </RowBox>
  );
}

// The colour of a table or a box, as five round swatches.
function AccentPicker({ label, value, onChange }: { label: string; value: GrammarTextAccent; onChange: (accent: GrammarTextAccent) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.chips}>
      {(Object.keys(ACCENT_COLOURS) as GrammarTextAccent[]).map((name) => (
        <Pressable
          key={name}
          onPress={() => onChange(name)}
          accessibilityRole="radio"
          accessibilityLabel={`${t(ACCENT_NAMES[name])}, ${label}`}
          accessibilityState={{ checked: value === name }}
          style={[s.swatch, { backgroundColor: ACCENT_COLOURS[name], borderColor: value === name ? colors.text : 'transparent' }]}
        >
          {value === name && <MaterialIcons name="check" size={20} color="#FFFFFF" />}
        </Pressable>
      ))}
    </View>
  );
}

// One practice mode: what it is, how many exercises it has, and the exercises themselves.
function ModeCard({ icon, title, description, count, children }: { icon: string; title: string; description: string; count: number; children: ReactNode }) {
  const { colors } = useTheme();
  const { t } = useStudioText();

  return (
    <Card>
      <View style={s.modeHeader}>
        <View style={[s.modeIcon, { backgroundColor: count > 0 ? colors.primarySoft : colors.surface }]}>
          <MaterialIcons name={icon as any} size={22} color={count > 0 ? colors.primary : colors.muted} />
        </View>
        <View style={s.grow}>
          <Text accessibilityRole="header" style={[s.modeTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.body, { color: colors.muted }]}>{description}</Text>
        </View>
        <Pill text={t('exerciseCount', { count })} tone={count > 0 ? 'primary' : 'neutral'} />
      </View>
      {count === 0 && <HelpText text={t('modeEmpty')} />}
      {children}
    </Card>
  );
}

// A named group of rows inside a mode (Quiz has two: multiple choice and true or false).
function ExerciseList({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={s.list}>
      <Text style={[s.listTitle, { color: empty ? colors.muted : colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

// One exercise, or one section: a numbered box with a way to remove it.
function RowBox({ title, removeLabel, onRemove, children }: { title: string; removeLabel: string; onRemove: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[s.rowBox, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <View style={s.rowHeader}>
        <Text style={[s.rowTitle, { color: colors.text }]}>{title}</Text>
        <IconButton icon="delete-outline" label={removeLabel} onPress={onRemove} />
      </View>
      {children}
    </View>
  );
}

function LineInput({ value, onChangeText, name, placeholder, maxLength, multiline = false }: { value: string; onChangeText: (text: string) => void; name: string; placeholder?: string; maxLength?: number; multiline?: boolean }) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      maxLength={maxLength}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      multiline={multiline}
      style={[styles.input, multiline && s.shortMultiline, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
      accessibilityLabel={name}
    />
  );
}

// A labelled field inside a row. `row` tells a screen reader which exercise it belongs to.
function Field({ label, row, value, onChangeText, placeholder, multiline = false, maxLength }: { label: string; row: string; value: string; onChangeText: (text: string) => void; placeholder?: string; multiline?: boolean; maxLength?: number }) {
  const { colors } = useTheme();
  return (
    <View style={s.field}>
      <Text style={[s.fieldLabel, { color: colors.text }]}>{label}</Text>
      <LineInput value={value} onChangeText={onChangeText} name={`${label}, ${row}`} placeholder={placeholder} maxLength={maxLength} multiline={multiline} />
    </View>
  );
}

// Several exercises typed one per line, for an author who has a list already.
function BulkAdd({ help, onAdd }: { help: string; onAdd: (text: string) => number[] }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [bad, setBad] = useState<number[]>([]);

  if (!open) {
    return <Button label={t('bulkOpen')} icon="playlist-add" variant="ghost" small onPress={() => setOpen(true)} style={s.alignStart} />;
  }

  const close = () => {
    setOpen(false);
    setText('');
    setBad([]);
  };
  const add = () => {
    const failed = onAdd(text);
    if (failed.length) setBad(failed);
    else close();
  };

  return (
    <View style={s.bulk}>
      <HelpText text={help} />
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        placeholderTextColor={colors.muted}
        style={[styles.input, s.bulkInput, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
        accessibilityLabel={`${t('bulkOpen')}: ${help}`}
      />
      {bad.length > 0 && <Text style={[s.problem, { color: tones.error }]}>{t('linesNotUnderstood', { lines: bad.join(', ') })}</Text>}
      <View style={s.chips}>
        <Button label={t('bulkAdd')} icon="add" small disabled={!text.trim()} onPress={add} />
        <Button label={t('bulkClose')} variant="ghost" small onPress={close} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 24 },
  practice: { gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  alignStart: { alignSelf: 'flex-start' },
  // The picture slot sizes itself with flexBasis, so it needs a row to put that on its width.
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  grow: { flex: 1, minWidth: 0 },
  inlineRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 14, fontWeight: '700' },
  shortMultiline: { minHeight: 88, textAlignVertical: 'top' },
  rowBox: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  nested: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowTitle: { fontSize: 15, fontWeight: '800' },
  modeHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  modeIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modeTitle: { fontSize: 18, fontWeight: '800' },
  list: { gap: 10 },
  listTitle: { fontSize: 14, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  preview: { gap: 6 },
  block: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  blockText: { fontSize: 15, fontWeight: '700' },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  bulk: { gap: 10 },
  bulkInput: { minHeight: 140, textAlignVertical: 'top' },
  problem: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
});
