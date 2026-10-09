import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { lessonCategories } from '../../content/lessons/chapterData';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';
import type { ChapterLesson } from '../../content/lessons/lessonTypes';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import {
  emptyBuiltInEdits,
  makeChapterEditId,
  type BuiltInEdits,
  type ChapterEdit,
  type GrammarEdit,
  type VocabularyEdit,
} from '../lessons/builtInEditsSchema';
import { LESSON_IMAGE_MAX_SIDE, THUMBNAIL_MAX_SIDE } from './teacherImages';
import { isWebUrl, parseWordList, wordsToText, type PackDraft } from './teacherPackLogic';
import { LessonLinkPicker, type LinkOption, type StudioLink } from './StudioSections';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import { ImageSlot, LessonThumb, lessonImageSource, ScrollToMe, SectionHeader, useStudioTones } from './StudioParts';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';

type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

const withoutEmpty = <T extends Record<string, unknown>>(record: T, id: string, edit: object | null) => {
  const next: Record<string, any> = { ...record };
  // A field left undefined (a chapter shown again) is no change at all.
  const kept = edit ? Object.fromEntries(Object.entries(edit).filter(([, value]) => value !== undefined)) : {};
  if (Object.keys(kept).length) next[id] = kept;
  else delete next[id];
  return next as T;
};

// One built-in chapter or lesson: its (edited) title, what was changed, and the three actions.
function BuiltInRow({
  title,
  meta,
  thumb,
  icon,
  edited,
  hidden,
  onEdit,
  onToggleHidden,
  onRestore,
  accent,
  selected,
}: {
  title: string;
  meta?: string;
  // The lesson's own picture, shown small at the start of the row.
  thumb?: any;
  icon?: string;
  edited: boolean;
  hidden: boolean;
  onEdit: () => void;
  onToggleHidden: () => void;
  onRestore: () => void;
  accent: string;
  selected: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  return (
    <View style={[styles.ownRow, { borderColor: colors.border, opacity: hidden ? 0.6 : 1 }]}>
      {(thumb !== undefined || icon !== undefined) && <LessonThumb source={thumb} icon={icon} />}
      <View style={styles.lessonText}>
        <Pressable onPress={onEdit} accessible={false}>
          <Text style={[styles.lessonTitle, { color: colors.text }]}>{title}</Text>
        </Pressable>
        <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>
          {[meta, edited ? t('editedPill') : '', hidden ? t('hiddenPill') : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Pressable
        onPress={onEdit}
        style={[styles.smallButton, { borderColor: selected ? accent : colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${t('edit')}: ${title}`}
      >
        <Text style={[styles.chipText, { color: colors.text }]}>{t('edit')}</Text>
      </Pressable>
      <Pressable
        onPress={onToggleHidden}
        style={[styles.smallButton, { borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${hidden ? t('show') : t('hide')}: ${title}`}
      >
        <Text style={[styles.chipText, { color: colors.text }]}>{hidden ? t('show') : t('hide')}</Text>
      </Pressable>
      {edited && (
        <Pressable
          onPress={onRestore}
          style={[styles.smallButton, { borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={`${t('restoreOriginal')}: ${title}`}
        >
          <Text style={[styles.chipText, { color: colors.text }]}>{t('restoreOriginal')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const sameLinks = (a: StudioLink[], b: StudioLink[]) =>
  JSON.stringify(a.map((link) => `${link.target}:${link.lessonId ?? link.lessonTitle}`)) ===
  JSON.stringify(b.map((link) => `${link.target}:${link.lessonId ?? link.lessonTitle}`));

// The vocabulary and grammar lessons a built-in chapter revises with (pronunciation links are not edited here).
const linksOf = (chapter: ChapterLesson): StudioLink[] =>
  (chapter.appLinks ?? [])
    .filter((link) => link.target === 'vocabulary' || link.target === 'grammar')
    .map((link) => ({
      target: link.target as 'vocabulary' | 'grammar',
      lessonTitle: link.lessonTitle,
      ...(link.lessonId ? { lessonId: link.lessonId } : {}),
    }));

// ---- Chapters already in Ellie ------------------------------------------------------------------

export function BuiltInChapters({ draft, onChange, accent }: { draft: Draft; onChange: OnChange; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const edits: BuiltInEdits = draft.builtInEdits ?? emptyBuiltInEdits();
  const [openLevels, setOpenLevels] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<{ id: string; chapter: ChapterLesson } | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [links, setLinks] = useState<StudioLink[]>([]);

  const setEdit = (id: string, edit: ChapterEdit | null) =>
    onChange({ builtInEdits: { ...edits, chapters: withoutEmpty(edits.chapters, id, edit) } });

  const vocabOptions = useMemo<LinkOption[]>(
    () => [
      ...draft.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, hint: lesson.category, thumb: lessonImageSource(lesson.thumbnailUrl) })),
      ...vocabularyCategories
        .flatMap((category) => category.lessons)
        .map((lesson: any) => ({ id: String(lesson.id), title: String(lesson.title), hint: String(lesson.description ?? ''), thumb: getLessonThumbnailSource(lesson) })),
    ],
    [draft.lessons]
  );
  const grammarOptions = useMemo<LinkOption[]>(() => {
    const seen = new Set<string>();
    const options: LinkOption[] = (draft.grammarLessons ?? []).map((lesson) => ({ id: lesson.id, title: lesson.title, hint: lesson.topic, thumb: lessonImageSource(lesson.imageUrl) }));
    options.forEach((option) => seen.add(option.id));
    promotedGrammarLessons.forEach((lesson: any) => {
      const id = String(lesson.id);
      if (seen.has(id)) return;
      seen.add(id);
      options.push({ id, title: String(lesson.title), hint: String(lesson.topic ?? ''), thumb: lessonImageSource(lesson.imageUrl) });
    });
    grammarCategories.forEach((level) =>
      level.subcategories.forEach((sub) =>
        sub.lessons.forEach((lesson: any) => {
          const id = String(lesson.id ?? '');
          if (!id || seen.has(id) || lesson.practiceType === 'vocabulary') return;
          seen.add(id);
          options.push({ id, title: String(lesson.title), hint: sub.title, thumb: lessonImageSource(lesson.imageUrl) });
        })
      )
    );
    return options;
  }, [draft.grammarLessons]);

  const startEdit = (levelTitle: string, chapter: ChapterLesson) => {
    const id = makeChapterEditId(levelTitle, chapter.title);
    const edit = edits.chapters[id];
    setEditing({ id, chapter });
    setTitle(edit?.title ?? chapter.title);
    setUrl(edit?.url ?? chapter.url);
    setLinks(edit?.appLinks ?? linksOf(chapter));
  };

  const trimmedUrl = url.trim();
  const urlProblem = trimmedUrl.length > 0 && !isWebUrl(trimmedUrl);

  const save = () => {
    if (!editing || urlProblem) return;
    const { id, chapter } = editing;
    const next: ChapterEdit = {};
    if (edits.chapters[id]?.hidden) next.hidden = true;
    if (title.trim() && title.trim() !== chapter.title) next.title = title.trim();
    if (trimmedUrl && trimmedUrl !== chapter.url) next.url = trimmedUrl;
    if (!sameLinks(links, linksOf(chapter))) next.appLinks = links;
    setEdit(id, next);
    setEditing(null);
  };

  const editor = editing ? (
        <ScrollToMe style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{editing.chapter.title}</Text>
          <Text style={[styles.label, { color: colors.secondaryText }]}>{t('chapterTitleLabel')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={120}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('chapterTitleLabel')}
          />
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('originalIs', { title: editing.chapter.title })}</Text>
          <Text style={[styles.label, { color: colors.secondaryText }]}>{t('chapterLinkLabel')}</Text>
          <TextInput
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, borderColor: urlProblem ? tones.error : colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('chapterLinkLabel')}
          />
          <LessonLinkPicker label={t('vocabularyTab')} target="vocabulary" options={vocabOptions} links={links} onChange={setLinks} accent={accent} />
          <LessonLinkPicker label={t('grammarTab')} target="grammar" options={grammarOptions} links={links} onChange={setLinks} accent={accent} />
          <View style={styles.buttonRow}>
            <Pressable onPress={save} disabled={urlProblem} style={[styles.button, { backgroundColor: accent }, urlProblem && styles.disabled]} accessibilityRole="button">
              <Text style={styles.buttonText}>{t('saveChanges')}</Text>
            </Pressable>
            <Pressable onPress={() => setEditing(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </ScrollToMe>
  ) : null;

  return (
    <>
      <SectionHeader title={t('builtInChaptersTitle')} subtitle={t('builtInChaptersSubtitle')} />

      {lessonCategories.map((level) => {
        const chapters = level.lessons.filter((lesson) => !lesson.isCustom);
        if (!chapters.length) return null;
        const isOpen = openLevels.has(level.title);
        return (
          <View key={level.title} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Pressable
              onPress={() =>
                setOpenLevels((current) => {
                  const next = new Set(current);
                  if (next.has(level.title)) next.delete(level.title);
                  else next.add(level.title);
                  return next;
                })
              }
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={level.title}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={styles.lessonText}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    {level.icon} {level.title}
                  </Text>
                  <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('levelCount', { count: chapters.length })}</Text>
                </View>
                <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={28} color={colors.secondaryText} />
              </View>
            </Pressable>
            {isOpen &&
              chapters.map((chapter) => {
                const id = makeChapterEditId(level.title, chapter.title);
                const edit = edits.chapters[id];
                return (
                  <View key={id} style={{ gap: 10 }}>
                  <BuiltInRow
                    title={edit?.title ?? chapter.title}
                    edited={!!edit && (!!edit.title || !!edit.url || !!edit.appLinks)}
                    hidden={!!edit?.hidden}
                    selected={editing?.id === id}
                    accent={accent}
                    onEdit={() => startEdit(level.title, chapter)}
                    onToggleHidden={() => setEdit(id, edit?.hidden ? { ...edit, hidden: undefined } : { ...edit, hidden: true })}
                    onRestore={() => {
                      if (editing?.id === id) setEditing(null);
                      setEdit(id, null);
                    }}
                  />
                  {editing?.id === id && editor}
                  </View>
                );
              })}
          </View>
        );
      })}
    </>
  );
}

// ---- Lessons already in Ellie -------------------------------------------------------------------

// A built-in lesson's words as the editor shows them: the groups of a grouped lesson become # groups.
const wordsOf = (lesson: any) => {
  const cards: any[] = Array.isArray(lesson?.flashcards) ? lesson.flashcards : [];
  return cards.flatMap((card) =>
    Array.isArray(card?.words)
      ? card.words.map((word: any) => ({ english: String(word.english), french: String(word.french), group: String(card.category ?? '') }))
      : [{ english: String(card?.english ?? ''), french: String(card?.french ?? '') }]
  );
};

const promotedIds = new Set(promotedVocabularyLessons.map((lesson: any) => String(lesson.id)));

// `kind` shows only vocabulary or only grammar (the owner's Vocabulary and Grammar pages); without it both are offered.
export function BuiltInLessons({ draft, onChange, accent, kind }: { draft: Draft; onChange: OnChange; accent: string; kind?: 'vocabulary' | 'grammar' }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const edits: BuiltInEdits = draft.builtInEdits ?? emptyBuiltInEdits();
  const [chosenTab, setTab] = useState<'vocabulary' | 'grammar'>('vocabulary');
  const tab = kind ?? chosenTab;
  const [sortAZ, setSortAZ] = useState(false);
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState(0);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [wordsText, setWordsText] = useState('');
  const needle = query.trim().toLowerCase();

  const vocabulary = useMemo(
    () =>
      vocabularyCategories
        .map((category) => ({ title: category.title, lessons: category.lessons.filter((lesson: any) => !promotedIds.has(String(lesson.id))) }))
        .filter((category) => category.lessons.length > 0),
    []
  );
  const grammar = useMemo(
    () =>
      grammarCategories.flatMap((level) =>
        level.subcategories.map((sub) => ({ title: sub.title, lessons: sub.lessons.filter((lesson: any) => lesson.id != null) }))
      ),
    []
  );

  const setVocabularyEdit = (id: string, edit: VocabularyEdit | null) =>
    onChange({ builtInEdits: { ...edits, vocabulary: withoutEmpty(edits.vocabulary, id, edit) } });
  const setGrammarEdit = (id: string, edit: GrammarEdit | null) =>
    onChange({ builtInEdits: { ...edits, grammar: withoutEmpty(edits.grammar, id, edit) } });

  const startEdit = (lesson: any) => {
    const id = String(lesson.id);
    setEditingId(id);
    if (tab === 'vocabulary') {
      const edit = edits.vocabulary[id];
      setTitle(edit?.title ?? lesson.title);
      setDescription(edit?.description ?? String(lesson.description ?? ''));
      setDifficulty(edit?.difficulty ?? 0);
      setThumbnailUrl(edit?.thumbnailUrl ?? '');
      setImageUrl(edit?.imageUrl ?? '');
      setWordsText(wordsToText(edit?.flashcards ?? wordsOf(lesson)));
    } else {
      const edit = edits.grammar[id];
      setTitle(edit?.title ?? lesson.title);
      setDescription(edit?.description ?? String(lesson.description ?? ''));
      setImageUrl(edit?.imageUrl ?? '');
    }
  };

  const words = useMemo(() => parseWordList(wordsText), [wordsText]);

  const saveVocabulary = (lesson: any) => {
    const id = String(lesson.id);
    const next: VocabularyEdit = {};
    if (edits.vocabulary[id]?.hidden) next.hidden = true;
    if (title.trim() && title.trim() !== lesson.title) next.title = title.trim();
    if (description.trim() && description.trim() !== String(lesson.description ?? '')) next.description = description.trim();
    if (difficulty) next.difficulty = difficulty;
    if (thumbnailUrl) next.thumbnailUrl = thumbnailUrl;
    if (imageUrl && imageUrl !== lesson.imageUrl) next.imageUrl = imageUrl;
    const original = wordsToText(wordsOf(lesson));
    if (words.length > 0 && wordsToText(words) !== original) next.flashcards = words;
    setVocabularyEdit(id, next);
    setEditingId(null);
  };

  const saveGrammar = (lesson: any) => {
    const id = String(lesson.id);
    const next: GrammarEdit = {};
    if (edits.grammar[id]?.hidden) next.hidden = true;
    if (title.trim() && title.trim() !== lesson.title) next.title = title.trim();
    if (description.trim() && description.trim() !== String(lesson.description ?? '')) next.description = description.trim();
    if (imageUrl && imageUrl !== lesson.imageUrl) next.imageUrl = imageUrl;
    setGrammarEdit(id, next);
    setEditingId(null);
  };

  const byCategory = tab === 'vocabulary' ? vocabulary : grammar;
  const groups = useMemo(
    () =>
      sortAZ
        ? [
            {
              title: t('sortAZ'),
              lessons: byCategory.flatMap((group) => group.lessons).sort((a: any, b: any) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' })),
            },
          ]
        : byCategory,
    [byCategory, sortAZ, t]
  );
  const editingLesson = editingId ? groups.flatMap((group) => group.lessons).find((lesson: any) => String(lesson.id) === editingId) : null;
  const canSaveVocabulary = title.trim().length > 0 && words.length > 0;

  const editor = editingLesson ? (
        <ScrollToMe style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.pageHeading}>
            <LessonThumb
              size={64}
              icon={tab === 'vocabulary' ? 'style' : 'spellcheck'}
              source={
                tab === 'vocabulary'
                  ? thumbnailUrl
                    ? { uri: thumbnailUrl }
                    : getLessonThumbnailSource(editingLesson)
                  : lessonImageSource(imageUrl || (editingLesson as any).imageUrl)
              }
            />
            <Text style={[styles.cardTitle, { color: colors.text, flex: 1 }]}>{(editingLesson as any).title}</Text>
          </View>
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={120}
            placeholder={t('lessonTitlePlaceholder')}
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('lessonTitlePlaceholder')}
          />
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('originalIs', { title: String((editingLesson as any).title) })}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            maxLength={300}
            placeholder={t('descriptionPlaceholder')}
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('descriptionLabel')}
          />
          {tab === 'vocabulary' && (
            <>
              <Text style={[styles.label, { color: colors.secondaryText }]}>{t('difficultyLabel')}</Text>
              <View style={styles.chipRow}>
                {[0, 1, 2, 3].map((level) => (
                  <Pressable
                    key={level}
                    onPress={() => setDifficulty(level)}
                    style={[styles.chip, { borderColor: difficulty === level ? accent : colors.border, backgroundColor: difficulty === level ? colors.primarySoft : colors.surface }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: difficulty === level }}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>{level === 0 ? t('difficultyAsBuilt') : '★'.repeat(level)}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.body, { color: colors.secondaryText }]}>{t('fixWordsHint')}</Text>
              <TextInput
                value={wordsText}
                onChangeText={setWordsText}
                multiline
                numberOfLines={10}
                style={[styles.input, styles.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                accessibilityLabel={t('wordsHint')}
              />
              <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>
                {words.length ? t('wordsFound', { count: words.length }) : t('wordsHint')}
              </Text>
              <Text style={[styles.body, { color: colors.secondaryText }]}>{t('groupsHelp')}</Text>
            </>
          )}
          {tab === 'grammar' && <Text style={[styles.body, { color: colors.secondaryText }]}>{t('grammarEditHint')}</Text>}
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('keepPictureHint')}</Text>
          <View style={styles.slotRow}>
            {tab === 'vocabulary' && (
              <ImageSlot
                label={t('cardPicture')}
                hint={t('cardPictureHint')}
                url={thumbnailUrl}
                maxSide={THUMBNAIL_MAX_SIDE}
                frameStyle={styles.slotThumb}
                onChange={setThumbnailUrl}
                accent={accent}
              />
            )}
            <ImageSlot
              label={t('lessonImage')}
              hint={t('lessonImageHint')}
              url={imageUrl}
              maxSide={LESSON_IMAGE_MAX_SIDE}
              frameStyle={styles.slotSheet}
              onChange={setImageUrl}
              accent={accent}
            />
          </View>
          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => (tab === 'vocabulary' ? saveVocabulary(editingLesson) : saveGrammar(editingLesson))}
              disabled={tab === 'vocabulary' ? !canSaveVocabulary : title.trim().length === 0}
              style={[styles.button, { backgroundColor: accent }, (tab === 'vocabulary' ? !canSaveVocabulary : title.trim().length === 0) && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{t('saveChanges')}</Text>
            </Pressable>
            <Pressable onPress={() => setEditingId(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </ScrollToMe>
  ) : null;

  return (
    <>
      <SectionHeader title={t('builtInLessonsTitle')} subtitle={t('builtInLessonsSubtitle')} />

      <View style={styles.chipRow}>
        {(kind ? [] : (['vocabulary', 'grammar'] as const)).map((name) => (
          <Pressable
            key={name}
            onPress={() => {
              setTab(name);
              setEditingId(null);
            }}
            style={[styles.chip, { borderColor: tab === name ? accent : colors.border, backgroundColor: tab === name ? colors.primarySoft : colors.surface }]}
            accessibilityRole="button"
            accessibilityState={{ selected: tab === name }}
          >
            <Text style={[styles.chipText, { color: colors.text }]}>{name === 'vocabulary' ? t('vocabularyTab') : t('grammarTab')}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.chipRow}>
        {[false, true].map((az) => (
          <Pressable
            key={String(az)}
            onPress={() => setSortAZ(az)}
            style={[styles.chip, { borderColor: sortAZ === az ? accent : colors.border, backgroundColor: sortAZ === az ? colors.primarySoft : colors.surface }]}
            accessibilityRole="button"
            accessibilityState={{ selected: sortAZ === az }}
          >
            <Text style={[styles.chipText, { color: colors.text }]}>{az ? t('sortAZ') : t('sortByCategory')}</Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('searchLessons')}
        placeholderTextColor={colors.secondaryText}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        accessibilityLabel={t('searchLessons')}
      />

      {groups.map((group) => {
        const lessons = group.lessons.filter((lesson: any) => !needle || String(lesson.title).toLowerCase().includes(needle));
        if (!lessons.length) return null;
        return (
          <View key={group.title} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{group.title}</Text>
            {lessons.map((lesson: any) => {
              const id = String(lesson.id);
              const edit = tab === 'vocabulary' ? edits.vocabulary[id] : edits.grammar[id];
              const isEdited = !!edit && Object.keys(edit).some((key) => key !== 'hidden');
              return (
                <View key={id} style={{ gap: 10 }}>
                <BuiltInRow
                  thumb={
                    tab === 'vocabulary'
                      ? (edit as VocabularyEdit | undefined)?.thumbnailUrl
                        ? { uri: (edit as VocabularyEdit).thumbnailUrl }
                        : getLessonThumbnailSource(lesson)
                      : lessonImageSource((edit as GrammarEdit | undefined)?.imageUrl || lesson.imageUrl)
                  }
                  icon={tab === 'vocabulary' ? 'style' : 'spellcheck'}
                  title={(edit as { title?: string } | undefined)?.title ?? String(lesson.title)}
                  edited={isEdited}
                  hidden={!!edit?.hidden}
                  selected={editingId === id}
                  accent={accent}
                  onEdit={() => startEdit(lesson)}
                  onToggleHidden={() => {
                    const next = { ...(edit ?? {}), hidden: edit?.hidden ? undefined : true };
                    if (tab === 'vocabulary') setVocabularyEdit(id, next);
                    else setGrammarEdit(id, next);
                  }}
                  onRestore={() => {
                    if (editingId === id) setEditingId(null);
                    if (tab === 'vocabulary') setVocabularyEdit(id, null);
                    else setGrammarEdit(id, null);
                  }}
                />
                {editingId === id && editor}
                </View>
              );
            })}
          </View>
        );
      })}
      {!groups.some((group) => group.lessons.some((lesson: any) => !needle || String(lesson.title).toLowerCase().includes(needle))) && (
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('nothingFound')}</Text>
      )}
    </>
  );
}
