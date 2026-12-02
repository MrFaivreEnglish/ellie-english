import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
import { lessonCategories } from '../../content/lessons/chapterData';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import type { ChapterLesson } from '../../content/lessons/lessonTypes';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { emptyBuiltInEdits, makeChapterEditId, makeLevelEditId, type BuiltInEdits, type ChapterEdit } from '../lessons/builtInEditsSchema';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import {
  isPinnedChapter,
  isWebUrl,
  makeTeacherChapterId,
  MAX_CHAPTER_LINKS,
  moveChapter,
  moveItem,
  renameLevel,
  renumberChapters,
  type PackDraft,
  type TeacherChapter,
} from './teacherPackLogic';
import { matchesQuery } from './searchLogic';
import { teacherLibraryCategories } from './packLibrary';
import { useKeptForOwner } from './studioOwnerOnly';
import { chapterIsEdited } from './promotedLogic';
import { setHiddenFor, setPositions, withoutEmpty } from './builtInEditHelpers';
import { sortByPosition } from '../lessons/builtInEdits';
import { useEditorRegistration, type RegisterEditor } from './studioEditor';
import { BuiltInSection, useBuiltInListState, type BuiltInGroup } from './StudioBuiltInList';
import { LessonThumb, lessonImageSource, useReturnToRow, useStudioTones } from './StudioParts';
import {
  BackLink,
  Button,
  Card,
  ChoiceChip,
  EmptyState,
  HelpText,
  IconButton,
  PageHeader,
  Pill,
  SearchField,
  Segmented,
  SectionTitle,
  ui,
} from './StudioUI';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';

type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;
export type ChapterLink = NonNullable<TeacherChapter['appLinks']>[number];
type LinkOption = { id: string; title: string; hint: string; thumb?: any };

// The levels a teacher usually picks from when their own Ellie has no chapter yet.
const STANDARD_LEVELS = ['6e', '5e', '4e', '3e'];
const isLevel = (name: string) => /^\d(e|A)$/.test(name.trim());
const linkKey = (link: ChapterLink) => `${link.target}:${link.lessonId ?? link.lessonTitle}`;

const sameLinks = (a: ChapterLink[], b: ChapterLink[]) => JSON.stringify(a.map(linkKey)) === JSON.stringify(b.map(linkKey));

// The vocabulary and grammar lessons a built-in chapter revises with (pronunciation links are not edited here).
const linksOf = (chapter: ChapterLesson): ChapterLink[] =>
  (chapter.appLinks ?? [])
    .filter((link) => link.target === 'vocabulary' || link.target === 'grammar')
    .map((link) => ({
      target: link.target as 'vocabulary' | 'grammar',
      lessonTitle: link.lessonTitle,
      ...(link.lessonId ? { lessonId: link.lessonId } : {}),
    }));

// The lessons a chapter can link to: for a teacher, the library lessons they picked, their own, and the grammar topics
// they left on; for the owner, everything (own, built-in, promoted).
const useLinkOptions = (draft: Draft, ownerMode: boolean) => {
  const kept = useKeptForOwner();
  const vocabulary = useMemo<LinkOption[]>(() => {
    const library = (ownerMode ? vocabularyCategories : teacherLibraryCategories(vocabularyCategories, kept.vocabulary))
      .flatMap((category) => category.lessons)
      .filter((lesson: any) => ownerMode || draft.libraryIds.includes(String(lesson.id)))
      .map((lesson: any) => ({ id: String(lesson.id), title: String(lesson.title), hint: String(lesson.description ?? ''), thumb: getLessonThumbnailSource(lesson) }));
    return [...draft.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, hint: lesson.category, thumb: lessonImageSource(lesson.thumbnailUrl) })), ...library];
  }, [draft.libraryIds, draft.lessons, ownerMode, kept.vocabulary]);

  const grammar = useMemo<LinkOption[]>(() => {
    const hidden = new Set(ownerMode ? [] : draft.hiddenGrammarTopics);
    const hiddenLessons = new Set(ownerMode ? [] : draft.hiddenGrammarLessons);
    const seen = new Set<string>();
    const options: LinkOption[] = [];
    // The original Ellie links its own written lessons and the promoted ones first.
    if (ownerMode) {
      [
        ...(draft.grammarLessons ?? []).map((lesson) => ({ id: lesson.id, title: lesson.title, hint: lesson.topic, thumb: lessonImageSource(lesson.imageUrl) })),
        ...promotedGrammarLessons.map((lesson: any) => ({ id: String(lesson.id), title: String(lesson.title), hint: String(lesson.topic ?? ''), thumb: lessonImageSource(lesson.imageUrl) })),
      ].forEach((option) => {
        if (seen.has(option.id)) return;
        seen.add(option.id);
        options.push(option);
      });
    }
    grammarCategories.forEach((level) =>
      level.subcategories.forEach((sub) => {
        if (hidden.has(sub.title)) return;
        sub.lessons.forEach((lesson: any) => {
          const id = String(lesson.id ?? '');
          if (!id || seen.has(id) || lesson.practiceType === 'vocabulary' || hiddenLessons.has(id) || (!ownerMode && kept.grammar.has(id))) return;
          seen.add(id);
          options.push({ id, title: String(lesson.title), hint: sub.title, thumb: lessonImageSource(lesson.imageUrl) });
        });
      })
    );
    return options;
  }, [draft.hiddenGrammarTopics, draft.hiddenGrammarLessons, draft.grammarLessons, ownerMode, kept.grammar]);

  return { vocabulary, grammar };
};

type PageView = { kind: 'list' } | { kind: 'own'; chapterId: string | null } | { kind: 'adjust'; id: string };

// The Chapters page: the chapters the teacher built and, for the owner, Ellie's own, which can be adjusted or hidden.
export function ChaptersPage({
  draft,
  onChange,
  ownerMode,
  onEditStart,
  register,
  newRequest,
  onNewHandled,
  query,
  onQueryChange,
  showNewButton,
}: {
  draft: Draft;
  onChange: OnChange;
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
  const mode = ownerMode ? 'append' : 'fixed';
  const [view, setViewState] = useState<PageView>({ kind: 'list' });
  const [renaming, setRenaming] = useState<{ from: string; value: string } | null>(null);
  const editingId = view.kind === 'own' ? view.chapterId : view.kind === 'adjust' ? view.id : null;
  const rowRef = useReturnToRow(editingId);
  const listState = useBuiltInListState();
  const setView = (next: PageView) => {
    setViewState(next);
    if (next.kind !== 'list') onEditStart();
  };
  const newChapter = () => setView({ kind: 'own', chapterId: null });

  useEffect(() => {
    if (!newRequest) return;
    newChapter();
    onNewHandled();
    // Only the request matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newRequest]);

  const builtInChapters = useMemo(() => {
    const byId = new Map<string, ChapterLesson>();
    lessonCategories.forEach((level) => level.lessons.forEach((chapter) => !chapter.isCustom && byId.set(makeChapterEditId(level.title, chapter.title), chapter)));
    return byId;
  }, []);

  const groups = useMemo<BuiltInGroup[]>(
    () =>
      lessonCategories
        .map((level) => ({
          key: level.title,
          title: `${level.icon ?? ''} ${edits.chapters[makeLevelEditId(level.title)]?.title ?? level.title}`.trim(),
          // Renaming changes only what students read; the level keeps its name for the app.
          rename: { value: edits.chapters[makeLevelEditId(level.title)]?.title ?? level.title, original: level.title },
          items: sortByPosition(
            level.lessons.filter((chapter) => !chapter.isCustom),
            (chapter) => edits.chapters[makeChapterEditId(level.title, chapter.title)]?.position
          ).map((chapter) => {
              const id = makeChapterEditId(level.title, chapter.title);
              const edit = edits.chapters[id];
              const linked = (edit?.appLinks ?? linksOf(chapter)).length;
              return {
                id,
                title: edit?.title ?? chapter.title,
                meta: linked > 0 ? t('builtInMetaLinks', { count: linked }) : undefined,
                hidden: !!edit?.hidden,
                edited: chapterIsEdited(edit, chapter, linksOf(chapter)),
                icon: 'bookmarks',
              };
            }),
        }))
        .filter((group) => group.items.length > 0),
    [edits.chapters, t]
  );

  if (view.kind === 'own') {
    const chapter = view.chapterId ? draft.chapters.find((item) => item.id === view.chapterId) ?? null : null;
    return <ChapterEditor chapter={chapter} draft={draft} ownerMode={ownerMode} mode={mode} register={register} onClose={() => setViewState({ kind: 'list' })} />;
  }

  if (view.kind === 'adjust') {
    const chapter = builtInChapters.get(view.id);
    if (chapter) {
      return <ChapterAdjustEditor id={view.id} chapter={chapter} draft={draft} edits={edits} register={register} onClose={() => setViewState({ kind: 'list' })} />;
    }
  }

  const levels = [...new Set(draft.chapters.map((chapter) => chapter.categoryTitle))];
  const saveRename = () => {
    if (!renaming) return;
    const next = renaming.value.trim();
    if (next && next !== renaming.from) onChange({ chapters: renameLevel(draft.chapters, renaming.from, next, mode) });
    setRenaming(null);
  };

  return (
    <View style={s.page}>
      <PageHeader
        title={t('navOwnerChapters')}
        description={t('chaptersPageDesc')}
        action={showNewButton ? <Button label={t('newChapter')} icon="add" onPress={newChapter} /> : undefined}
      />

      <View style={s.section}>
        <SectionTitle title={t('chaptersYoursTitle')} count={draft.chapters.length} />
        {draft.chapters.length === 0 ? (
          <EmptyState icon="bookmarks" title={t('emptyChaptersTitle')} body={t('emptyChaptersBody')} actionLabel={t('emptyChaptersAction')} onAction={newChapter} />
        ) : (
          levels.map((levelTitle) => {
            const inLevel = draft.chapters.filter((chapter) => chapter.categoryTitle === levelTitle);
            if (query.trim() && !inLevel.some((chapter) => matchesQuery(chapter.title, query))) return null;
            const isRenaming = renaming?.from === levelTitle;
            return (
              <Card key={levelTitle} style={s.listCard}>
                <View style={[s.levelHead, { borderBottomColor: colors.divider }]}>
                  {isRenaming ? (
                    <>
                      <TextInput
                        value={renaming.value}
                        onChangeText={(value) => setRenaming({ from: levelTitle, value })}
                        onSubmitEditing={saveRename}
                        placeholder={t('groupNamePlaceholder')}
                        placeholderTextColor={colors.muted}
                        maxLength={60}
                        autoFocus
                        style={[styles.input, s.renameInput, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }]}
                        accessibilityLabel={t('renameGroup')}
                      />
                      <Button label={t('save')} onPress={saveRename} small />
                      <Button label={t('cancel')} onPress={() => setRenaming(null)} variant="ghost" small />
                    </>
                  ) : (
                    <>
                      <View style={s.levelTitle}>
                        <Text accessibilityRole="header" {...({ 'aria-level': 3 } as object)} style={[s.levelName, { color: colors.text }]}>{levelTitle}</Text>
                        <Pill text={String(inLevel.length)} />
                      </View>
                      <Button label={t('renameGroup')} onPress={() => setRenaming({ from: levelTitle, value: levelTitle })} variant="ghost" small accessibilityLabel={`${t('renameGroup')}: ${levelTitle}`} />
                    </>
                  )}
                </View>
                {inLevel.map((chapter, index) => {
                  if (!matchesQuery(chapter.title, query)) return null;
                  // A chapter pinned among the built-in ones has its place already; moving it here would do nothing.
                  const pinned = ownerMode && isPinnedChapter(chapter);
                  const cannotGoUp = pinned || index === 0 || (ownerMode && isPinnedChapter(inLevel[index - 1]));
                  const cannotGoDown = pinned || index === inLevel.length - 1 || (ownerMode && isPinnedChapter(inLevel[index + 1]));
                  const links = chapter.appLinks ?? [];
                  return (
                    <View key={chapter.id} ref={rowRef(chapter.id)} style={[s.row, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                      <View style={s.rowText}>
                        <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{chapter.title}</Text>
                        <Text style={[s.rowMeta, { color: colors.muted }]}>
                          {[
                            links.filter((link) => link.target === 'vocabulary').length ? t('previewVocabCount', { count: links.filter((link) => link.target === 'vocabulary').length }) : '',
                            links.filter((link) => link.target === 'grammar').length ? t('previewGrammarCount', { count: links.filter((link) => link.target === 'grammar').length }) : '',
                            chapter.url ? t('webLinked') : '',
                            pinned ? t('fixedPlace', { count: chapter.position ?? 0 }) : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      <View style={s.rowActions}>
                        <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${chapter.title}`} disabled={cannotGoUp} onPress={() => onChange({ chapters: moveChapter(draft.chapters, chapter.id, -1, mode) })} />
                        <IconButton icon="arrow-downward" label={`${t('moveDown')}: ${chapter.title}`} disabled={cannotGoDown} onPress={() => onChange({ chapters: moveChapter(draft.chapters, chapter.id, 1, mode) })} />
                        <Button label={t('edit')} variant="outline" small onPress={() => setView({ kind: 'own', chapterId: chapter.id })} accessibilityLabel={`${t('edit')}: ${chapter.title}`} />
                        <IconButton
                          icon="delete-outline"
                          label={`${t('remove')}: ${chapter.title}`}
                          onPress={() => onChange({ chapters: renumberChapters(draft.chapters.filter((item) => item.id !== chapter.id), mode) })}
                        />
                      </View>
                    </View>
                  );
                })}
              </Card>
            );
          })
        )}
      </View>

      {ownerMode && (
        <BuiltInSection
          title={t('builtInChaptersTitle')}
          kind="chapters"
          groups={groups}
          query={query}
          onQueryChange={onQueryChange}
          filterPlaceholder={t('filterChapters')}
          rowRef={rowRef}
          state={listState}
          onAdjust={(id) => setView({ kind: 'adjust', id })}
          onSetHidden={(ids, hidden) => onChange({ builtInEdits: { ...edits, chapters: setHiddenFor(edits.chapters, ids, hidden) } })}
          onRestore={(id) => onChange({ builtInEdits: { ...edits, chapters: withoutEmpty(edits.chapters, id, { position: edits.chapters[id]?.position }) } })}
          onReorder={(_level, ids) => onChange({ builtInEdits: { ...edits, chapters: setPositions(edits.chapters, ids) } })}
          onRenameGroup={(level, name) => onChange({ builtInEdits: { ...edits, chapters: withoutEmpty(edits.chapters, makeLevelEditId(level), name ? { title: name } : null) } })}
        />
      )}
    </View>
  );
}

// ---- Pieces both chapter editors use ----------------------------------------------------------------

// One numbered step of the form.
function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={s.step}>
      <View style={s.stepHead}>
        <View style={[s.stepBadge, { backgroundColor: colors.primarySoft }]}>
          <Text style={[s.stepNumber, { color: colors.link }]}>{number}</Text>
        </View>
        <Text accessibilityRole="header" {...({ 'aria-level': 2 } as object)} style={[s.stepTitle, { color: colors.text }]}>{title}</Text>
      </View>
      <View style={s.stepBody}>{children}</View>
    </View>
  );
}

// One search field and a Vocabulary | Grammar switch, instead of two stacked lists. A lesson already in the chapter
// says so; the chapter can hold only so many.
function LessonPicker({ vocabulary, grammar, links, onChange }: { vocabulary: LinkOption[]; grammar: LinkOption[]; links: ChapterLink[]; onChange: (links: ChapterLink[]) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [target, setTarget] = useState<'vocabulary' | 'grammar'>('vocabulary');
  const [query, setQuery] = useState('');
  const options = target === 'vocabulary' ? vocabulary : grammar;
  const needle = query.trim().toLowerCase();
  const added = new Set(links.filter((link) => link.target === target).map((link) => link.lessonId ?? link.lessonTitle));
  const matches = options.filter((option) => !needle || option.title.toLowerCase().includes(needle) || option.hint.toLowerCase().includes(needle)).slice(0, needle ? 20 : 8);
  const full = links.length >= MAX_CHAPTER_LINKS;

  return (
    <View style={s.picker}>
      <View style={s.pickerBar}>
        <Segmented<'vocabulary' | 'grammar'>
          label={t('stepLessonsTitle')}
          value={target}
          onChange={setTarget}
          options={[
            { id: 'vocabulary', label: t('vocabularyTab') },
            { id: 'grammar', label: t('grammarTab') },
          ]}
        />
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={target === 'vocabulary' ? t('filterVocabulary') : t('findGrammarLesson')}
          label={target === 'vocabulary' ? t('filterVocabulary') : t('findGrammarLesson')}
          clearLabel={t('close')}
        />
      </View>
      {options.length === 0 ? (
        <Text style={[ui.help, { color: colors.muted }]}>{t('pickerEmpty')}</Text>
      ) : matches.length === 0 ? (
        <Text style={[ui.help, { color: colors.muted }]}>{t('noMatch')}</Text>
      ) : (
        <View style={[s.pickerList, { borderColor: colors.border }]}>
          {matches.map((option, index) => {
            const isAdded = added.has(option.id);
            return (
              <View key={option.id} style={[s.pickerRow, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                <LessonThumb source={option.thumb} icon={target === 'vocabulary' ? 'style' : 'spellcheck'} size={40} />
                <View style={s.rowText}>
                  <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={1}>{option.title}</Text>
                  {!!option.hint && <Text style={[s.rowMeta, { color: colors.muted }]} numberOfLines={1}>{option.hint}</Text>}
                </View>
                {isAdded ? (
                  <View style={s.addedMark}>
                    <MaterialIcons name="check" size={18} color={colors.successText} />
                    <Text style={[s.addedText, { color: colors.successText }]}>{t('addedShort')}</Text>
                  </View>
                ) : (
                  <Button
                    label={t('addShort')}
                    icon="add"
                    variant="outline"
                    small
                    disabled={full}
                    accessibilityLabel={`${t('addLink')}: ${option.title}`}
                    onPress={() => onChange([...links, { target, lessonTitle: option.title, lessonId: option.id }])}
                  />
                )}
              </View>
            );
          })}
        </View>
      )}
      {full && <HelpText text={t('pickerFull')} />}
    </View>
  );
}

// "In this chapter": what is linked, in the order it is stored, with a way to reorder and remove; then a small preview.
function ChapterContents({
  links,
  options,
  onChange,
  level,
  title,
}: {
  links: ChapterLink[];
  options: { vocabulary: LinkOption[]; grammar: LinkOption[] };
  onChange: (links: ChapterLink[]) => void;
  level: string;
  title: string;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const vocabularyCount = links.filter((link) => link.target === 'vocabulary').length;
  const grammarCount = links.length - vocabularyCount;
  const topicOf = (link: ChapterLink) => options.grammar.find((option) => option.id === link.lessonId)?.hint ?? '';

  return (
    <View style={s.contents}>
      <Card>
        <View style={s.contentsHead}>
          <Text accessibilityRole="header" {...({ 'aria-level': 2 } as object)} style={[s.contentsTitle, { color: colors.text }]}>{t('inChapterTitle')}</Text>
          <Pill text={t('lessonsCount', { count: links.length })} tone="primary" />
        </View>
        {links.length === 0 ? (
          <Text style={[ui.help, { color: colors.muted }]}>{t('inChapterEmpty')}</Text>
        ) : (
          <View accessibilityRole="list">
            {links.map((link, index) => (
              <View key={linkKey(link)} role="listitem" style={[s.linkRow, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                <Text style={[s.linkNumber, { color: colors.muted }]}>{index + 1}</Text>
                <View style={s.rowText}>
                  <Text style={[s.rowTitle, { color: colors.text }]} numberOfLines={2}>{link.lessonTitle}</Text>
                  <Text style={[s.rowMeta, { color: colors.muted }]}>
                    {link.target === 'vocabulary' ? t('vocabularyTab') : [t('grammarTab'), topicOf(link)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <IconButton icon="arrow-upward" label={`${t('moveUp')}: ${link.lessonTitle}`} disabled={index === 0} onPress={() => onChange(moveItem(links, index, -1))} />
                <IconButton icon="arrow-downward" label={`${t('moveDown')}: ${link.lessonTitle}`} disabled={index === links.length - 1} onPress={() => onChange(moveItem(links, index, 1))} />
                <IconButton icon="close" label={`${t('removeFromChapter')}: ${link.lessonTitle}`} onPress={() => onChange(links.filter((other) => other !== link))} />
              </View>
            ))}
          </View>
        )}
        {links.length > 0 && <HelpText text={t('orderNote')} />}
      </Card>

      <Card style={s.previewCard}>
        <Text style={[s.previewLabel, { color: colors.secondaryText }]}>{t('studentPreview')}</Text>
        <View style={[s.previewChapter, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          {!!level && (
            <View style={[s.levelBadge, { backgroundColor: colors.primary }]}>
              <Text style={s.levelBadgeText}>{level}</Text>
            </View>
          )}
          <Text style={[s.previewTitle, { color: colors.text }]} numberOfLines={2}>{title.trim() || t('chapterTitlePlaceholder')}</Text>
          <Text style={[s.rowMeta, { color: colors.muted }]}>
            {[vocabularyCount ? t('previewVocabCount', { count: vocabularyCount }) : '', grammarCount ? t('previewGrammarCount', { count: grammarCount }) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Card>
    </View>
  );
}

// ---- Building or changing one of the teacher's chapters ----------------------------------------------

function ChapterEditor({
  chapter,
  draft,
  ownerMode,
  mode,
  register,
  onClose,
}: {
  chapter: TeacherChapter | null;
  draft: Draft;
  ownerMode: boolean;
  mode: 'append' | 'fixed';
  register: RegisterEditor;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const options = useLinkOptions(draft, ownerMode);
  const start = useRef({ level: chapter?.categoryTitle ?? '', title: chapter?.title ?? '', url: chapter?.url ?? '', links: chapter?.appLinks ?? [] });
  const [level, setLevel] = useState(start.current.level);
  const [newGroup, setNewGroup] = useState(false);
  const [title, setTitle] = useState(start.current.title);
  const [url, setUrl] = useState(start.current.url);
  const [links, setLinks] = useState<ChapterLink[]>(start.current.links);
  const trimmedUrl = url.trim();
  const urlProblem = trimmedUrl.length > 0 && !isWebUrl(trimmedUrl);
  const dirty = level !== start.current.level || title !== start.current.title || url !== start.current.url || !sameLinks(links, start.current.links);

  // Levels (6e, 5e...) and groups (Irregular Verbs, a class like 6B), from where they come from now.
  const choices = useMemo(() => {
    const own = draft.chapters.map((item) => item.categoryTitle);
    const builtIn = ownerMode ? lessonCategories.map((category) => category.title) : STANDARD_LEVELS;
    return [...new Set([...builtIn, ...own, ...(level.trim() ? [level.trim()] : [])])];
  }, [draft.chapters, ownerMode, level]);
  const levelChoices = choices.filter(isLevel);
  const groupChoices = choices.filter((name) => !isLevel(name));

  const canSave = level.trim().length > 0 && title.trim().length > 0 && !urlProblem && (trimmedUrl.length > 0 || links.length > 0);
  const blockedReason = !level.trim() ? t('hintLevel') : !title.trim() ? t('hintTitle') : urlProblem ? t('urlProblem') : t('chapterNeedsSomething');

  const save = (): Partial<Draft> | null => {
    if (!canSave) return null;
    const appLinks = links.length ? { appLinks: links } : {};
    let chapters: TeacherChapter[];
    if (chapter) {
      chapters = renumberChapters(
        draft.chapters.map((item) => {
          if (item.id !== chapter.id) return item;
          const { appLinks: _old, ...rest } = item;
          return { ...rest, categoryTitle: level.trim(), title: title.trim(), url: trimmedUrl, ...appLinks };
        }),
        mode
      );
    } else {
      chapters = renumberChapters(
        [...draft.chapters, { id: makeTeacherChapterId(), categoryTitle: level.trim(), title: title.trim(), url: trimmedUrl, ...appLinks, createdAt: new Date().toISOString() }],
        mode
      );
    }
    onClose();
    return { chapters };
  };

  useEditorRegistration(register, { meta: { dirty, canSave, blockedReason, context: 'chapter', level: level.trim() }, save, discard: onClose });

  const goBack = () => (dirty ? confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), onClose) : onClose());
  const input = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }];
  const chip = (name: string) => <ChoiceChip key={name} label={name} selected={!newGroup && level === name} onPress={() => { setNewGroup(false); setLevel(name); }} />;

  return (
    <View style={s.page}>
      <BackLink label={t('backToChapters')} onPress={goBack} />
      <PageHeader title={chapter ? t('editChapterTitle') : t('newChapterTitle')} description={t('chaptersPageDesc')} />

      <View style={s.columns}>
        <Card style={s.formColumn}>
          <Step number={1} title={t('stepClassTitle')}>
            <View accessibilityRole="radiogroup" accessibilityLabel={t('stepClassTitle')} style={s.radioGroups}>
              {levelChoices.length > 0 && (
                <View style={s.chipLine}>
                  <Text style={[s.chipLabel, { color: colors.secondaryText }]}>{t('levelsLabel')}</Text>
                  <View style={s.chips}>{levelChoices.map(chip)}</View>
                </View>
              )}
              <View style={s.chipLine}>
                <Text style={[s.chipLabel, { color: colors.secondaryText }]}>{t('groupsLabel')}</Text>
                <View style={s.chips}>
                  {groupChoices.map(chip)}
                  <ChoiceChip label={t('newGroupChip')} icon="add" dashed selected={newGroup} onPress={() => { setNewGroup(true); setLevel(''); }} />
                </View>
              </View>
            </View>
            {newGroup && (
              <TextInput
                value={level}
                onChangeText={setLevel}
                maxLength={60}
                autoFocus
                placeholder={t('newGroupPlaceholder')}
                placeholderTextColor={colors.muted}
                style={input}
                accessibilityLabel={t('newGroupPlaceholder')}
              />
            )}
          </Step>

          <Step number={2} title={t('stepTitleTitle')}>
            <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder={t('chapterTitlePlaceholder')} placeholderTextColor={colors.muted} style={input} accessibilityLabel={t('stepTitleTitle')} />
          </Step>

          <Step number={3} title={t('stepLessonsTitle')}>
            <LessonPicker vocabulary={options.vocabulary} grammar={options.grammar} links={links} onChange={setLinks} />
          </Step>

          <Step number={4} title={t('stepLinkTitle')}>
            <HelpText text={t('linkHelpAbove')} />
            <TextInput
              value={url}
              onChangeText={setUrl}
              placeholder={t('urlPlaceholder')}
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[...input, urlProblem && { borderColor: tones.error }]}
              accessibilityLabel={t('stepLinkTitle')}
            />
            {urlProblem && <Text style={[ui.help, { color: tones.error, fontWeight: '700' }]}>{t('urlProblem')}</Text>}
          </Step>
        </Card>

        <View style={s.sideColumn}>
          <ChapterContents links={links} options={options} onChange={setLinks} level={level.trim()} title={title} />
        </View>
      </View>
    </View>
  );
}

// ---- Adjusting one of Ellie's own chapters ----------------------------------------------------------

function ChapterAdjustEditor({
  id,
  chapter,
  draft,
  edits,
  register,
  onClose,
}: {
  id: string;
  chapter: ChapterLesson;
  draft: Draft;
  edits: BuiltInEdits;
  register: RegisterEditor;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const options = useLinkOptions(draft, true);
  const edit = edits.chapters[id];
  const start = useRef({ title: edit?.title ?? chapter.title, url: edit?.url ?? chapter.url, links: edit?.appLinks ?? linksOf(chapter) });
  const [title, setTitle] = useState(start.current.title);
  const [url, setUrl] = useState(start.current.url);
  const [links, setLinks] = useState<ChapterLink[]>(start.current.links);
  const trimmedUrl = url.trim();
  const urlProblem = trimmedUrl.length > 0 && !isWebUrl(trimmedUrl);
  const dirty = title !== start.current.title || url !== start.current.url || !sameLinks(links, start.current.links);
  const level = id.split('::')[0];

  const save = (): Partial<Draft> | null => {
    if (urlProblem) return null;
    const next: ChapterEdit = {};
    if (edit?.hidden) next.hidden = true;
    if (edit?.position) next.position = edit.position;
    if (title.trim() && title.trim() !== chapter.title) next.title = title.trim();
    if (trimmedUrl && trimmedUrl !== chapter.url) next.url = trimmedUrl;
    if (!sameLinks(links, linksOf(chapter))) next.appLinks = links;
    onClose();
    return { builtInEdits: { ...edits, chapters: withoutEmpty(edits.chapters, id, next) } };
  };

  useEditorRegistration(register, {
    meta: { dirty, canSave: !urlProblem, blockedReason: urlProblem ? t('urlProblem') : '', context: 'adjust' },
    save,
    discard: onClose,
  });

  const goBack = () => (dirty ? confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), onClose) : onClose());
  const input = [styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.card }];

  return (
    <View style={s.page}>
      <BackLink label={t('backToChapters')} onPress={goBack} />
      <PageHeader title={t('adjustTitle', { title: chapter.title })} description={t('adjustDescription')} />

      <View style={s.columns}>
        <Card style={s.formColumn}>
          <Step number={1} title={t('stepTitleTitle')}>
            <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholderTextColor={colors.muted} style={input} accessibilityLabel={t('stepTitleTitle')} />
            <HelpText text={t('originalIs', { title: chapter.title })} />
          </Step>
          <Step number={2} title={t('stepLessonsTitle')}>
            <LessonPicker vocabulary={options.vocabulary} grammar={options.grammar} links={links} onChange={setLinks} />
          </Step>
          <Step number={3} title={t('stepLinkTitle')}>
            <HelpText text={t('linkHelpAbove')} />
            <TextInput
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t('urlPlaceholder')}
              placeholderTextColor={colors.muted}
              style={[...input, urlProblem && { borderColor: tones.error }]}
              accessibilityLabel={t('stepLinkTitle')}
            />
            {urlProblem && <Text style={[ui.help, { color: tones.error, fontWeight: '700' }]}>{t('urlProblem')}</Text>}
          </Step>
        </Card>
        <View style={s.sideColumn}>
          <ChapterContents links={links} options={options} onChange={setLinks} level={level} title={title} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 24 },
  section: { gap: 14 },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  levelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, flexWrap: 'wrap' },
  levelTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  levelName: { fontSize: 17, fontWeight: '800' },
  renameInput: { flex: 1, minWidth: 160 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, flexWrap: 'wrap' },
  rowText: { flex: 1, flexBasis: 160, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowMeta: { fontSize: 13 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' },
  formColumn: { flexGrow: 3, flexShrink: 1, flexBasis: 460, minWidth: 0, gap: 28 },
  sideColumn: { flexGrow: 2, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  step: { gap: 12 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBadge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontSize: 15, fontWeight: '800' },
  stepTitle: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  stepBody: { gap: 10 },
  radioGroups: { gap: 12 },
  chipLine: { gap: 8 },
  chipLabel: { fontSize: 13, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  picker: { gap: 12 },
  pickerBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  pickerList: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  addedMark: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 8 },
  addedText: { fontSize: 14, fontWeight: '800' },

  contents: { gap: 16 },
  contentsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  contentsTitle: { fontSize: 18, fontWeight: '800' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  linkNumber: { width: 22, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  previewCard: { gap: 10 },
  previewLabel: { fontSize: 13, fontWeight: '800' },
  previewChapter: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  levelBadge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  levelBadgeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  previewTitle: { fontSize: 16, fontWeight: '800' },
});
