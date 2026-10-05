import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import BackButton from '../shared/BackButton';
import { useTheme } from '../settings/ThemeContext';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import {
  createTeacherPack,
  fetchTeacherSpace,
  publishTeacherPack,
  type TeacherPack,
} from './teacherPackApi';
import {
  isWebUrl,
  makeTeacherChapterId,
  makeTeacherLessonId,
  parseWordList,
  sameContent,
  toggleLibraryCategory,
  toggleLibraryId,
  type PackDraft,
} from './teacherPackLogic';

type Section = 'class' | 'library' | 'mine' | 'chapters' | 'grammar';
type Draft = PackDraft;

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'class', label: 'Your class' },
  { id: 'library', label: 'Lesson library' },
  { id: 'mine', label: 'Your lessons' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'grammar', label: 'Grammar' },
];

const toDraft = (pack: TeacherPack): Draft => ({
  name: pack.name,
  welcome: pack.welcome,
  libraryIds: pack.libraryIds,
  lessons: pack.lessons,
  chapters: pack.chapters,
  hiddenGrammarTopics: pack.hiddenGrammarTopics,
});

export default function TeacherSpaceScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [packs, setPacks] = useState<TeacherPack[]>([]);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [section, setSection] = useState<Section>('class');
  const [isBusy, setIsBusy] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const space = await fetchTeacherSpace();
      if (!space.isTeacher) {
        setLoadError('This account is not set up as a teacher account yet.');
        return;
      }
      setPacks(space.packs);
      const first = space.packs[0] ?? null;
      setActiveCode(first?.code ?? null);
      setDraft(first ? toDraft(first) : null);
      setSaved(first ? toDraft(first) : null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your classes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activePack = packs.find((pack) => pack.code === activeCode) ?? null;
  const isDirty = !!draft && !!saved && !sameContent(draft, saved);

  const selectPack = (pack: TeacherPack) => {
    if (isDirty) {
      Alert.alert('Unpublished changes', 'Publish or reload before switching class.');
      return;
    }
    setActiveCode(pack.code);
    setDraft(toDraft(pack));
    setSaved(toDraft(pack));
  };

  const handleCreate = async () => {
    setIsBusy(true);
    try {
      const pack = await createTeacherPack(newClassName);
      setPacks((current) => [...current, pack]);
      setActiveCode(pack.code);
      setDraft(toDraft(pack));
      setSaved(toDraft(pack));
      setNewClassName('');
      setSection('library');
    } catch (error) {
      Alert.alert('Could not create the class', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!activePack || !draft) return;
    setIsBusy(true);
    try {
      const result = await publishTeacherPack({ code: activePack.code, ...draft });
      const updated: TeacherPack = { ...activePack, ...draft, version: result.version, publishedAt: result.publishedAt };
      setPacks((current) => current.map((pack) => (pack.code === updated.code ? updated : pack)));
      setSaved({ ...draft });
    } catch (error) {
      Alert.alert('Could not publish', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopy = () => {
    if (!activePack) return;
    const clipboard = (globalThis as any).navigator?.clipboard;
    clipboard?.writeText?.(activePack.code)?.then?.(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  const updateDraft = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  const accent = colors.primary;
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };

  const header = (
    <>
      <BackButton label="Back to Settings" onPress={() => navigation.goBack()} />
      <View style={styles.header}>
        <Text style={[styles.eyebrow, { color: colors.secondaryText }]}>Teacher space</Text>
        <Text style={[styles.title, { color: colors.text }]}>Your classes</Text>
      </View>
    </>
  );

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ActivityIndicator color={accent} />
      </View>
    );
  }

  if (loadError) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ paddingTop: insets.top }}>
        {header}
        <View style={[styles.card, cardStyle]}>
          <Text style={[styles.body, { color: colors.text }]}>{loadError}</Text>
          <Pressable onPress={load} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const createRow = (
    <View style={[styles.card, cardStyle]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{packs.length ? 'Add another class' : 'Create your first class'}</Text>
      <TextInput
        value={newClassName}
        onChangeText={setNewClassName}
        placeholder="Class name, for example 6B English"
        placeholderTextColor={colors.secondaryText}
        maxLength={60}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        accessibilityLabel="New class name"
      />
      <Pressable
        onPress={handleCreate}
        disabled={isBusy || !newClassName.trim()}
        style={[styles.button, { backgroundColor: accent }, (isBusy || !newClassName.trim()) && styles.disabled]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Create class</Text>
      </Pressable>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top, paddingBottom: 24 }]}>
        {header}

        {packs.length > 1 && (
          <View style={styles.chipRow}>
            {packs.map((pack) => (
              <Pressable
                key={pack.code}
                onPress={() => selectPack(pack)}
                style={[styles.chip, { borderColor: pack.code === activeCode ? accent : colors.border, backgroundColor: colors.card }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{pack.name}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {!activePack || !draft ? (
          createRow
        ) : (
          <>
            <View style={styles.chipRow}>
              {SECTIONS.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setSection(item.id)}
                  style={[styles.tab, { borderColor: section === item.id ? accent : colors.border, backgroundColor: section === item.id ? colors.primarySoft : colors.card }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: section === item.id }}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>

            {section === 'class' && (
              <>
                <View style={[styles.card, cardStyle]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>Class code</Text>
                  <Text style={[styles.code, { color: colors.text }]}>{activePack.code}</Text>
                  <Text style={[styles.body, { color: colors.secondaryText }]}>
                    Students open Ellie, go to Settings, and type this code. They then see your lessons. Grammar is the same for everyone.
                  </Text>
                  {Platform.OS === 'web' && (
                    <Pressable onPress={handleCopy} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
                      <Text style={styles.buttonText}>{copied ? 'Copied' : 'Copy code'}</Text>
                    </Pressable>
                  )}
                </View>
                <View style={[styles.card, cardStyle]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>Class name</Text>
                  <TextInput
                    value={draft.name}
                    onChangeText={(name) => updateDraft({ name })}
                    maxLength={60}
                    style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                    accessibilityLabel="Class name"
                  />
                </View>
                <View style={[styles.card, cardStyle]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>Welcome message</Text>
                  <Text style={[styles.body, { color: colors.secondaryText }]}>Shown at the top of your students' home screen. Leave empty to show nothing.</Text>
                  <TextInput
                    value={draft.welcome}
                    onChangeText={(welcome) => updateDraft({ welcome })}
                    maxLength={300}
                    multiline
                    numberOfLines={3}
                    style={[styles.input, styles.shortMultiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                    accessibilityLabel="Welcome message"
                  />
                </View>
                {createRow}
              </>
            )}

            {section === 'library' && (
              <LibraryPicker draft={draft} onChange={updateDraft} accent={accent} />
            )}

            {section === 'mine' && (
              <OwnLessons draft={draft} onChange={updateDraft} accent={accent} />
            )}

            {section === 'chapters' && (
              <ChaptersEditor draft={draft} onChange={updateDraft} accent={accent} />
            )}

            {section === 'grammar' && (
              <GrammarTopics draft={draft} onChange={updateDraft} accent={accent} />
            )}
          </>
        )}
      </ScrollView>

      {activePack && draft && (
        <View style={[styles.publishBar, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: insets.bottom + 12 }]}>
          <Text style={[styles.publishText, { color: colors.text }]}>
            {isDirty
              ? 'You have changes students cannot see yet.'
              : activePack.version > 1
                ? 'Published. Your students have the latest version.'
                : 'Choose lessons, then publish.'}
          </Text>
          <Pressable
            onPress={handlePublish}
            disabled={isBusy || !isDirty}
            style={[styles.button, styles.publishButton, { backgroundColor: accent }, (isBusy || !isDirty) && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{isBusy ? 'Publishing…' : 'Publish to my students'}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function LibraryPicker({ draft, onChange, accent }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; accent: string }) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const total = useMemo(() => vocabularyCategories.reduce((sum, category) => sum + category.lessons.length, 0), []);
  const needle = query.trim().toLowerCase();

  const categories = useMemo(
    () =>
      vocabularyCategories
        .map((category) => ({
          ...category,
          visible: category.lessons.filter(
            (lesson: any) =>
              !needle ||
              String(lesson.title).toLowerCase().includes(needle) ||
              String(lesson.description ?? '').toLowerCase().includes(needle)
          ),
        }))
        .filter((category) => category.visible.length > 0),
    [needle]
  );

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Choose from MrFaivre's lessons</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          Tick the vocabulary lessons your class should have. They stay linked to the original, so improvements reach your students too.
        </Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search lessons"
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Search lessons"
        />
        <Text style={[styles.label, { color: colors.text }]}>{draft.libraryIds.length} of {total} lessons chosen</Text>
      </View>

      {categories.map((category) => {
        const ids = category.lessons.map((lesson: any) => String(lesson.id));
        const picked = ids.filter((id) => draft.libraryIds.includes(id)).length;
        const isOpen = needle ? true : !closed.has(category.title);
        return (
          <View key={category.title} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
                <MaterialIcons name={isOpen ? 'expand-more' : 'chevron-right'} size={22} color={colors.secondaryText} />
                <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>{category.title}</Text>
                <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>{picked} of {ids.length}</Text>
              </Pressable>
              <Pressable
                onPress={() => onChange({ libraryIds: toggleLibraryCategory(draft.libraryIds, ids) })}
                style={[styles.smallButton, { borderColor: colors.border }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{picked === ids.length ? 'Clear all' : 'Select all'}</Text>
              </Pressable>
            </View>
            {isOpen && (
              <View style={styles.lessonGrid}>
                {category.visible.map((lesson: any) => {
                  const id = String(lesson.id);
                  const checked = draft.libraryIds.includes(id);
                  return (
                    <Pressable
                      key={id}
                      onPress={() => onChange({ libraryIds: toggleLibraryId(draft.libraryIds, id) })}
                      style={[styles.lessonRow, { borderColor: checked ? accent : colors.border, backgroundColor: checked ? colors.primarySoft : colors.surface }]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={lesson.title}
                    >
                      <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={24} color={checked ? accent : colors.secondaryText} />
                      <View style={styles.lessonText}>
                        <Text style={[styles.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
                        {!!lesson.description && <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>{lesson.description}</Text>}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
      {categories.length === 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.secondaryText }]}>No lesson matches this search.</Text>
        </View>
      )}
    </>
  );
}

function ChaptersEditor({ draft, onChange, accent }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; accent: string }) {
  const { colors } = useTheme();
  const [level, setLevel] = useState(draft.chapters[draft.chapters.length - 1]?.categoryTitle ?? '');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [linkedId, setLinkedId] = useState<string | null>(null);

  // Lessons a chapter can open: the library lessons this class picked, and the teacher's own.
  const linkable = useMemo(() => {
    const library = vocabularyCategories
      .flatMap((category) => category.lessons)
      .filter((lesson: any) => draft.libraryIds.includes(String(lesson.id)))
      .map((lesson: any) => ({ id: String(lesson.id), title: String(lesson.title) }));
    return [...library, ...draft.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title }))];
  }, [draft.libraryIds, draft.lessons]);

  const trimmedUrl = url.trim();
  const urlProblem = trimmedUrl.length > 0 && !isWebUrl(trimmedUrl);
  const linked = linkable.find((lesson) => lesson.id === linkedId) ?? null;
  const canAdd = level.trim().length > 0 && title.trim().length > 0 && !urlProblem && (trimmedUrl.length > 0 || !!linked);

  const add = () => {
    if (!canAdd) return;
    onChange({
      chapters: [
        ...draft.chapters,
        {
          id: makeTeacherChapterId(),
          categoryTitle: level.trim(),
          title: title.trim(),
          url: trimmedUrl,
          ...(linked ? { appLink: { target: 'vocabulary' as const, lessonTitle: linked.title, lessonId: linked.id } } : {}),
          createdAt: new Date().toISOString(),
        },
      ],
    });
    setTitle('');
    setUrl('');
    setLinkedId(null);
  };

  const levels = [...new Set(draft.chapters.map((chapter) => chapter.categoryTitle))];

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Add a chapter</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          Chapters appear on your students' Lessons tab, grouped by level. Link your own sheet or page, and optionally a vocabulary lesson to revise with it.
        </Text>
        <TextInput
          value={level}
          onChangeText={setLevel}
          placeholder="Level or group, for example 6B"
          placeholderTextColor={colors.secondaryText}
          maxLength={60}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Level or group"
        />
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Chapter title"
          placeholderTextColor={colors.secondaryText}
          maxLength={120}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Chapter title"
        />
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="Link to your sheet (https://...)"
          placeholderTextColor={colors.secondaryText}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: urlProblem ? '#B91C1C' : colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Link to your sheet"
        />
        {urlProblem && <Text style={[styles.label, { color: '#B91C1C' }]}>The link must start with http:// or https://</Text>}
        {linkable.length > 0 && (
          <>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Vocabulary lesson to open with it (optional)</Text>
            <View style={styles.chipRow}>
              {linkable.map((lesson) => (
                <Pressable
                  key={lesson.id}
                  onPress={() => setLinkedId(linkedId === lesson.id ? null : lesson.id)}
                  style={[styles.chip, { borderColor: linkedId === lesson.id ? accent : colors.border, backgroundColor: linkedId === lesson.id ? colors.primarySoft : colors.surface }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: linkedId === lesson.id }}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{lesson.title}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <Pressable
          onPress={add}
          disabled={!canAdd}
          style={[styles.button, { backgroundColor: accent }, !canAdd && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Add chapter</Text>
        </Pressable>
      </View>

      {levels.map((levelTitle) => (
        <View key={levelTitle} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{levelTitle}</Text>
          {draft.chapters
            .filter((chapter) => chapter.categoryTitle === levelTitle)
            .map((chapter) => (
              <View key={chapter.id} style={[styles.ownRow, { borderColor: colors.border }]}>
                <View style={styles.lessonText}>
                  <Text style={[styles.lessonTitle, { color: colors.text }]}>{chapter.title}</Text>
                  {!!chapter.appLink && <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>Opens: {chapter.appLink.lessonTitle}</Text>}
                </View>
                <Pressable
                  onPress={() => onChange({ chapters: draft.chapters.filter((item) => item.id !== chapter.id) })}
                  style={[styles.smallButton, { borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={'Remove ' + chapter.title}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>Remove</Text>
                </Pressable>
              </View>
            ))}
        </View>
      ))}
    </>
  );
}

function GrammarTopics({ draft, onChange, accent }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; accent: string }) {
  const { colors } = useTheme();

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Grammar your class sees</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          Every topic is on by default. Untick the topics you have not taught yet; students will not see them in Grammar or in search.
        </Text>
      </View>
      {grammarCategories.map((level) => (
        <View key={level.group} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{level.title}</Text>
          <View style={styles.lessonGrid}>
            {level.subcategories.map((sub) => {
              const checked = !draft.hiddenGrammarTopics.includes(sub.title);
              return (
                <Pressable
                  key={sub.title}
                  onPress={() => onChange({ hiddenGrammarTopics: toggleLibraryId(draft.hiddenGrammarTopics, sub.title) })}
                  style={[styles.lessonRow, { borderColor: checked ? accent : colors.border, backgroundColor: checked ? colors.primarySoft : colors.surface }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={sub.title}
                >
                  <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={24} color={checked ? accent : colors.secondaryText} />
                  <View style={styles.lessonText}>
                    <Text style={[styles.lessonTitle, { color: colors.text }]}>{sub.title}</Text>
                    <Text style={[styles.lessonDesc, { color: colors.secondaryText }]}>
                      {sub.lessons.map((lesson: any) => lesson.title).join(', ')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

function OwnLessons({ draft, onChange, accent }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; accent: string }) {
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const words = useMemo(() => parseWordList(text), [text]);
  const canAdd = title.trim().length > 0 && words.length > 0;

  const add = () => {
    if (!canAdd) return;
    onChange({
      lessons: [
        ...draft.lessons,
        { id: makeTeacherLessonId(), title: title.trim(), category: 'Class lessons', flashcards: words, createdAt: new Date().toISOString() },
      ],
    });
    setTitle('');
    setText('');
  };

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Add your own lesson</Text>
        <Text style={[styles.body, { color: colors.secondaryText }]}>
          Paste a word list from a spreadsheet. One word per line, with the translation after a tab, a comma or a semicolon.
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Lesson title"
          placeholderTextColor={colors.secondaryText}
          maxLength={120}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Lesson title"
        />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={'pea, pois\ncarrot, carotte\nleek, poireau'}
          placeholderTextColor={colors.secondaryText}
          multiline
          numberOfLines={8}
          style={[styles.input, styles.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel="Words"
        />
        <Text style={[styles.label, { color: colors.secondaryText }]}>
          {words.length ? `${words.length} ${words.length === 1 ? 'word' : 'words'} found` : 'Your words are counted here as you type.'}
        </Text>
        <Pressable
          onPress={add}
          disabled={!canAdd}
          style={[styles.button, { backgroundColor: accent }, !canAdd && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Add to my class</Text>
        </Pressable>
      </View>

      {draft.lessons.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Lessons you added</Text>
          {draft.lessons.map((lesson) => (
            <View key={lesson.id} style={[styles.ownRow, { borderColor: colors.border }]}>
              <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]}>{lesson.title}</Text>
              <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>{lesson.flashcards.length} words</Text>
              <Pressable
                onPress={() => onChange({ lessons: draft.lessons.filter((item) => item.id !== lesson.id) })}
                style={[styles.smallButton, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${lesson.title}`}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { width: '100%', maxWidth: 900, alignSelf: 'center', paddingHorizontal: 16, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingVertical: 6 },
  eyebrow: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 28, fontWeight: '800', marginTop: 2 },
  card: { borderWidth: 1.5, borderRadius: 14, padding: 16, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  code: { fontSize: 40, fontWeight: '800', letterSpacing: 4 },
  input: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44 },
  multiline: { minHeight: 160, textAlignVertical: 'top' },
  shortMultiline: { minHeight: 80, textAlignVertical: 'top' },
  button: { minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  tab: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700' },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  categoryTitleButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, flexShrink: 1 },
  smallButton: { minHeight: 40, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center' },
  lessonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lessonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1.5, borderRadius: 12, padding: 12, flexGrow: 1, flexBasis: 260, minHeight: 44 },
  lessonText: { flex: 1 },
  lessonTitle: { fontSize: 15, fontWeight: '700' },
  lessonDesc: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  ownRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingTop: 10 },
  publishBar: { borderTopWidth: 1, paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  publishText: { flex: 1, minWidth: 220, fontSize: 14, fontWeight: '700' },
  publishButton: { minHeight: 48 },
});
