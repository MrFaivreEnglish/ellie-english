import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { GRAMMAR_LEVELS, grammarCategories } from '../../content/lessons/grammarRegistry';
import type { GrammarTextAccent } from '../../types/lessonTypes';
import { normalizeCustomGrammarLesson, validateCustomGrammarLesson, type CustomGrammarLesson } from '../grammar/customGrammar';
import {
  emptyGrammarCard,
  emptyGrammarForm,
  formToLesson,
  lessonToForm,
  parseQuizText,
  parseTranslateText,
  type GrammarCardForm,
  type GrammarForm,
} from '../grammar/grammarDraft';
import { LESSON_IMAGE_MAX_SIDE } from './teacherImages';
import { moveItem, type PackDraft } from './teacherPackLogic';
import { ImageSlot, LessonThumb, lessonImageSource, SectionHeader, useStudioTones } from './StudioParts';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';

type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

const ACCENT_COLOURS: Record<GrammarTextAccent, string> = {
  blue: '#1671B6',
  coral: '#E0644B',
  amber: '#D9962B',
  teal: '#1F9D8F',
  green: '#3E9B4F',
};

// The grammar lessons the owner writes in Studio: explanation cards and exercises, typed as text.
export function OwnerGrammar({ draft, onChange, accent, onEditStart }: { draft: Draft; onChange: OnChange; accent: string; onEditStart?: () => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const lessons = draft.grammarLessons ?? [];
  const [form, setFormState] = useState<GrammarForm | null>(null);
  // Opening the editor starts at its top, not wherever the list was scrolled to.
  const setForm: typeof setFormState = (next) => {
    setFormState(next);
    if (next) onEditStart?.();
  };

  const topicChoices = useMemo(() => {
    const builtIn = grammarCategories.filter((level) => level.group === form?.level).flatMap((level) => level.subcategories.map((sub) => sub.title));
    const own = lessons.filter((lesson) => lesson.level === form?.level).map((lesson) => lesson.topic);
    return [...new Set([...builtIn, ...own])];
  }, [form?.level, lessons]);

  const result = useMemo(() => (form ? formToLesson(form) : null), [form]);
  const problems = useMemo(() => {
    if (!form || !result) return [];
    const found: string[] = [];
    const codes = validateCustomGrammarLesson(result.lesson);
    if (codes.includes('titleMissing')) found.push(t('grammarProblemTitle'));
    if (codes.includes('nothingInside')) found.push(t('grammarProblemEmpty'));
    if (codes.includes('imageNotHttps')) found.push(t('grammarProblemImage'));
    if (result.badQuizLines.length) found.push(`${t('quizLabel')}: ${t('linesNotUnderstood', { lines: result.badQuizLines.join(', ') })}`);
    if (result.badTranslateLines.length) found.push(`${t('translateLabel')}: ${t('linesNotUnderstood', { lines: result.badTranslateLines.join(', ') })}`);
    return found;
  }, [form, result, t]);

  if (!form) {
    return (
      <>
        <SectionHeader title={t('grammarWriteTitle')} subtitle={t('grammarWriteSubtitle')} />
        <Pressable
          onPress={() => setForm(emptyGrammarForm(GRAMMAR_LEVELS[0]))}
          style={[styles.button, styles.buttonAuto, { backgroundColor: accent }]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{t('newGrammarLesson')}</Text>
        </Pressable>
        {lessons.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {lessons.map((lesson, index) => (
              <View key={lesson.id} style={[styles.ownRow, { borderColor: colors.border }]}>
                <LessonThumb source={lessonImageSource(lesson.imageUrl)} icon="spellcheck" />
                <View style={styles.lessonText}>
                  <Pressable onPress={() => setForm(lessonToForm(lesson))} accessible={false}>
                    <Text style={[styles.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
                  </Pressable>
                  <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>
                    {lesson.level} · {lesson.topic} · {t('exercisesUnderstood', { count: lesson.exercises.length + lesson.translateExercises.length })}
                  </Text>
                </View>
                <Pressable
                  onPress={() => onChange({ grammarLessons: moveItem(lessons, index, -1) })}
                  disabled={index === 0}
                  style={[styles.iconButton, { borderColor: colors.border }, index === 0 && styles.disabled]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('moveUp')}: ${lesson.title}`}
                >
                  <MaterialIcons name="arrow-upward" size={20} color={colors.text} />
                </Pressable>
                <Pressable
                  onPress={() => onChange({ grammarLessons: moveItem(lessons, index, 1) })}
                  disabled={index === lessons.length - 1}
                  style={[styles.iconButton, { borderColor: colors.border }, index === lessons.length - 1 && styles.disabled]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('moveDown')}: ${lesson.title}`}
                >
                  <MaterialIcons name="arrow-downward" size={20} color={colors.text} />
                </Pressable>
                <Pressable onPress={() => setForm(lessonToForm(lesson))} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel={`${t('edit')}: ${lesson.title}`}>
                  <Text style={[styles.chipText, { color: colors.text }]}>{t('edit')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => onChange({ grammarLessons: lessons.filter((item) => item.id !== lesson.id) })}
                  style={[styles.smallButton, { borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('remove')}: ${lesson.title}`}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{t('remove')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </>
    );
  }

  const update = (patch: Partial<GrammarForm>) => setForm((current) => (current ? { ...current, ...patch } : current));
  const updateCard = (index: number, patch: Partial<GrammarCardForm>) =>
    setForm((current) => (current ? { ...current, cards: current.cards.map((card, at) => (at === index ? { ...card, ...patch } : card)) } : current));

  const save = () => {
    if (!result || problems.length > 0) return;
    // What gets stored is exactly what the app will read, so nothing unusable is kept.
    const lesson = normalizeCustomGrammarLesson(result.lesson);
    if (!lesson) return;
    const exists = lessons.some((item) => item.id === lesson.id);
    const next: CustomGrammarLesson[] = exists ? lessons.map((item) => (item.id === lesson.id ? lesson : item)) : [...lessons, lesson];
    onChange({ grammarLessons: next });
    setForm(null);
  };

  const input = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }];
  const multiline = [styles.input, styles.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }];
  const quizCount = parseQuizText(form.quiz).exercises.length;
  const translateCount = parseTranslateText(form.translate).exercises.length;

  return (
    <>
      <SectionHeader title={t('grammarWriteTitle')} subtitle={t('answerOnceHint')} />

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TextInput
          value={form.title}
          onChangeText={(title) => update({ title })}
          maxLength={120}
          placeholder={t('lessonTitlePlaceholder')}
          placeholderTextColor={colors.secondaryText}
          style={input}
          accessibilityLabel={t('lessonTitlePlaceholder')}
        />
        <TextInput
          value={form.description}
          onChangeText={(description) => update({ description })}
          maxLength={300}
          placeholder={t('descriptionPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          style={input}
          accessibilityLabel={t('descriptionLabel')}
        />

        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('levelLabel')}</Text>
        <View style={styles.chipRow}>
          {GRAMMAR_LEVELS.map((level) => (
            <Pressable
              key={level}
              onPress={() => update({ level })}
              style={[styles.chip, { borderColor: form.level === level ? accent : colors.border, backgroundColor: form.level === level ? colors.primarySoft : colors.surface }]}
              accessibilityRole="button"
              accessibilityState={{ selected: form.level === level }}
            >
              <Text style={[styles.chipText, { color: colors.text }]}>{level}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('topicLabel')}</Text>
        <TextInput
          value={form.topic}
          onChangeText={(topic) => update({ topic })}
          maxLength={60}
          placeholder={t('topicLabel')}
          placeholderTextColor={colors.secondaryText}
          style={input}
          accessibilityLabel={t('topicLabel')}
        />
        <View style={styles.chipRow}>
          {topicChoices.map((name) => (
            <Pressable
              key={name}
              onPress={() => update({ topic: name })}
              style={[styles.chip, { borderColor: form.topic === name ? accent : colors.border, backgroundColor: form.topic === name ? colors.primarySoft : colors.surface }]}
              accessibilityRole="button"
              accessibilityState={{ selected: form.topic === name }}
            >
              <Text style={[styles.chipText, { color: colors.text }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('topicHelp')}</Text>

        <ImageSlot
          label={t('lessonImage')}
          hint={t('lessonImageHint')}
          url={form.imageUrl}
          maxSide={LESSON_IMAGE_MAX_SIDE}
          frameStyle={styles.slotSheet}
          onChange={(imageUrl) => update({ imageUrl })}
          accent={accent}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('cardsLabel')}</Text>
        {form.cards.map((card, index) => (
          <View key={index} style={[styles.ownRow, { borderColor: colors.border, flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
            <TextInput value={card.eyebrow} onChangeText={(eyebrow) => updateCard(index, { eyebrow })} placeholder={t('cardEyebrow')} placeholderTextColor={colors.secondaryText} style={input} accessibilityLabel={`${t('cardEyebrow')} ${index + 1}`} />
            <TextInput value={card.paragraph} onChangeText={(paragraph) => updateCard(index, { paragraph })} placeholder={t('cardParagraph')} placeholderTextColor={colors.secondaryText} multiline style={multiline} accessibilityLabel={`${t('cardParagraph')} ${index + 1}`} />
            <TextInput value={card.tip} onChangeText={(tip) => updateCard(index, { tip })} placeholder={t('cardTip')} placeholderTextColor={colors.secondaryText} style={input} accessibilityLabel={`${t('cardTip')} ${index + 1}`} />
            <TextInput value={card.tableLabel} onChangeText={(tableLabel) => updateCard(index, { tableLabel })} placeholder={t('cardTableLabel')} placeholderTextColor={colors.secondaryText} style={input} accessibilityLabel={`${t('cardTableLabel')} ${index + 1}`} />
            <View style={styles.chipRow}>
              {(Object.keys(ACCENT_COLOURS) as GrammarTextAccent[]).map((name) => (
                <Pressable
                  key={name}
                  onPress={() => updateCard(index, { tableAccent: name })}
                  style={[styles.chip, { borderColor: card.tableAccent === name ? colors.text : colors.border, backgroundColor: ACCENT_COLOURS[name], width: 34, height: 34 }]}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  accessibilityState={{ selected: card.tableAccent === name }}
                />
              ))}
            </View>
            <TextInput value={card.tableRows} onChangeText={(tableRows) => updateCard(index, { tableRows })} placeholder={t('cardTableRows')} placeholderTextColor={colors.secondaryText} multiline style={multiline} accessibilityLabel={`${t('cardTableRows')} ${index + 1}`} />
            <TextInput value={card.examples} onChangeText={(examples) => updateCard(index, { examples })} placeholder={t('cardExamples')} placeholderTextColor={colors.secondaryText} multiline style={multiline} accessibilityLabel={`${t('cardExamples')} ${index + 1}`} />
            <Pressable
              onPress={() => update({ cards: form.cards.length > 1 ? form.cards.filter((_, at) => at !== index) : [emptyGrammarCard()] })}
              style={[styles.smallButton, { borderColor: colors.border, alignSelf: 'flex-start' }]}
              accessibilityRole="button"
              accessibilityLabel={`${t('removeCard')} ${index + 1}`}
            >
              <Text style={[styles.chipText, { color: colors.text }]}>{t('removeCard')}</Text>
            </Pressable>
          </View>
        ))}
        <Pressable onPress={() => update({ cards: [...form.cards, emptyGrammarCard()] })} style={[styles.button, styles.buttonAuto, { backgroundColor: colors.surface }]} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: colors.text }]}>{t('addCard')}</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('quizLabel')}</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('quizHelp')}</Text>
        <TextInput value={form.quiz} onChangeText={(quiz) => update({ quiz })} multiline numberOfLines={8} style={multiline} accessibilityLabel={t('quizLabel')} />
        <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>{t('exercisesUnderstood', { count: quizCount })}</Text>

        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('translateLabel')}</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('translateHelp')}</Text>
        <TextInput value={form.translate} onChangeText={(translate) => update({ translate })} multiline numberOfLines={8} style={multiline} accessibilityLabel={t('translateLabel')} />
        <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>{t('exercisesUnderstood', { count: translateCount })}</Text>

        <Pressable
          onPress={() => update({ reorder: !form.reorder })}
          style={styles.ruleRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: form.reorder }}
          accessibilityLabel={t('reorderLabel')}
        >
          <MaterialIcons name={form.reorder ? 'check-box' : 'check-box-outline-blank'} size={26} color={form.reorder ? accent : colors.secondaryText} />
          <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{t('reorderLabel')}</Text>
        </Pressable>
      </View>

      {problems.map((problem) => (
        <Text key={problem} style={[styles.label, { color: tones.error }]}>
          {problem}
        </Text>
      ))}
      <View style={styles.buttonRow}>
        <Pressable
          onPress={save}
          disabled={problems.length > 0}
          style={[styles.button, { backgroundColor: accent }, problems.length > 0 && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{lessons.some((item) => item.id === form.id) ? t('saveChanges') : t('addToEllie')}</Text>
        </Pressable>
        <Pressable onPress={() => setForm(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
        </Pressable>
      </View>
    </>
  );
}
