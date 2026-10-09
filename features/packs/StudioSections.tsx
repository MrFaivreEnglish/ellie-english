import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../../content/lessons/promotedVocabulary';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { lessonCategories } from '../../content/lessons/chapterData';
import { studentAppUrl } from '../../lib/config';
import { LESSON_IMAGE_MAX_SIDE, THUMBNAIL_MAX_SIDE, pickFile } from './teacherImages';
import type { TeacherPack, DailyOpens } from './teacherPackApi';
import {
  duplicateLesson,
  isPinnedChapter,
  isWebUrl,
  lessonAppStatus,
  makeTeacherChapterId,
  makeTeacherLessonId,
  makeTeacherLink,
  moveChapter,
  moveItem,
  parseWordList,
  renameLevel,
  renumberChapters,
  toggleLibraryCategory,
  toggleLibraryId,
  withoutLessonsInApp,
  wordsToText,
  type PackDraft,
  type TeacherChapter,
} from './teacherPackLogic';
import { buildPrintSheetHtml, makeQrDataUrl, openPrintSheet } from './teacherShare';
import { tableToWordText } from './wordTable';
import { useStudioText } from './studioText';
import { styles } from './studioStyles';
import {
  ImageSlot,
  LIBRARY_LESSON_COUNT,
  LessonCard,
  LessonPreviewModal,
  LessonThumb,
  lessonImageSource,
  SectionHeader,
  useStudioTones,
} from './StudioParts';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';

export type Section =
  | 'home'
  | 'library'
  | 'mine'
  | 'chapters'
  | 'grammar'
  | 'teachers'
  // The owner's grammar page.
  | 'ownerGrammar';
type Draft = PackDraft;
type OnChange = (patch: Partial<Draft>) => void;

// ---- Your Ellie ----------------------------------------------------------------------------

export function HomeSection({
  pack,
  draft,
  isDirty,
  onChange,
  onGo,
  accent,
  stats,
}: {
  pack: TeacherPack;
  draft: Draft;
  isDirty: boolean;
  onChange: OnChange;
  onGo: (section: Section) => void;
  accent: string;
  stats: DailyOpens[];
}) {
  const { colors } = useTheme();
  const { t, language } = useStudioText();
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };
  const link = makeTeacherLink(studentAppUrl, pack.code);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [qr, setQr] = useState('');

  useEffect(() => {
    let active = true;
    makeQrDataUrl(link)
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [link]);

  const copy = (what: 'code' | 'link') => {
    const clipboard = (globalThis as any).navigator?.clipboard;
    clipboard?.writeText?.(what === 'code' ? pack.code : link)?.then?.(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    });
  };

  const printSheet = () => {
    if (!qr) return;
    const name = draft.name.trim();
    openPrintSheet(
      buildPrintSheetHtml({
        name,
        link,
        code: pack.code,
        qr,
        lang: language,
        labels: {
          heading: t('printHeading'),
          subtitle: name ? t('printClassOf', { name }) : t('printOurClass'),
          scan: t('printScan'),
          codeIntro: t('printCode'),
          alt: t('qrAlt'),
          credit: t('printCredit'),
        },
      })
    );
  };

  const hasContent = draft.chapters.length + draft.lessons.length > 0;
  const published = pack.version > 1 && !isDirty;
  const steps = [
    {
      title: t('step1Title'),
      detail: draft.libraryIds.length ? t('step1Done', { count: draft.libraryIds.length }) : t('step1Todo'),
      done: draft.libraryIds.length > 0,
      go: 'library' as Section,
    },
    { title: t('step2Title'), detail: hasContent ? t('step2Done') : t('step2Todo'), done: hasContent, go: 'chapters' as Section },
    { title: t('step3Title'), detail: published ? t('step3Done') : t('step3Todo'), done: published, go: 'home' as Section },
  ];

  return (
    <>
      <SectionHeader title={t('homeTitle')} subtitle={t('homeSubtitle')} />

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('howSeen')}</Text>
        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('yourName')}</Text>
        <TextInput
          value={draft.name}
          onChangeText={(name) => onChange({ name })}
          maxLength={60}
          placeholder={t('namePlaceholder')}
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, styles.nameInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('yourName')}
        />
        <Text style={[styles.label, { color: colors.secondaryText, marginTop: 6 }]}>{t('welcomeLabel')}</Text>
        <TextInput
          value={draft.welcome}
          onChangeText={(welcome) => onChange({ welcome })}
          maxLength={300}
          multiline
          numberOfLines={3}
          placeholder={t('welcomePlaceholder')}
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, styles.shortMultiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('welcomeLabel')}
        />
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('welcomeHelp')}</Text>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Pressable
          onPress={() => onChange({ showCredit: !draft.showCredit })}
          style={styles.ruleRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: draft.showCredit }}
          accessibilityLabel={t('creditShow')}
        >
          <MaterialIcons name={draft.showCredit ? 'check-box' : 'check-box-outline-blank'} size={26} color={draft.showCredit ? accent : colors.secondaryText} />
          <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]}>{t('creditShow')}</Text>
        </Pressable>
        {draft.showCredit && (
          <TextInput
            value={draft.creditName}
            onChangeText={(creditName) => onChange({ creditName })}
            maxLength={60}
            placeholder={draft.name.trim() || t('namePlaceholder')}
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('creditNameLabel')}
          />
        )}
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('creditHelp')}</Text>
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('shareTitle')}</Text>
        <View style={styles.shareRow}>
          <View style={styles.shareText}>
            <Text style={[styles.label, { color: colors.secondaryText }]}>{t('linkLabel')}</Text>
            <Text selectable style={[styles.linkText, { color: colors.text }]}>{link}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>{t('shareHelp')}</Text>
            <View style={styles.buttonRow}>
              {Platform.OS === 'web' && (
                <Pressable onPress={() => copy('link')} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
                  <Text style={styles.buttonText}>{copied === 'link' ? t('copied') : t('copyLink')}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => Linking.openURL(link)}
                style={[styles.button, { backgroundColor: colors.surface }]}
                accessibilityRole="link"
              >
                <Text style={[styles.buttonText, { color: colors.text }]}>{t('seeAsStudent')}</Text>
              </Pressable>
              {Platform.OS === 'web' && (
                <Pressable
                  onPress={printSheet}
                  disabled={!qr}
                  style={[styles.button, { backgroundColor: colors.surface }, !qr && styles.disabled]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.buttonText, { color: colors.text }]}>{t('printSheet')}</Text>
                </Pressable>
              )}
            </View>
          </View>
          {!!qr && <Image source={{ uri: qr }} style={styles.qr} accessibilityLabel={t('qrAlt')} />}
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('teacherCode')}</Text>
        <Text style={[styles.code, { color: colors.text }]}>{pack.code}</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('codeHelp')}</Text>
        {Platform.OS === 'web' && (
          <Pressable onPress={() => copy('code')} style={[styles.button, styles.buttonAuto, { backgroundColor: colors.surface }]} accessibilityRole="button">
            <Text style={[styles.buttonText, { color: colors.text }]}>{copied === 'code' ? t('copied') : t('copyCode')}</Text>
          </Pressable>
        )}
      </View>

      <UsageStats stats={stats} accent={accent} title={t('statsTitle')} none={t('statsNone')} />

      {!steps.every((step) => step.done) && (
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('stepsTitle')}</Text>
        {steps.map((step, index) => (
          <Pressable key={step.title} onPress={() => onGo(step.go)} style={[styles.stepRow, { borderColor: colors.border }]} accessibilityRole="button">
            <View style={[styles.stepBadge, { backgroundColor: step.done ? '#1E7A4C' : colors.surface }]}>
              <Text style={[styles.stepBadgeText, { color: step.done ? '#FFFFFF' : colors.text }]}>{step.done ? '✓' : String(index + 1)}</Text>
            </View>
            <View style={styles.lessonText}>
              <Text style={[styles.stepTitle, { color: colors.text }]}>{step.title}</Text>
              <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>{step.detail}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={colors.secondaryText} />
          </Pressable>
        ))}
      </View>
      )}
    </>
  );
}

// ---- Lesson library ------------------------------------------------------------------------

export function LibraryPicker({ draft, onChange, accent }: { draft: Draft; onChange: OnChange; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [query, setQuery] = useState('');
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(
    () =>
      new Set(
        vocabularyCategories
          .filter((category) => !category.lessons.some((lesson: any) => draft.libraryIds.includes(String(lesson.id))))
          .map((category) => category.title)
      )
  );
  const [previewLesson, setPreviewLesson] = useState<any | null>(null);
  const needle = query.trim().toLowerCase();

  const categories = useMemo(
    () =>
      vocabularyCategories
        .map((category) => ({
          ...category,
          visible: category.lessons.filter(
            (lesson: any) =>
              (!onlyChosen || draft.libraryIds.includes(String(lesson.id))) &&
              (!needle ||
                String(lesson.title).toLowerCase().includes(needle) ||
                String(lesson.description ?? '').toLowerCase().includes(needle))
          ),
        }))
        .filter((category) => category.visible.length > 0),
    [needle, onlyChosen, draft.libraryIds]
  );

  const filters = [
    { id: false, label: t('filterAll', { count: LIBRARY_LESSON_COUNT }) },
    { id: true, label: t('filterChosen', { count: draft.libraryIds.length }) },
  ];

  return (
    <>
      <SectionHeader title={t('libTitle')} subtitle={t('libSubtitle')} />
      <View style={styles.toolbar}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchLessons')}
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, styles.search, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          accessibilityLabel={t('searchLessons')}
        />
        <View style={styles.segment}>
          {filters.map((filter) => {
            const selected = onlyChosen === filter.id;
            return (
              <Pressable
                key={String(filter.id)}
                onPress={() => setOnlyChosen(filter.id)}
                style={[styles.segmentButton, { borderColor: selected ? accent : colors.border, backgroundColor: selected ? colors.primarySoft : colors.card }]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{filter.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {categories.map((category) => {
        const ids = category.lessons.map((lesson: any) => String(lesson.id));
        const picked = ids.filter((id) => draft.libraryIds.includes(id)).length;
        const isOpen = needle || onlyChosen ? true : !closed.has(category.title);
        return (
          <View key={category.title} style={styles.categoryBlock}>
            <View style={styles.categoryHeader}>
              <Pressable
                onPress={() =>
                  setClosed((current) => {
                    const next = new Set(current);
                    if (next.has(category.title)) next.delete(category.title);
                    else next.add(category.title);
                    return next;
                  })
                }
                style={styles.categoryTitleButton}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
              >
                <MaterialIcons name={isOpen ? 'expand-more' : 'chevron-right'} size={24} color={colors.secondaryText} />
                <Text style={[styles.categoryTitle, { color: colors.text }]}>{category.title}</Text>
                <View style={[styles.countPill, { backgroundColor: picked ? accent : colors.surface }]}>
                  <Text style={[styles.countPillText, { color: picked ? '#FFFFFF' : colors.secondaryText }]}>{t('countOf', { count: picked, total: ids.length })}</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => onChange({ libraryIds: toggleLibraryCategory(draft.libraryIds, ids) })}
                style={[styles.smallButton, { borderColor: colors.border, backgroundColor: colors.card }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{picked === ids.length ? t('clearAll') : t('selectAll')}</Text>
              </Pressable>
            </View>
            {isOpen && (
              <View style={styles.lessonGrid}>
                {category.visible.map((lesson: any) => (
                  <LessonCard
                    key={String(lesson.id)}
                    lesson={lesson}
                    checked={draft.libraryIds.includes(String(lesson.id))}
                    onToggle={() => onChange({ libraryIds: toggleLibraryId(draft.libraryIds, String(lesson.id)) })}
                    onPreview={() => setPreviewLesson(lesson)}
                    accent={accent}
                  />
                ))}
              </View>
            )}
          </View>
        );
      })}
      {categories.length === 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.secondaryText }]}>{onlyChosen && !needle ? t('noneChosen') : t('noMatch')}</Text>
        </View>
      )}

      <LessonPreviewModal
        lesson={previewLesson}
        chosen={!!previewLesson && draft.libraryIds.includes(String(previewLesson.id))}
        onToggle={() => previewLesson && onChange({ libraryIds: toggleLibraryId(draft.libraryIds, String(previewLesson.id)) })}
        onClose={() => setPreviewLesson(null)}
        accent={accent}
      />
    </>
  );
}

// ---- Your lessons --------------------------------------------------------------------------

const statusLabelKey = { liveOnly: 'statusLiveOnly', inApp: 'statusInApp', changed: 'statusChanged' } as const;

export function OwnLessons({
  draft,
  onChange,
  accent,
  onEditStart,
  ownerMode = false,
}: {
  draft: Draft;
  onChange: OnChange;
  accent: string;
  onEditStart: () => void;
  // The original Ellie: a lesson also gets a category (its heading in the Vocabulary list).
  ownerMode?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  // 0 = no rating.
  const [difficulty, setDifficulty] = useState(0);
  const [text, setText] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [importNote, setImportNote] = useState<{ text: string; error: boolean } | null>(null);
  const words = useMemo(() => parseWordList(text), [text]);
  const canAdd = title.trim().length > 0 && words.length > 0;
  // With lessons already written the page opens on the list; the form opens with "New lesson" or "Edit".
  const showForm = formOpen || !!editingId || draft.lessons.length === 0;
  // Owner mode: how many of the live lessons the app already holds word for word.
  const lessonsInApp = useMemo(
    () => (ownerMode ? withoutLessonsInApp(draft.lessons, promotedVocabularyLessons).removed : 0),
    [ownerMode, draft.lessons]
  );

  // Headings students already know (the built-in categories), plus any the owner added.
  const categoryChoices = useMemo(() => {
    const names = [...vocabularyCategories.map((entry) => entry.title), ...draft.lessons.map((lesson) => lesson.category)];
    return [...new Set(names.filter(Boolean))];
  }, [draft.lessons]);

  const clearForm = () => {
    setEditingId(null);
    setFormOpen(false);
    setTitle('');
    setCategory('');
    setDescription('');
    setDifficulty(0);
    setText('');
    setThumbnailUrl('');
    setImageUrl('');
    setImportNote(null);
  };

  const startEdit = (lesson: Draft['lessons'][number]) => {
    setEditingId(lesson.id);
    setFormOpen(true);
    setTitle(lesson.title);
    setCategory(ownerMode ? lesson.category : '');
    setDifficulty(lesson.difficulty ?? 0);
    setDescription(lesson.description ?? '');
    setText(wordsToText(lesson.flashcards));
    setThumbnailUrl(lesson.thumbnailUrl ?? '');
    setImageUrl(lesson.imageUrl ?? '');
    setImportNote(null);
    onEditStart();
  };

  // Saving an edit keeps the lesson's id and place, so chapters linked to it keep working.
  const save = () => {
    if (!canAdd) return;
    if (editingId) {
      onChange({
        lessons: draft.lessons.map((lesson) =>
          lesson.id === editingId
            ? {
                ...lesson,
                title: title.trim(),
                description: description.trim(),
                flashcards: words,
                thumbnailUrl,
                imageUrl,
                difficulty: difficulty || undefined,
                ...(ownerMode ? { category: category.trim() || 'Custom' } : {}),
              }
            : lesson
        ),
      });
    } else {
      onChange({
        lessons: [
          ...draft.lessons,
          {
            id: makeTeacherLessonId(),
            title: title.trim(),
            category: ownerMode ? category.trim() || 'Custom' : 'Class lessons',
            description: description.trim(),
            flashcards: words,
            thumbnailUrl,
            imageUrl,
            ...(difficulty ? { difficulty } : {}),
            createdAt: new Date().toISOString(),
          },
        ],
      });
    }
    clearForm();
  };

  const importFile = async () => {
    setImportNote(null);
    try {
      const file = await pickFile('.csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values');
      if (!file) return;
      const imported = tableToWordText(await file.text());
      const count = parseWordList(imported).length;
      if (count === 0) {
        setImportNote({ text: t('importEmpty'), error: true });
        return;
      }
      setText((current) => (current.trim() ? `${current.replace(/\s+$/, '')}\n${imported}` : imported));
      setImportNote({ text: t('importDone', { count }), error: false });
    } catch (caught) {
      setImportNote({ text: caught instanceof Error ? caught.message : t('somethingWrong'), error: true });
    }
  };

  return (
    <>
      <SectionHeader title={t('mineTitle')} subtitle={t('mineSubtitle')} />
      {!showForm && (
        <Pressable
          onPress={() => setFormOpen(true)}
          style={[styles.button, styles.buttonAuto, { backgroundColor: accent, flexDirection: 'row', gap: 8 }]}
          accessibilityRole="button"
        >
          <MaterialIcons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.buttonText}>{t('newLesson')}</Text>
        </Pressable>
      )}
      {showForm && (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{editingId ? t('editLesson') : t('newLesson')}</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('lessonTitlePlaceholder')}
          placeholderTextColor={colors.secondaryText}
          maxLength={120}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('lessonTitlePlaceholder')}
        />
        {ownerMode && (
          <>
            <Text style={[styles.label, { color: colors.secondaryText }]}>{t('categoryLabel')}</Text>
            <TextInput
              value={category}
              onChangeText={setCategory}
              placeholder={t('categoryPlaceholder')}
              placeholderTextColor={colors.secondaryText}
              maxLength={60}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityLabel={t('categoryLabel')}
            />
            <View style={styles.chipRow}>
              {categoryChoices.map((name) => (
                <Pressable
                  key={name}
                  onPress={() => setCategory(name)}
                  style={[styles.chip, { borderColor: category === name ? accent : colors.border, backgroundColor: category === name ? colors.primarySoft : colors.surface }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: category === name }}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{name}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.body, { color: colors.secondaryText }]}>{t('categoryHelp')}</Text>
          </>
        )}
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
                <Text style={[styles.chipText, { color: colors.text }]}>{level === 0 ? t('difficultyNone') : '★'.repeat(level)}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('difficultyHelp')}</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('descriptionPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          maxLength={300}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('descriptionLabel')}
        />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('wordsPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          multiline
          numberOfLines={8}
          style={[styles.input, styles.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('wordsHint')}
        />
        <View style={styles.buttonRow}>
          {Platform.OS === 'web' && (
            <Pressable onPress={importFile} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button">
              <Text style={[styles.chipText, { color: colors.text }]}>{t('importFile')}</Text>
            </Pressable>
          )}
          <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>
            {words.length ? t('wordsFound', { count: words.length }) : t('wordsHint')}
          </Text>
        </View>
        {!!importNote && <Text style={[styles.label, { color: importNote.error ? tones.error : colors.text }]}>{importNote.text}</Text>}
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('groupsHelp')}</Text>

          <View style={styles.slotRow}>
            <ImageSlot
              label={t('cardPicture')}
              hint={t('cardPictureHint')}
              url={thumbnailUrl}
              maxSide={THUMBNAIL_MAX_SIDE}
              frameStyle={styles.slotThumb}
              onChange={setThumbnailUrl}
              accent={accent}
            />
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
            onPress={save}
            disabled={!canAdd}
            style={[styles.button, { backgroundColor: accent }, !canAdd && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{editingId ? t('saveChanges') : t('addToEllie')}</Text>
          </Pressable>
          {(!!editingId || draft.lessons.length > 0) && (
            <Pressable onPress={clearForm} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      )}

      {draft.lessons.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('lessonsAdded')}</Text>
          {ownerMode && (
            <>
              <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('promoteHint')}</Text>
              {lessonsInApp > 0 && (
                <Pressable
                  onPress={() => confirmDestructive(t('clearInAppTitle'), t('clearInAppBody'), () => onChange({ lessons: withoutLessonsInApp(draft.lessons, promotedVocabularyLessons).lessons }))}
                  style={[styles.button, { backgroundColor: colors.surface, alignSelf: 'flex-start' }]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.buttonText, { color: colors.text }]}>{t('clearInApp', { count: lessonsInApp })}</Text>
                </Pressable>
              )}
            </>
          )}
          {draft.lessons.map((lesson, index) => (
            <View key={lesson.id} style={[styles.ownRow, { borderColor: colors.border }]}>
              <View style={[styles.ownThumb, { backgroundColor: colors.surface }]}>
                {lesson.thumbnailUrl ? (
                  <Image source={{ uri: lesson.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <MaterialIcons name="style" size={20} color={colors.secondaryText} />
                )}
              </View>
              <View style={styles.lessonText}>
                <Pressable onPress={() => startEdit(lesson)} accessible={false}>
                  <Text style={[styles.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
                </Pressable>
                <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>
                  {ownerMode ? `${lesson.category} · ` : ''}
                  {t('words', { count: lesson.flashcards.length })}
                  {lesson.difficulty ? ` · ${'★'.repeat(lesson.difficulty)}` : ''}
                  {ownerMode ? ` · ${t(statusLabelKey[lessonAppStatus(lesson, promotedVocabularyLessons)])}` : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => onChange({ lessons: moveItem(draft.lessons, index, -1) })}
                disabled={index === 0}
                style={[styles.iconButton, { borderColor: colors.border }, index === 0 && styles.disabled]}
                accessibilityRole="button"
                accessibilityLabel={`${t('moveUp')}: ${lesson.title}`}
              >
                <MaterialIcons name="arrow-upward" size={20} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => onChange({ lessons: moveItem(draft.lessons, index, 1) })}
                disabled={index === draft.lessons.length - 1}
                style={[styles.iconButton, { borderColor: colors.border }, index === draft.lessons.length - 1 && styles.disabled]}
                accessibilityRole="button"
                accessibilityLabel={`${t('moveDown')}: ${lesson.title}`}
              >
                <MaterialIcons name="arrow-downward" size={20} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => startEdit(lesson)}
                style={[styles.smallButton, { borderColor: editingId === lesson.id ? accent : colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${t('edit')}: ${lesson.title}`}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{t('edit')}</Text>
              </Pressable>
              <Pressable
                onPress={() => onChange({ lessons: duplicateLesson(draft.lessons, lesson.id, t('copySuffix')) })}
                style={[styles.smallButton, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${t('duplicate')}: ${lesson.title}`}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{t('duplicate')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (editingId === lesson.id) clearForm();
                  onChange({ lessons: draft.lessons.filter((item) => item.id !== lesson.id) });
                }}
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

// ---- Chapters ------------------------------------------------------------------------------

export type StudioLink = NonNullable<TeacherChapter['appLinks']>[number];
export type LinkOption = { id: string; title: string; hint: string; thumb?: any };

// The same colours the student's chapter card uses for its Vocabulary and Grammar columns.
const VOCAB_CHIP = { fill: '#FDE8E2', border: '#F2B8A8', text: '#9A3B26' };
const GRAMMAR_CHIP = { fill: '#ECE6FB', border: '#C9BBF0', text: '#4B3A8F' };
const linkKey = (link: StudioLink) => `${link.target}:${link.lessonId ?? link.lessonTitle}`;

// Search a lesson, tap it to link it; linked lessons show as chips that can be removed.
export function LessonLinkPicker({
  label,
  target,
  options,
  links,
  onChange,
  accent,
}: {
  label: string;
  target: 'vocabulary' | 'grammar';
  options: LinkOption[];
  links: StudioLink[];
  onChange: (links: StudioLink[]) => void;
  accent: string;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const [query, setQuery] = useState('');
  const chip = target === 'vocabulary' ? VOCAB_CHIP : GRAMMAR_CHIP;
  const mine = links.filter((link) => link.target === target);
  const chosen = new Set(mine.map((link) => link.lessonId ?? link.lessonTitle));
  const needle = query.trim().toLowerCase();
  const matches = options
    .filter((option) => !chosen.has(option.id) && (!needle || option.title.toLowerCase().includes(needle) || option.hint.toLowerCase().includes(needle)))
    .slice(0, needle ? 8 : 5);

  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>{label}</Text>
      {mine.length > 0 && (
        <View style={styles.chipRow}>
          {mine.map((link) => (
            <Pressable
              key={linkKey(link)}
              onPress={() => onChange(links.filter((other) => other !== link))}
              style={[styles.chip, { backgroundColor: chip.fill, borderColor: chip.border, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
              accessibilityRole="button"
              accessibilityLabel={`${t('remove')}: ${link.lessonTitle}`}
            >
              <Text style={[styles.chipText, { color: chip.text }]}>{link.lessonTitle}</Text>
              <MaterialIcons name="close" size={16} color={chip.text} />
            </Pressable>
          ))}
        </View>
      )}
      {options.length === 0 ? (
        <Text style={[styles.body, { color: colors.secondaryText }]}>{t('pickerEmpty')}</Text>
      ) : (
        <>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('linkPickerSearch')}
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={`${label}: ${t('linkPickerSearch')}`}
          />
          {matches.map((option) => (
            <Pressable
              key={option.id}
              onPress={() => {
                onChange([...links, { target, lessonTitle: option.title, lessonId: option.id }]);
                setQuery('');
              }}
              style={[styles.pickerRow, { borderColor: colors.border, backgroundColor: colors.card }]}
              accessibilityRole="button"
              accessibilityLabel={`${t('addLink')}: ${option.title}`}
            >
              <MaterialIcons name="add-circle-outline" size={20} color={accent} />
              <LessonThumb source={option.thumb} icon={target === 'vocabulary' ? 'style' : 'spellcheck'} size={32} />
              <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]} numberOfLines={1}>{option.title}</Text>
              <Text style={[styles.lessonDesc, { color: colors.secondaryText, marginTop: 0 }]} numberOfLines={1}>{option.hint}</Text>
            </Pressable>
          ))}
          {matches.length === 0 && !!needle && <Text style={[styles.body, { color: colors.secondaryText }]}>{t('noMatch')}</Text>}
        </>
      )}
    </View>
  );
}

export function ChaptersEditor({
  draft,
  onChange,
  accent,
  ownerMode = false,
  onEditStart,
}: {
  draft: Draft;
  onChange: OnChange;
  accent: string;
  // The original Ellie: new chapters go to the end of their level, and every lesson can be linked.
  ownerMode?: boolean;
  // Called when a chapter is opened for editing, so the page can scroll to the form.
  onEditStart?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [level, setLevel] = useState(draft.chapters[draft.chapters.length - 1]?.categoryTitle ?? '');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [links, setLinks] = useState<StudioLink[]>([]);
  const [renaming, setRenaming] = useState<{ from: string; value: string } | null>(null);
  const mode = ownerMode ? 'append' : 'fixed';

  // Levels to pick from: the app's own (6e, 5e...) for the owner, plus any already used here.
  const levelChoices = useMemo(() => {
    const own = draft.chapters.map((chapter) => chapter.categoryTitle);
    const builtIn = ownerMode ? lessonCategories.map((category) => category.title) : [];
    return [...new Set([...builtIn, ...own])];
  }, [draft.chapters, ownerMode]);

  // Vocabulary lessons a chapter can link: the library lessons this Ellie picked (all of them in the
  // original Ellie), and the teacher's own.
  const vocabOptions = useMemo<LinkOption[]>(() => {
    const library = vocabularyCategories
      .flatMap((category) => category.lessons)
      .filter((lesson: any) => ownerMode || draft.libraryIds.includes(String(lesson.id)))
      .map((lesson: any) => ({ id: String(lesson.id), title: String(lesson.title), hint: String(lesson.description ?? ''), thumb: getLessonThumbnailSource(lesson) }));
    return [...draft.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, hint: lesson.category, thumb: lessonImageSource(lesson.thumbnailUrl) })), ...library];
  }, [draft.libraryIds, draft.lessons, ownerMode]);

  // Grammar lessons from the topics this Ellie shows (grammar is the same for everyone).
  const grammarOptions = useMemo<LinkOption[]>(() => {
    const hidden = new Set(ownerMode ? [] : draft.hiddenGrammarTopics);
    const hiddenLessons = new Set(ownerMode ? [] : draft.hiddenGrammarLessons);
    const seen = new Set<string>();
    const options: LinkOption[] = [];
    grammarCategories.forEach((levelGroup) =>
      levelGroup.subcategories.forEach((sub) => {
        if (hidden.has(sub.title)) return;
        sub.lessons.forEach((lesson: any) => {
          const id = String(lesson.id ?? '');
          if (!id || seen.has(id) || lesson.practiceType === 'vocabulary' || hiddenLessons.has(id)) return;
          seen.add(id);
          options.push({ id, title: String(lesson.title), hint: sub.title, thumb: lessonImageSource(lesson.imageUrl) });
        });
      })
    );
    // The original Ellie also links the grammar lessons written in Studio, and the ones promoted into the app.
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
    return options;
  }, [draft.hiddenGrammarTopics, draft.hiddenGrammarLessons, draft.grammarLessons, ownerMode]);

  const trimmedUrl = url.trim();
  const urlProblem = trimmedUrl.length > 0 && !isWebUrl(trimmedUrl);
  const canSave = level.trim().length > 0 && title.trim().length > 0 && !urlProblem && (trimmedUrl.length > 0 || links.length > 0);

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setLinks([]);
  };

  const startEdit = (chapter: TeacherChapter) => {
    setEditingId(chapter.id);
    setLevel(chapter.categoryTitle);
    setTitle(chapter.title);
    setUrl(chapter.url);
    setLinks(chapter.appLinks ?? []);
    onEditStart?.();
  };

  const save = () => {
    if (!canSave) return;
    const appLinks = links.length ? { appLinks: links } : {};
    if (editingId) {
      onChange({
        chapters: renumberChapters(
          draft.chapters.map((chapter) => {
            if (chapter.id !== editingId) return chapter;
            const { appLinks: _old, ...rest } = chapter;
            return { ...rest, categoryTitle: level.trim(), title: title.trim(), url: trimmedUrl, ...appLinks };
          }),
          mode
        ),
      });
    } else {
      onChange({
        chapters: renumberChapters(
          [
            ...draft.chapters,
            { id: makeTeacherChapterId(), categoryTitle: level.trim(), title: title.trim(), url: trimmedUrl, ...appLinks, createdAt: new Date().toISOString() },
          ],
          mode
        ),
      });
    }
    // The level stays, so a teacher can add the next chapter straight away.
    clearForm();
  };

  const saveRename = () => {
    if (!renaming) return;
    const next = renaming.value.trim();
    if (next && next !== renaming.from) onChange({ chapters: renameLevel(draft.chapters, renaming.from, next, mode) });
    setRenaming(null);
  };

  const levels = [...new Set(draft.chapters.map((chapter) => chapter.categoryTitle))];

  return (
    <>
      <SectionHeader title={ownerMode ? t('chaptersYoursTitle') : t('chaptersTitle')} subtitle={t('chaptersSubtitle')} />
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{editingId ? t('editChapter') : t('addChapterTitle')}</Text>

        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('levelLabel')}</Text>
        {levelChoices.length > 0 && (
          <View style={styles.chipRow}>
            {levelChoices.map((name) => (
              <Pressable
                key={name}
                onPress={() => setLevel(name)}
                style={[styles.chip, { borderColor: level === name ? accent : colors.border, backgroundColor: level === name ? colors.primarySoft : colors.surface }]}
                accessibilityRole="button"
                accessibilityState={{ selected: level === name }}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <TextInput
          value={level}
          onChangeText={setLevel}
          placeholder={t('levelPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          maxLength={60}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('levelPlaceholder')}
        />

        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('chapterTitleLabel')}</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('chapterTitlePlaceholder')}
          placeholderTextColor={colors.secondaryText}
          maxLength={120}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('chapterTitlePlaceholder')}
        />

        <Text style={[styles.label, { color: colors.secondaryText }]}>{t('chapterLinkLabel')}</Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder={t('urlPlaceholder')}
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: urlProblem ? tones.error : colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={t('chapterLinkLabel')}
        />
        {urlProblem ? (
          <Text style={[styles.label, { color: tones.error }]}>{t('urlProblem')}</Text>
        ) : (
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('chapterLinkHelp')}</Text>
        )}

        <LessonLinkPicker label={t('vocabLinksLabel')} target="vocabulary" options={vocabOptions} links={links} onChange={setLinks} accent={accent} />
        <LessonLinkPicker label={t('grammarLinksLabel')} target="grammar" options={grammarOptions} links={links} onChange={setLinks} accent={accent} />

        {!canSave && (title.trim().length > 0 || links.length > 0) && !trimmedUrl && links.length === 0 && (
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('chapterNeedsSomething')}</Text>
        )}
        <View style={styles.buttonRow}>
          <Pressable
            onPress={save}
            disabled={!canSave}
            style={[styles.button, { backgroundColor: accent }, !canSave && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{editingId ? t('saveChanges') : t('addChapter')}</Text>
          </Pressable>
          {!!editingId && (
            <Pressable onPress={clearForm} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
            </Pressable>
          )}
        </View>
      </View>

      {levels.map((levelTitle) => {
        const inLevel = draft.chapters.filter((chapter) => chapter.categoryTitle === levelTitle);
        const isRenaming = renaming?.from === levelTitle;
        return (
          <View key={levelTitle} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.groupHeader}>
              {isRenaming ? (
                <>
                  <TextInput
                    value={renaming.value}
                    onChangeText={(value) => setRenaming({ from: levelTitle, value })}
                    onSubmitEditing={saveRename}
                    placeholder={t('groupNamePlaceholder')}
                    placeholderTextColor={colors.secondaryText}
                    maxLength={60}
                    autoFocus
                    style={[styles.input, { flex: 1, minWidth: 160, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                    accessibilityLabel={t('renameGroup')}
                  />
                  <Pressable onPress={saveRename} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
                    <Text style={styles.buttonText}>{t('save')}</Text>
                  </Pressable>
                  <Pressable onPress={() => setRenaming(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
                    <Text style={[styles.buttonText, { color: colors.text }]}>{t('cancel')}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.cardTitle, { color: colors.text, flex: 1, marginBottom: 0 }]}>{levelTitle}</Text>
                  <Pressable
                    onPress={() => setRenaming({ from: levelTitle, value: levelTitle })}
                    style={[styles.smallButton, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('renameGroup')}: ${levelTitle}`}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>{t('renameGroup')}</Text>
                  </Pressable>
                </>
              )}
            </View>
            {inLevel.map((chapter, index) => {
              // A chapter pinned among the built-in ones has its place already; moving it here would do nothing.
              const pinned = ownerMode && isPinnedChapter(chapter);
              const cannotGoUp = pinned || index === 0 || (ownerMode && isPinnedChapter(inLevel[index - 1]));
              const cannotGoDown = pinned || index === inLevel.length - 1 || (ownerMode && isPinnedChapter(inLevel[index + 1]));
              return (
                <View key={chapter.id} style={[styles.ownRow, { borderColor: colors.border }]}>
                  <View style={styles.lessonText}>
                    <Text style={[styles.lessonTitle, { color: colors.text }]}>{chapter.title}</Text>
                    <View style={[styles.chipRow, { marginTop: 4 }]}>
                      {!!chapter.url && (
                        <View style={[styles.miniChip, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                          <MaterialIcons name="open-in-new" size={12} color={colors.secondaryText} />
                          <Text style={[styles.miniChipText, { color: colors.secondaryText }]}>{t('webLinked')}</Text>
                        </View>
                      )}
                      {(chapter.appLinks ?? []).map((link) => {
                        const chip = link.target === 'vocabulary' ? VOCAB_CHIP : GRAMMAR_CHIP;
                        return (
                          <View key={linkKey(link)} style={[styles.miniChip, { borderColor: chip.border, backgroundColor: chip.fill }]}>
                            <Text style={[styles.miniChipText, { color: chip.text }]}>{link.lessonTitle}</Text>
                          </View>
                        );
                      })}
                    </View>
                    {pinned && <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>{t('fixedPlace', { count: chapter.position ?? 0 })}</Text>}
                  </View>
                  <Pressable
                    onPress={() => onChange({ chapters: moveChapter(draft.chapters, chapter.id, -1, mode) })}
                    disabled={cannotGoUp}
                    style={[styles.iconButton, { borderColor: colors.border }, cannotGoUp && styles.disabled]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('moveUp')}: ${chapter.title}`}
                  >
                    <MaterialIcons name="arrow-upward" size={20} color={colors.text} />
                  </Pressable>
                  <Pressable
                    onPress={() => onChange({ chapters: moveChapter(draft.chapters, chapter.id, 1, mode) })}
                    disabled={cannotGoDown}
                    style={[styles.iconButton, { borderColor: colors.border }, cannotGoDown && styles.disabled]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('moveDown')}: ${chapter.title}`}
                  >
                    <MaterialIcons name="arrow-downward" size={20} color={colors.text} />
                  </Pressable>
                  <Pressable
                    onPress={() => startEdit(chapter)}
                    style={[styles.smallButton, { borderColor: editingId === chapter.id ? accent : colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('edit')}: ${chapter.title}`}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>{t('edit')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (editingId === chapter.id) clearForm();
                      onChange({ chapters: renumberChapters(draft.chapters.filter((item) => item.id !== chapter.id), mode) });
                    }}
                    style={[styles.smallButton, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('remove')}: ${chapter.title}`}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>{t('remove')}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        );
      })}
    </>
  );
}

// ---- Original Ellie overview ---------------------------------------------------------------

// "N openings in the last 7 days" and one bar per day: how many times Ellie was opened on a device.
function UsageStats({ stats, accent, title, none }: { stats: DailyOpens[]; accent: string; title: string; none: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const weekTotal = stats.slice(-7).reduce((sum, day) => sum + day.opens, 0);
  const maxOpens = Math.max(1, ...stats.map((day) => day.opens));

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>
      {weekTotal === 0 ? (
        <Text style={[styles.body, { color: colors.secondaryText }]}>{none}</Text>
      ) : (
        <>
          <Text style={[styles.linkText, { color: colors.text }]}>{t('statsWeek', { count: weekTotal })}</Text>
          <View style={styles.statBars}>
            {stats.map((day) => (
              <View
                key={day.day}
                accessibilityLabel={`${day.day}: ${day.opens}`}
                style={[styles.statBar, { backgroundColor: accent, height: Math.max(2, Math.round((day.opens / maxOpens) * 64)) }]}
              />
            ))}
          </View>
        </>
      )}
      <Text style={[styles.body, { color: colors.secondaryText }]}>{t('statsNote')}</Text>
    </View>
  );
}

export function OriginalHome({
  draft,
  onGo,
  accent,
  stats,
}: {
  draft: Draft;
  onGo: (section: Section) => void;
  accent: string;
  stats: DailyOpens[];
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };
  const grammarCount = draft.grammarLessons?.length ?? 0;
  const nothing = draft.lessons.length + draft.chapters.length + grammarCount === 0;
  const tiles: { go: Section; label: string; count: number; icon: string }[] = [
    { go: 'mine', label: t('navOwnerVocab'), count: draft.lessons.length, icon: 'style' },
    { go: 'ownerGrammar', label: t('navOwnerGrammar'), count: grammarCount, icon: 'spellcheck' },
    { go: 'chapters', label: t('navOwnerChapters'), count: draft.chapters.length, icon: 'bookmarks' },
  ];
  const hows = [t('originalHow1'), t('originalHow2'), t('originalHow3')];

  return (
    <>
      <SectionHeader title={t('originalTitle')} subtitle={t('originalSubtitle')} />

      <UsageStats stats={stats} accent={accent} title={t('statsOriginalTitle')} none={t('statsOriginalNone')} />

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('originalAddedTitle')}</Text>
        {nothing && <Text style={[styles.body, { color: colors.secondaryText }]}>{t('originalNothing')}</Text>}
        <View style={styles.statTiles}>
          {tiles.map((tile) => (
            <Pressable
              key={tile.go}
              onPress={() => onGo(tile.go)}
              style={[styles.statTile, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={`${tile.label}: ${tile.count}`}
            >
              <MaterialIcons name={tile.icon as any} size={22} color={accent} />
              <Text style={[styles.statNumber, { color: colors.text }]}>{tile.count}</Text>
              <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{tile.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t('originalHowTitle')}</Text>
        {hows.map((text) => (
          <View key={text} style={styles.ruleRow}>
            <Text style={[styles.body, { color: colors.secondaryText }]}>•</Text>
            <Text style={[styles.body, { color: colors.secondaryText, flex: 1 }]}>{text}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

// ---- Grammar -------------------------------------------------------------------------------

// A topic is on, partly on (some of its lessons are off) or off. Opening a topic with the arrow
// lets the teacher switch single lessons off; an off topic hides all of its lessons.
export function GrammarTopics({ draft, onChange, accent }: { draft: Draft; onChange: OnChange; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const hiddenLessons = useMemo(() => new Set(draft.hiddenGrammarLessons), [draft.hiddenGrammarLessons]);
  // Topics that already have lessons switched off start open, so nothing is hidden from the teacher.
  const [open, setOpen] = useState<Set<string>>(
    () =>
      new Set(
        grammarCategories.flatMap((level) =>
          level.subcategories
            .filter((sub) => sub.lessons.some((lesson: any) => draft.hiddenGrammarLessons.includes(String(lesson.id))))
            .map((sub) => sub.title)
        )
      )
  );

  const toggleOpen = (title: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  // off -> on; on -> off; partly on -> every lesson of the topic back on.
  const cycleTopic = (sub: { title: string; lessons: any[] }, state: 'on' | 'some' | 'off') => {
    if (state === 'off') {
      onChange({ hiddenGrammarTopics: draft.hiddenGrammarTopics.filter((title) => title !== sub.title) });
    } else if (state === 'some') {
      const ids = new Set(sub.lessons.map((lesson: any) => String(lesson.id)));
      onChange({ hiddenGrammarLessons: draft.hiddenGrammarLessons.filter((id) => !ids.has(id)) });
    } else {
      onChange({ hiddenGrammarTopics: [...draft.hiddenGrammarTopics, sub.title] });
    }
  };

  return (
    <>
      <SectionHeader title={t('grammarTitle')} subtitle={t('grammarIntro')} />
      {grammarCategories.map((level) => (
        <View key={level.group} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{level.title}</Text>
          {level.subcategories.map((sub) => {
            const topicOn = !draft.hiddenGrammarTopics.includes(sub.title);
            const total = sub.lessons.length;
            const hiddenCount = sub.lessons.filter((lesson: any) => hiddenLessons.has(String(lesson.id))).length;
            const state: 'on' | 'some' | 'off' = !topicOn ? 'off' : hiddenCount === 0 ? 'on' : 'some';
            const isOpen = open.has(sub.title);
            return (
              <View key={sub.title} style={[styles.topicBlock, { borderColor: state === 'off' ? colors.border : accent, backgroundColor: state === 'off' ? colors.surface : colors.card }]}>
                <View style={styles.topicHeader}>
                  <Pressable
                    onPress={() => cycleTopic(sub, state)}
                    style={styles.topicCheck}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: state === 'on' ? true : state === 'some' ? 'mixed' : false }}
                    accessibilityLabel={sub.title}
                  >
                    <MaterialIcons
                      name={state === 'on' ? 'check-box' : state === 'some' ? 'indeterminate-check-box' : 'check-box-outline-blank'}
                      size={26}
                      color={state === 'off' ? colors.secondaryText : accent}
                    />
                  </Pressable>
                  <Pressable onPress={() => toggleOpen(sub.title)} style={styles.topicTitleButton} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
                    <View style={styles.lessonText}>
                      <Text style={[styles.lessonTitle, { color: colors.text }]}>{sub.title}</Text>
                      <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>
                        {state === 'off' ? t('topicOff') : t('topicLessonsOn', { count: total - hiddenCount, total })}
                      </Text>
                    </View>
                    <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={24} color={colors.secondaryText} />
                  </Pressable>
                </View>
                {isOpen && (
                  <View style={styles.topicLessons}>
                    {sub.lessons.map((lesson: any) => {
                      const id = String(lesson.id);
                      const lessonOn = !hiddenLessons.has(id);
                      return (
                        <Pressable
                          key={id}
                          onPress={() => onChange({ hiddenGrammarLessons: toggleLibraryId(draft.hiddenGrammarLessons, id) })}
                          disabled={state === 'off'}
                          style={[styles.topicLessonRow, state === 'off' && styles.disabled]}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: lessonOn && state !== 'off', disabled: state === 'off' }}
                          accessibilityLabel={String(lesson.title)}
                        >
                          <MaterialIcons name={lessonOn ? 'check-box' : 'check-box-outline-blank'} size={22} color={lessonOn ? accent : colors.secondaryText} />
                          <Text style={[styles.lessonDesc, { color: colors.text, marginTop: 0, flex: 1, fontSize: 14 }]}>{lesson.title}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </>
  );
}
