import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { emptyBuiltInEdits, type BuiltInEdits, type VocabularyEdit } from '../lessons/builtInEditsSchema';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import { LESSON_IMAGE_MAX_SIDE, THUMBNAIL_MAX_SIDE, pickFile } from './teacherImages';
import {
  countLessonWords,
  duplicateLesson,
  groupWords,
  lessonAppStatus,
  makeTeacherLessonId,
  MAX_CHAPTER_LINKS,
  parseWordList,
  wordListProblems,
  wordsToText,
  type PackDraft,
  type TeacherChapter,
  type TeacherLesson,
} from './teacherPackLogic';
import { matchesQuery } from './searchLogic';
import { moveVisible, splitVocabulary, vocabularyIsEdited, withoutAppCopies } from './promotedLogic';
import { builtInWordsOf, layoutOf, setErasedFor, setHiddenFor, setOwnerOnlyFor, setPositions, withoutEmpty } from './builtInEditHelpers';
import { arrangeVocabularyCategories, categoryOrderKey, orderVocabularyCategories, sortByPosition } from '../lessons/builtInEdits';
import { ownerOnlyLessonIds } from './packLibrary';
import { tableToWordText } from './wordTable';
import { useEditorRegistration, type RegisterEditor } from './studioEditor';
import { BuiltInSection, useBuiltInListState, type BuiltInGroup } from './StudioBuiltInList';
import { ImageSlot, LessonThumb, lessonImageSource, useReturnToRow, useStudioTones } from './StudioParts';
import {
  BackLink,
  Button,
  Card,
  ChoiceChip,
  EmptyState,
  FieldLabel,
  HelpText,
  IconButton,
  InfoNote,
  PageHeader,
  Pill,
  RichHelp,
  SectionTitle,
  SelectField,
  WarningBox,
  WarningLine,
  ui,
  type SelectOption,
} from './StudioUI';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';

type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

const STATUS_KEY = { liveOnly: 'statusLiveOnly', inApp: 'statusInApp', changed: 'statusChanged' } as const;
const NEW_CATEGORY = '__new__';
const TEMPLATE_CSV = 'English,French\npea,pois\ncarrot,carotte\nleek,poireau\n';

type PageView = { kind: 'list' } | { kind: 'own'; lessonId: string | null } | { kind: 'adjust'; id: string };

// The Vocabulary page: the lessons the teacher wrote and, for the owner, Ellie's own, which can be adjusted or hidden.
export function VocabularyPage({
  draft,
  onChange,
  accent,
  ownerMode,
  onEditStart,
  register,
  newRequest,
  onNewHandled,
  query,
  onQueryChange,
  showNewButton,
  promoted = promotedVocabularyLessons,
}: {
  draft: Draft;
  onChange: OnChange;
  accent: string;
  // Lessons already promoted into the app (they count as Ellie's own).
  promoted?: any[];
  // The original Ellie: lessons get a category, and Ellie's own lessons can be adjusted.
  ownerMode: boolean;
  onEditStart: () => void;
  register: RegisterEditor;
  newRequest: boolean;
  onNewHandled: () => void;
  query: string;
  onQueryChange: (text: string) => void;
  showNewButton: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const edits: BuiltInEdits = draft.builtInEdits ?? emptyBuiltInEdits();
  const [view, setViewState] = useState<PageView>({ kind: 'list' });
  const editingId = view.kind === 'own' ? view.lessonId : view.kind === 'adjust' ? view.id : null;
  const rowRef = useReturnToRow(editingId);
  const listState = useBuiltInListState();
  const setView = (next: PageView) => {
    setViewState(next);
    if (next.kind !== 'list') onEditStart();
  };
  const newLesson = () => setView({ kind: 'own', lessonId: null });

  useEffect(() => {
    if (!newRequest) return;
    newLesson();
    onNewHandled();
    // Only the request matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newRequest]);

  // Lessons promoted from Studio are always kept for the original Ellie.
  const promotedIds = useMemo(() => ownerOnlyLessonIds(promoted), [promoted]);
  // Ellie's lessons are everything the app holds, the ones promoted from Studio included.
  const builtInLessons = useMemo(() => {
    const byId = new Map<string, any>();
    vocabularyCategories.forEach((category) => category.lessons.forEach((lesson: any) => byId.set(String(lesson.id), lesson)));
    return byId;
  }, []);
  // The owner's lessons the app does not hold yet, and the ones it holds word for word (listed under Ellie's lessons).
  const { yours, inApp } = useMemo(() => (ownerMode ? splitVocabulary(draft.lessons, promoted) : { yours: draft.lessons, inApp: [] as TeacherLesson[] }), [draft.lessons, ownerMode, promoted]);
  const yoursIds = useMemo(() => new Set(yours.map((lesson) => lesson.id)), [yours]);
  // A promoted lesson that is adjusted or hidden loses its live copy: the app lets the copy win otherwise.
  const withoutCopies = (ids: string[]): Partial<Draft> => {
    if (!ownerMode) return {};
    const next = withoutAppCopies(draft.lessons, ids, promoted);
    return next.length === draft.lessons.length ? {} : { lessons: next };
  };

  // The category each lesson is built in, and the categories as students see them after the owner's moves.
  const originalCategory = useMemo(() => {
    const byId = new Map<string, string>();
    vocabularyCategories.forEach((category) => category.lessons.forEach((lesson: any) => byId.set(String(lesson.id), category.title)));
    return byId;
  }, []);
  const arranged = useMemo(() => arrangeVocabularyCategories(vocabularyCategories, edits.vocabulary), [edits.vocabulary]);
  const moveTargets = useMemo(() => {
    // The categories of the app, then the ones made by your own Studio lessons.
    const titles = [
      ...arranged.map((category) => category.title),
      ...vocabularyCategories.map((category) => category.title),
      ...draft.lessons.map((lesson) => String(lesson.category ?? '').trim()).filter(Boolean),
    ];
    const seen = new Set<string>();
    return titles
      .filter((title) => {
        const key = title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((title) => ({ key: title, label: title }));
  }, [arranged, draft.lessons]);
  const moveLesson = (id: string, target: { key: string } | { newName: string }) => {
    const name = 'key' in target ? target.key : target.newName;
    const back = name.trim().toLowerCase() === (originalCategory.get(id) ?? '').toLowerCase();
    // A new category starts the lesson without a place: it shows at the top until the category is ordered.
    onChange({ builtInEdits: { ...edits, vocabulary: withoutEmpty(edits.vocabulary, id, { ...(edits.vocabulary[id] ?? {}), category: back ? undefined : name.trim(), position: undefined }) } });
  };

  // Every category students see, in their order: the ones made only by your own lessons come first, as in the app.
  const categoryOrder = useMemo(() => {
    const known = new Set(arranged.map((category) => category.title.toLowerCase()));
    const own: string[] = [];
    draft.lessons.forEach((lesson) => {
      const title = String(lesson.category ?? '').trim() || 'Custom';
      if (known.has(title.toLowerCase())) return;
      known.add(title.toLowerCase());
      own.push(title);
    });
    const titles = orderVocabularyCategories([...own.map((title) => ({ title })), ...arranged], edits.vocabulary).map((category) => category.title);
    return {
      items: titles.map((title) => ({ key: title, label: title })),
      onReorder: (keys: string[]) => onChange({ builtInEdits: { ...edits, vocabulary: setPositions(edits.vocabulary, keys.map(categoryOrderKey)) } }),
    };
    // onChange and edits change together with edits.vocabulary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arranged, draft.lessons, edits.vocabulary]);

  // Your own lessons by category, as the app lists them: at the top of their category, the last written first.
  const ownByCategory = useMemo(() => {
    const byCategory = new Map<string, TeacherLesson[]>();
    [...yours].reverse().forEach((lesson) => {
      const key = (String(lesson.category ?? '').trim() || 'Custom').toLowerCase();
      byCategory.set(key, [...(byCategory.get(key) ?? []), lesson]);
    });
    return byCategory;
  }, [yours]);

  const groups = useMemo<BuiltInGroup[]>(
    () => {
      const known = new Set(arranged.map((category) => category.title.toLowerCase()));
      const ownOnly = yours
        .map((lesson) => String(lesson.category ?? '').trim() || 'Custom')
        .filter((title) => {
          if (known.has(title.toLowerCase())) return false;
          known.add(title.toLowerCase());
          return true;
        })
        .map((title) => ({ title, lessons: [] as any[] }));
      return orderVocabularyCategories([...ownOnly, ...arranged], edits.vocabulary)
        .map((category) => {
          const items = category.lessons
            .map((lesson: any) => {
              const id = String(lesson.id);
              const edit = edits.vocabulary[id];
              const words = countLessonWords(lesson);
              const from = edit?.category ? originalCategory.get(id) : undefined;
              const meta = [words > 0 ? t('builtInMetaWords', { count: words }) : '', from ? t('movedFrom', { name: from }) : ''].filter(Boolean).join(' · ');
              return {
                id,
                title: edit?.title ?? String(lesson.title),
                meta: meta || undefined,
                hidden: !!edit?.hidden,
                erased: !!edit?.erased,
                edited: vocabularyIsEdited(edit, lesson),
                ownerOnly: !!edit?.ownerOnly || promotedIds.has(id),
                locked: promotedIds.has(id),
                thumb: edit?.thumbnailUrl ? { uri: edit.thumbnailUrl } : getLessonThumbnailSource(lesson),
                icon: 'style',
              };
            });
          const own = (ownByCategory.get(category.title.toLowerCase()) ?? []).map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            hidden: false,
            edited: false,
            own: true,
            thumb: lessonImageSource(lesson.thumbnailUrl),
            icon: 'style',
          }));
          const orderItems = own.length ? sortByPosition([...own, ...items], (item) => edits.vocabulary[item.id]?.position) : undefined;
          return { key: category.title, title: category.title, items, orderItems };
        })
        .filter((group) => group.items.length > 0 || (group.orderItems?.length ?? 0) > 0);
    },
    [arranged, yours, ownByCategory, edits.vocabulary, originalCategory, promotedIds, t]
  );

  if (view.kind === 'own') {
    const lesson = view.lessonId ? draft.lessons.find((item) => item.id === view.lessonId) ?? null : null;
    return (
      <LessonEditor
        lesson={lesson}
        draft={draft}
        ownerMode={ownerMode}
        accent={accent}
        register={register}
        onClose={() => setViewState({ kind: 'list' })}
      />
    );
  }

  if (view.kind === 'adjust') {
    const lesson = builtInLessons.get(view.id);
    if (lesson) {
      return (
        <VocabularyAdjustEditor
          lesson={lesson}
          edits={edits}
          accent={accent}
          register={register}
          withoutCopies={withoutCopies}
          onClose={() => setViewState({ kind: 'list' })}
        />
      );
    }
  }

  return (
    <View style={s.page}>
      <PageHeader
        title={t('navOwnerVocab')}
        description={t('vocabPageDesc')}
        action={showNewButton ? <Button label={t('newLesson')} icon="add" onPress={newLesson} /> : undefined}
      />

      <View style={s.section}>
        <SectionTitle title={t('mineTitle')} count={yours.length} />
        {ownerMode && yours.length > 0 && <InfoNote text={t('promoteHint')} />}
        {inApp.length > 0 && (
          <>
            <InfoNote text={t('copiesInApp', { count: inApp.length })} />
            <Button
              label={t('clearInApp', { count: inApp.length })}
              variant="outline"
              small
              style={s.alignStart}
              onPress={() => confirmDestructive(t('clearInAppTitle'), t('clearInAppBody'), () => onChange({ lessons: withoutAppCopies(draft.lessons, inApp.map((lesson) => lesson.id), promoted) }))}
            />
          </>
        )}
        {yours.length === 0 ? (
          <EmptyState icon="style" title={t('emptyVocabTitle')} body={t('emptyVocabBody')} actionLabel={t('emptyVocabAction')} onAction={newLesson} />
        ) : (
          <Card style={s.listCard}>
            {yours.map((lesson, index) =>
              !matchesQuery(lesson.title, query) ? null : (
                <View key={lesson.id} ref={rowRef(lesson.id)} style={[s.row, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                  <LessonThumb source={lessonImageSource(lesson.thumbnailUrl)} icon="style" size={44} />
                  <View style={s.rowText}>
                    <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{lesson.title}</Text>
                    <Text style={[s.rowMeta, { color: colors.muted }]}>
                      {[
                        ownerMode ? lesson.category : '',
                        t('words', { count: lesson.flashcards.length }),
                        lesson.difficulty ? '★'.repeat(lesson.difficulty) : '',
                        ownerMode ? t(STATUS_KEY[lessonAppStatus(lesson, promoted)]) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <View style={s.rowActions}>
                    <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${lesson.title}`} disabled={index === 0} onPress={() => onChange({ lessons: moveVisible(draft.lessons, lesson.id, -1, (item) => yoursIds.has(item.id)) })} />
                    <IconButton icon="arrow-downward" label={`${t('moveDown')}: ${lesson.title}`} disabled={index === yours.length - 1} onPress={() => onChange({ lessons: moveVisible(draft.lessons, lesson.id, 1, (item) => yoursIds.has(item.id)) })} />
                    <Button label={t('edit')} variant="outline" small onPress={() => setView({ kind: 'own', lessonId: lesson.id })} accessibilityLabel={`${t('edit')}: ${lesson.title}`} />
                    <IconButton icon="content-copy" label={`${t('duplicate')}: ${lesson.title}`} onPress={() => onChange({ lessons: duplicateLesson(draft.lessons, lesson.id, t('copySuffix')) })} />
                    <IconButton icon="delete-outline" label={`${t('remove')}: ${lesson.title}`} onPress={() => onChange({ lessons: draft.lessons.filter((item) => item.id !== lesson.id), ...(edits.vocabulary[lesson.id] ? { builtInEdits: { ...edits, vocabulary: withoutEmpty(edits.vocabulary, lesson.id, null) } } : {}) })} />
                  </View>
                </View>
              )
            )}
          </Card>
        )}
      </View>

      {ownerMode && (
        <BuiltInSection
          title={t('builtInLessonsTitle')}
          kind="lessons"
          groups={groups}
          query={query}
          onQueryChange={onQueryChange}
          filterPlaceholder={t('filterVocabulary')}
          rowRef={rowRef}
          state={listState}
          onAdjust={(id) => setView({ kind: 'adjust', id })}
          onSetHidden={(ids, hidden) => onChange({ builtInEdits: { ...edits, vocabulary: setHiddenFor(edits.vocabulary, ids, hidden) }, ...withoutCopies(ids) })}
          onSetErased={(ids, erased) => onChange({ builtInEdits: { ...edits, vocabulary: setErasedFor(edits.vocabulary, ids, erased) }, ...withoutCopies(ids) })}
          onSetOwnerOnly={(ids, ownerOnly) => onChange({ builtInEdits: { ...edits, vocabulary: setOwnerOnlyFor(edits.vocabulary, ids, ownerOnly) } })}
          onRestore={(id) => onChange({ builtInEdits: { ...edits, vocabulary: withoutEmpty(edits.vocabulary, id, layoutOf(edits.vocabulary[id])) } })}
          move={{ targets: moveTargets, newLabel: t('newCategoryName'), onMove: moveLesson }}
          onReorder={(_key, ids) => onChange({ builtInEdits: { ...edits, vocabulary: setPositions(edits.vocabulary, ids) } })}
          groupOrder={categoryOrder}
        />
      )}
    </View>
  );
}

// ---- The words, as the students will see them -------------------------------------------------------

const PREVIEW_LIMIT = 150;

function WordPreview({ text }: { text: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const words = useMemo(() => parseWordList(text), [text]);
  const problems = useMemo(() => wordListProblems(text), [text]);
  const groups = useMemo(() => groupWords(words), [words]);
  const titled = groups.filter((group) => group.name).length;
  const summary = [t('previewWords', { count: words.length }), titled > 0 ? t('previewGroups', { count: titled }) : ''].filter(Boolean).join(' · ');
  let shown = 0;

  return (
    <Card style={s.preview}>
      <View style={s.previewHead}>
        <Text accessibilityRole="header" {...({ 'aria-level': 2 } as object)} style={[s.previewTitle, { color: colors.text }]}>{t('previewTitle')}</Text>
        <Pill text={summary} tone="primary" />
      </View>

      {problems.length > 0 && (
        <WarningBox>
          {problems.slice(0, 8).map((problem) => (
            <WarningLine key={problem.line} text={t(problem.reason === 'noFrench' ? 'lineNoFrench' : 'lineNoEnglish', { line: problem.line, text: problem.text })} />
          ))}
          {problems.length > 8 && <WarningLine text={t('previewMore', { count: problems.length - 8 })} />}
        </WarningBox>
      )}

      {words.length === 0 ? (
        <Text style={[ui.help, { color: colors.muted }]}>{t('previewEmpty')}</Text>
      ) : (
        groups.map((group) => {
          const room = Math.max(0, PREVIEW_LIMIT - shown);
          const list = group.words.slice(0, room);
          shown += list.length;
          if (list.length === 0) return null;
          return (
            <View key={group.name || '_'} style={s.group}>
              <View style={s.groupHead}>
                <Text accessibilityRole="header" {...({ 'aria-level': 3 } as object)} style={[s.groupTitle, { color: colors.text }]}>{group.name || t('previewUngrouped')}</Text>
                <Text style={[s.groupCount, { color: colors.muted }]}>{group.words.length}</Text>
              </View>
              <View style={s.pairs}>
                {list.map((word, index) => (
                  <View key={`${word.english}-${index}`} style={[s.pair, { borderBottomColor: colors.divider }]}>
                    <Text style={[s.english, { color: colors.text }]} numberOfLines={1}>{word.english}</Text>
                    <Text style={[s.french, { color: colors.secondaryText }]} numberOfLines={1}>{word.french}</Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })
      )}
      {words.length > PREVIEW_LIMIT && <Text style={[ui.help, { color: colors.muted }]}>{t('previewMore', { count: words.length - PREVIEW_LIMIT })}</Text>}
    </Card>
  );
}

// The textarea, the help above it and the import: shared by the new-lesson editor and the one for Ellie's lessons.
function WordsField({
  text,
  onChangeText,
  hasHelpAbove = true,
}: {
  text: string;
  onChangeText: (text: string) => void;
  hasHelpAbove?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const importFile = async () => {
    setNote(null);
    try {
      const file = await pickFile('.csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values');
      if (!file) return;
      const imported = tableToWordText(await file.text());
      const count = parseWordList(imported).length;
      if (count === 0) {
        setNote({ text: t('importEmpty'), error: true });
        return;
      }
      onChangeText(text.trim() ? `${text.replace(/\s+$/, '')}\n${imported}` : imported);
      setNote({ text: t('importDone', { count }), error: false });
    } catch (caught) {
      setNote({ text: caught instanceof Error ? caught.message : t('somethingWrong'), error: true });
    }
  };

  const templateProps = { href: `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`, hrefAttrs: { download: 'ellie-vocabulary-template.csv' } } as object;

  return (
    <View style={s.wordsField}>
      <FieldLabel text={t('wordsLabel')} required />
      {hasHelpAbove && <RichHelp text={t('wordsFormatHelp')} />}
      <TextInput
        value={text}
        onChangeText={onChangeText}
        placeholder={t('wordsPlaceholder')}
        placeholderTextColor={colors.muted}
        multiline
        numberOfLines={12}
        accessibilityLabel={t('wordsLabel')}
        style={[styles.input, s.textarea, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
      />
      <View style={s.importRow}>
        {Platform.OS === 'web' && <Button label={t('importFile')} icon="upload-file" variant="outline" small onPress={importFile} />}
        <Text style={[ui.help, { color: colors.muted, flexShrink: 1 }]}>{t('csvHelp')}</Text>
        {Platform.OS === 'web' && (
          <View accessibilityRole="link" accessibilityLabel={t('downloadTemplate')} {...templateProps} style={s.templateLink}>
            <MaterialIcons name="download" size={18} color={colors.link} />
            <Text style={[s.templateText, { color: colors.link }]}>{t('downloadTemplate')}</Text>
          </View>
        )}
      </View>
      {!!note && <Text style={[ui.help, { color: note.error ? tones.error : colors.text, fontWeight: '700' }]}>{note.text}</Text>}
    </View>
  );
}

// ---- Writing or changing one of the teacher's own lessons --------------------------------------------

function LessonEditor({
  lesson,
  draft,
  ownerMode,
  accent,
  register,
  onClose,
}: {
  lesson: TeacherLesson | null;
  draft: Draft;
  ownerMode: boolean;
  accent: string;
  register: RegisterEditor;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const lessonId = lesson?.id ?? null;

  // The chapter that already links this lesson, if any.
  const linkedChapter = useMemo(
    () => (lessonId ? draft.chapters.find((chapter) => (chapter.appLinks ?? []).some((link) => link.target === 'vocabulary' && link.lessonId === lessonId))?.id ?? '' : ''),
    // The lesson's own chapter when the editor opens; later changes to chapters do not move the select.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const start = useRef({
    title: lesson?.title ?? '',
    category: ownerMode ? lesson?.category ?? '' : '',
    chapterId: linkedChapter,
    text: lesson ? wordsToText(lesson.flashcards) : '',
    difficulty: lesson?.difficulty ?? 0,
    description: lesson?.description ?? '',
    thumbnailUrl: lesson?.thumbnailUrl ?? '',
    imageUrl: lesson?.imageUrl ?? '',
  });
  const [title, setTitle] = useState(start.current.title);
  const [category, setCategory] = useState(start.current.category);
  const [newCategory, setNewCategory] = useState(false);
  const [chapterId, setChapterId] = useState(start.current.chapterId);
  const [text, setText] = useState(start.current.text);
  const [difficulty, setDifficulty] = useState(start.current.difficulty);
  const [description, setDescription] = useState(start.current.description);
  const [thumbnailUrl, setThumbnailUrl] = useState(start.current.thumbnailUrl);
  const [imageUrl, setImageUrl] = useState(start.current.imageUrl);
  const words = useMemo(() => parseWordList(text), [text]);

  const dirty =
    title !== start.current.title ||
    category !== start.current.category ||
    chapterId !== start.current.chapterId ||
    text !== start.current.text ||
    difficulty !== start.current.difficulty ||
    description !== start.current.description ||
    thumbnailUrl !== start.current.thumbnailUrl ||
    imageUrl !== start.current.imageUrl;

  // Headings students already know (Ellie's categories), plus any the owner added.
  const categoryChoices = useMemo(() => {
    const names = [...vocabularyCategories.map((entry) => entry.title), ...draft.lessons.map((item) => item.category)];
    return [...new Set(names.filter(Boolean))];
  }, [draft.lessons]);
  const categoryOptions: SelectOption[] = [...categoryChoices.map((name) => ({ id: name, label: name })), { id: NEW_CATEGORY, label: t('categoryNew') }];

  const chapterLabel = (chapter: TeacherChapter) => `${chapter.categoryTitle} · ${chapter.title}`;
  const chapterOptions: SelectOption[] = [
    { id: '', label: t('chapterNone') },
    ...draft.chapters.map((chapter) => {
      const full = (chapter.appLinks ?? []).length >= MAX_CHAPTER_LINKS && chapter.id !== start.current.chapterId;
      return { id: chapter.id, label: full ? t('chapterFullSuffix', { title: chapterLabel(chapter) }) : chapterLabel(chapter), disabled: full };
    }),
  ];

  // Taking the lesson out of a chapter that holds nothing else would leave that chapter empty, and an empty chapter is dropped.
  const leaving = start.current.chapterId && chapterId !== start.current.chapterId ? draft.chapters.find((chapter) => chapter.id === start.current.chapterId) : undefined;
  const wouldEmpty = !!leaving && !leaving.url && (leaving.appLinks ?? []).length <= 1;

  const canSave = title.trim().length > 0 && words.length > 0 && !wouldEmpty;
  const blockedReason = !title.trim() ? t('hintTitle') : words.length === 0 ? t('hintWords') : wouldEmpty ? t('chapterLastLink') : '';

  const save = (): Partial<Draft> | null => {
    if (!canSave) return null;
    const id = lessonId ?? makeTeacherLessonId();
    const base = {
      title: title.trim(),
      description: description.trim(),
      flashcards: words,
      thumbnailUrl,
      imageUrl,
    };
    const entry: TeacherLesson = lesson
      ? { ...lesson, ...base, difficulty: difficulty || undefined, ...(ownerMode ? { category: category.trim() || 'Custom' } : {}) }
      : { id, ...base, category: ownerMode ? category.trim() || 'Custom' : 'Class lessons', ...(difficulty ? { difficulty } : {}), createdAt: new Date().toISOString() };
    const lessons = lesson ? draft.lessons.map((item) => (item.id === id ? entry : item)) : [...draft.lessons, entry];

    // The chapter link: the chosen chapter holds the lesson, the others do not, and every link carries the lesson's title.
    const isThis = (link: { target: string; lessonId?: string }) => link.target === 'vocabulary' && link.lessonId === id;
    const chapters = draft.chapters.map((chapter) => {
      const links = chapter.appLinks ?? [];
      const has = links.some(isThis);
      if (chapter.id === chapterId) {
        const next = has ? links.map((link) => (isThis(link) ? { ...link, lessonTitle: entry.title } : link)) : [...links, { target: 'vocabulary' as const, lessonTitle: entry.title, lessonId: id }];
        return { ...chapter, appLinks: next };
      }
      if (has) {
        const rest = links.filter((link) => !isThis(link));
        const { appLinks: _old, ...others } = chapter;
        return rest.length ? { ...chapter, appLinks: rest } : others;
      }
      return chapter;
    });
    const chaptersChanged = JSON.stringify(chapters) !== JSON.stringify(draft.chapters);

    onClose();
    return chaptersChanged ? { lessons, chapters } : { lessons };
  };

  useEditorRegistration(register, { meta: { dirty, canSave, blockedReason, context: 'lesson' }, save, discard: onClose });

  const goBack = () => (dirty ? confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), onClose) : onClose());
  const input = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }];
  const showNewCategory = ownerMode && (newCategory || (!!category && !categoryChoices.includes(category)));

  return (
    <View style={s.page}>
      <BackLink label={t('backToVocabulary')} onPress={goBack} />
      <PageHeader title={lesson ? t('editVocabTitle') : t('newVocabTitle')} />

      <View style={s.columns}>
        <Card style={s.formColumn}>
          <View style={s.nameRow}>
            <View style={s.nameField}>
              <FieldLabel text={t('lessonNameLabel')} required />
              <TextInput
                value={title}
                onChangeText={setTitle}
                maxLength={120}
                placeholder={t('lessonTitlePlaceholder')}
                placeholderTextColor={colors.muted}
                style={input}
                accessibilityLabel={t('lessonNameLabel')}
              />
            </View>
            <View style={s.selectField}>
              <FieldLabel text={t('chapterOptionalLabel')} />
              <SelectField label={t('chapterOptionalLabel')} value={chapterId} options={chapterOptions} onChange={setChapterId} placeholder={t('chapterPlaceholder')} />
            </View>
            {ownerMode && (
              <View style={s.selectField}>
                <FieldLabel text={t('categoryLabel')} />
                <SelectField
                  label={t('categoryLabel')}
                  value={showNewCategory ? NEW_CATEGORY : category}
                  options={categoryOptions}
                  placeholder={t('categoryPlaceholder')}
                  onChange={(id) => {
                    if (id === NEW_CATEGORY) {
                      setNewCategory(true);
                      setCategory('');
                    } else {
                      setNewCategory(false);
                      setCategory(id);
                    }
                  }}
                />
              </View>
            )}
          </View>
          {showNewCategory && (
            <TextInput
              value={category}
              onChangeText={setCategory}
              maxLength={60}
              placeholder={t('categoryNewPlaceholder')}
              placeholderTextColor={colors.muted}
              style={input}
              accessibilityLabel={t('categoryNewPlaceholder')}
            />
          )}
          {ownerMode && <HelpText text={t('categoryHelp')} />}

          <WordsField text={text} onChangeText={setText} />
        </Card>

        <View style={s.previewColumn}>
          <WordPreview text={text} />
        </View>
      </View>

      <Card>
        <SectionTitle title={t('detailsTitle')} />
        <FieldLabel text={t('descriptionLabel')} />
        <TextInput value={description} onChangeText={setDescription} maxLength={300} placeholder={t('descriptionPlaceholder')} placeholderTextColor={colors.muted} style={input} accessibilityLabel={t('descriptionLabel')} />
        <FieldLabel text={t('difficultyLabel')} />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('difficultyLabel')} style={s.chips}>
          {[0, 1, 2, 3].map((level) => (
            <ChoiceChip key={level} label={level === 0 ? t('difficultyNone') : '★'.repeat(level)} selected={difficulty === level} onPress={() => setDifficulty(level)} />
          ))}
        </View>
        <HelpText text={t('difficultyHelp')} />
        <View style={s.slots}>
          <ImageSlot label={t('cardPicture')} hint={t('cardPictureHint')} url={thumbnailUrl} maxSide={THUMBNAIL_MAX_SIDE} frameStyle={styles.slotThumb} onChange={setThumbnailUrl} accent={accent} />
          <ImageSlot label={t('lessonImage')} hint={t('lessonImageHint')} url={imageUrl} maxSide={LESSON_IMAGE_MAX_SIDE} frameStyle={styles.slotSheet} onChange={setImageUrl} accent={accent} />
        </View>
      </Card>
    </View>
  );
}

// ---- Adjusting one of Ellie's own vocabulary lessons -------------------------------------------------

function VocabularyAdjustEditor({
  lesson,
  edits,
  accent,
  register,
  withoutCopies,
  onClose,
}: {
  lesson: any;
  edits: BuiltInEdits;
  accent: string;
  register: RegisterEditor;
  // What else changes with the adjustment: the live copy of a promoted lesson goes.
  withoutCopies: (ids: string[]) => Partial<Draft>;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const id = String(lesson.id);
  const edit = edits.vocabulary[id];
  const start = useRef({
    title: edit?.title ?? String(lesson.title),
    description: edit?.description ?? String(lesson.description ?? ''),
    difficulty: edit?.difficulty ?? 0,
    thumbnailUrl: edit?.thumbnailUrl ?? '',
    imageUrl: edit?.imageUrl ?? '',
    text: wordsToText(edit?.flashcards ?? builtInWordsOf(lesson)),
  });
  const [title, setTitle] = useState(start.current.title);
  const [description, setDescription] = useState(start.current.description);
  const [difficulty, setDifficulty] = useState(start.current.difficulty);
  const [thumbnailUrl, setThumbnailUrl] = useState(start.current.thumbnailUrl);
  const [imageUrl, setImageUrl] = useState(start.current.imageUrl);
  const [text, setText] = useState(start.current.text);
  const words = useMemo(() => parseWordList(text), [text]);
  const dirty = (Object.keys(start.current) as Array<keyof typeof start.current>).some((key) => ({ title, description, difficulty, thumbnailUrl, imageUrl, text })[key] !== start.current[key]);
  const canSave = title.trim().length > 0 && words.length > 0;

  const save = (): Partial<Draft> | null => {
    if (!canSave) return null;
    // Where the lesson is listed and its place there stay as they are.
    const next: VocabularyEdit = { ...layoutOf(edit) };
    if (edit?.hidden) next.hidden = true;
    if (edit?.ownerOnly) next.ownerOnly = true;
    if (title.trim() !== lesson.title) next.title = title.trim();
    if (description.trim() && description.trim() !== String(lesson.description ?? '')) next.description = description.trim();
    if (difficulty) next.difficulty = difficulty;
    if (thumbnailUrl) next.thumbnailUrl = thumbnailUrl;
    if (imageUrl && imageUrl !== lesson.imageUrl) next.imageUrl = imageUrl;
    if (words.length > 0 && wordsToText(words) !== wordsToText(builtInWordsOf(lesson))) next.flashcards = words;
    onClose();
    return { builtInEdits: { ...edits, vocabulary: withoutEmpty(edits.vocabulary, id, next) }, ...withoutCopies([id]) };
  };

  useEditorRegistration(register, {
    meta: { dirty, canSave, blockedReason: !title.trim() ? t('hintTitle') : t('hintWords'), context: 'adjust' },
    save,
    discard: onClose,
  });

  const goBack = () => (dirty ? confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), onClose) : onClose());
  const input = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }];

  return (
    <View style={s.page}>
      <BackLink label={t('backToVocabulary')} onPress={goBack} />
      <PageHeader title={t('adjustTitle', { title: String(lesson.title) })} description={t('adjustDescription')} />

      <View style={s.columns}>
        <Card style={s.formColumn}>
          <FieldLabel text={t('lessonNameLabel')} required />
          <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder={t('lessonTitlePlaceholder')} placeholderTextColor={colors.muted} style={input} accessibilityLabel={t('lessonNameLabel')} />
          <HelpText text={t('originalIs', { title: String(lesson.title) })} />
          <WordsField text={text} onChangeText={setText} />
          <HelpText text={t('fixWordsHint')} />
        </Card>
        <View style={s.previewColumn}>
          <WordPreview text={text} />
        </View>
      </View>

      <Card>
        <SectionTitle title={t('detailsTitle')} />
        <FieldLabel text={t('descriptionLabel')} />
        <TextInput value={description} onChangeText={setDescription} maxLength={300} placeholder={t('descriptionPlaceholder')} placeholderTextColor={colors.muted} style={input} accessibilityLabel={t('descriptionLabel')} />
        <FieldLabel text={t('difficultyLabel')} />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('difficultyLabel')} style={s.chips}>
          {[0, 1, 2, 3].map((level) => (
            <ChoiceChip key={level} label={level === 0 ? t('difficultyAsBuilt') : '★'.repeat(level)} selected={difficulty === level} onPress={() => setDifficulty(level)} />
          ))}
        </View>
        <HelpText text={t('keepPictureHint')} />
        <View style={s.slots}>
          <ImageSlot label={t('cardPicture')} hint={t('cardPictureHint')} url={thumbnailUrl} maxSide={THUMBNAIL_MAX_SIDE} frameStyle={styles.slotThumb} onChange={setThumbnailUrl} accent={accent} />
          <ImageSlot label={t('lessonImage')} hint={t('lessonImageHint')} url={imageUrl} maxSide={LESSON_IMAGE_MAX_SIDE} frameStyle={styles.slotSheet} onChange={setImageUrl} accent={accent} />
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 24 },
  section: { gap: 14 },
  alignStart: { alignSelf: 'flex-start' },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, flexWrap: 'wrap' },
  rowText: { flex: 1, flexBasis: 200, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMeta: { fontSize: 13 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' },
  formColumn: { flexGrow: 3, flexShrink: 1, flexBasis: 420, minWidth: 0 },
  previewColumn: { flexGrow: 2, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  nameField: { flexGrow: 2, flexShrink: 1, flexBasis: 220, gap: 6 },
  selectField: { flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: 6 },
  wordsField: { gap: 8 },
  textarea: { minHeight: 240, textAlignVertical: 'top', fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', default: 'monospace' }), fontSize: 14, lineHeight: 22 },
  importRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  templateLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  templateText: { fontSize: 14, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },

  preview: { gap: 12 },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  previewTitle: { fontSize: 18, fontWeight: '800' },
  group: { gap: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupTitle: { fontSize: 15, fontWeight: '800' },
  groupCount: { fontSize: 13, fontWeight: '700' },
  pairs: { flexDirection: 'column' },
  pair: { flexDirection: 'row', gap: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  english: { flex: 1, fontSize: 14, fontWeight: '700' },
  french: { flex: 1, fontSize: 14 },
});
