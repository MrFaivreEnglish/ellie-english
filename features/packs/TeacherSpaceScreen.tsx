import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { studentAppUrl } from '../../lib/config';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import { LESSON_IMAGE_MAX_SIDE, THUMBNAIL_MAX_SIDE, pickImageFile, uploadTeacherImage } from './teacherImages';
import {
  createTeacherPack,
  fetchTeacherSpace,
  registerAsTeacher,
  publishTeacherPack,
  type TeacherPack,
} from './teacherPackApi';
import {
  isWebUrl,
  makeTeacherChapterId,
  countLessonWords,
  makeTeacherLink,
  makeTeacherLessonId,
  parseWordList,
  sameContent,
  wordsToText,
  toggleLibraryCategory,
  toggleLibraryId,
  type PackDraft,
} from './teacherPackLogic';

type Section = 'home' | 'library' | 'mine' | 'chapters' | 'grammar';
type Draft = PackDraft;

const WIDE_BREAKPOINT = 960;

// A plain-language summary shown before a teacher starts. A draft, not a legal contract.
const STUDIO_RULES = [
  'Ellie and its lessons belong to Mr Faivre. You may use them with your own students inside your Ellie. You may not copy, resell or share them elsewhere.',
  'What you create (your lessons, pictures and chapters) stays yours. You allow Ellie to store it and show it to your students.',
  'Only upload material you have the right to use.',
  'Your students are often minors: do not collect their personal data through your Ellie.',
  'Access is free while we test. Paid access may come later, and you will be told first.',
];
const GRAMMAR_TOPIC_COUNT = new Set(
  grammarCategories.flatMap((level) => level.subcategories.map((sub) => sub.title))
).size;
const LIBRARY_LESSON_COUNT = vocabularyCategories.reduce((sum, category) => sum + category.lessons.length, 0);

const toDraft = (pack: TeacherPack): Draft => ({
  name: pack.name,
  welcome: pack.welcome,
  libraryIds: pack.libraryIds,
  lessons: pack.lessons,
  chapters: pack.chapters,
  hiddenGrammarTopics: pack.hiddenGrammarTopics,
});

// A teacher has exactly one Ellie: their own version, with content for all their groups.
export default function TeacherSpaceScreen({ username, onSignOut }: { username?: string; onSignOut: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isWide = width >= WIDE_BREAKPOINT;

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [pack, setPack] = useState<TeacherPack | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [section, setSection] = useState<Section>('home');
  const [isBusy, setIsBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const space = await fetchTeacherSpace();
      setNeedsRegistration(!space.isTeacher);
      if (!space.isTeacher) return;
      const mine = space.packs[0] ?? null;
      setPack(mine);
      setDraft(mine ? toDraft(mine) : null);
      setSaved(mine ? toDraft(mine) : null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your Ellie.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isDirty = !!draft && !!saved && !sameContent(draft, saved);

  const handleRegister = async () => {
    setIsBusy(true);
    try {
      await registerAsTeacher();
      await load();
    } catch (error) {
      Alert.alert('Could not start', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreate = async () => {
    setIsBusy(true);
    try {
      const created = await createTeacherPack(newName);
      setPack(created);
      setDraft(toDraft(created));
      setSaved(toDraft(created));
      setNewName('');
      setSection('library');
    } catch (error) {
      Alert.alert('Could not set up your Ellie', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!pack || !draft) return;
    setIsBusy(true);
    try {
      const result = await publishTeacherPack({ code: pack.code, ...draft });
      setPack({ ...pack, ...draft, version: result.version, publishedAt: result.publishedAt });
      setSaved({ ...draft });
    } catch (error) {
      Alert.alert('Could not publish', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopy = (what: 'code' | 'link') => {
    if (!pack) return;
    const text = what === 'code' ? pack.code : makeTeacherLink(studentAppUrl, pack.code);
    const clipboard = (globalThis as any).navigator?.clipboard;
    clipboard?.writeText?.(text)?.then?.(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    });
  };

  const updateDraft = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  const accent = colors.primary;
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };

  const topBar = (
    <View style={[styles.topBar, { backgroundColor: colors.card, borderColor: colors.border, paddingTop: insets.top + 10 }]}>
      <View style={styles.topBarRow}>
        <View style={styles.brandRow}>
          <Text style={[styles.brand, { color: accent }]}>Ellie</Text>
          <Text style={[styles.brandSub, { color: colors.secondaryText }]}>Studio</Text>
        </View>
        <View style={styles.brandRow}>
          {pack && (
            <>
              <Text style={[styles.topName, { color: colors.text }]}>{draft?.name.trim() || pack.name}</Text>
              <View style={[styles.codePill, { backgroundColor: colors.surface }]}>
                <Text style={[styles.codePillText, { color: colors.text }]}>{pack.code}</Text>
              </View>
            </>
          )}
          <Pressable
            onPress={onSignOut}
            style={[styles.smallButton, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <Text style={[styles.chipText, { color: colors.text }]}>{username ? `Sign out (${username})` : 'Sign out'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ActivityIndicator color={accent} />
      </View>
    );
  }

  if (needsRegistration) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <ScrollView contentContainerStyle={styles.errorScroll}>
          <View style={[styles.card, cardStyle, styles.errorCard]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Build your own Ellie</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>
              Choose lessons, add your own, and get a link for your students. It is free while we test.
            </Text>
            <Text style={[styles.label, { color: colors.text, marginTop: 6 }]}>The rules, in short</Text>
            {STUDIO_RULES.map((rule) => (
              <View key={rule} style={styles.ruleRow}>
                <Text style={[styles.body, { color: colors.secondaryText }]}>•</Text>
                <Text style={[styles.body, { color: colors.secondaryText, flex: 1 }]}>{rule}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => setAcceptedRules(!acceptedRules)}
              style={styles.ruleRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedRules }}
              accessibilityLabel="I accept the rules"
            >
              <MaterialIcons name={acceptedRules ? 'check-box' : 'check-box-outline-blank'} size={26} color={acceptedRules ? accent : colors.secondaryText} />
              <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]}>I have read and accept these rules</Text>
            </Pressable>
            <Pressable
              onPress={handleRegister}
              disabled={isBusy || !acceptedRules}
              style={[styles.button, { backgroundColor: accent }, (isBusy || !acceptedRules) && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{isBusy ? 'Starting…' : 'Start building my Ellie'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          <Text style={[styles.body, { color: colors.text }]}>{loadError}</Text>
          <Pressable onPress={load} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!pack || !draft) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Set up your Ellie</Text>
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            You get your own version of Ellie, with lessons for all your groups. Choose the name your students will see.
          </Text>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="For example: Mr Dupont"
            placeholderTextColor={colors.secondaryText}
            maxLength={60}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel="Your name"
          />
          <Pressable
            onPress={handleCreate}
            disabled={isBusy || !newName.trim()}
            style={[styles.button, { backgroundColor: accent }, (isBusy || !newName.trim()) && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Create my Ellie</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const hiddenCount = draft.hiddenGrammarTopics.length;
  const navItems: { id: Section; label: string; hint: string }[] = [
    { id: 'home', label: 'Your Ellie', hint: 'Code and set-up' },
    { id: 'library', label: 'Lesson library', hint: `${draft.libraryIds.length} of ${LIBRARY_LESSON_COUNT} chosen` },
    { id: 'mine', label: 'Your lessons', hint: draft.lessons.length ? `${draft.lessons.length} added` : 'Add your own words' },
    { id: 'chapters', label: 'Chapters', hint: draft.chapters.length ? `${draft.chapters.length} added` : 'Link your sheets' },
    { id: 'grammar', label: 'Grammar', hint: hiddenCount ? `${hiddenCount} topics hidden` : 'All topics on' },
  ];

  const steps = [
    { title: 'Choose your lessons', detail: draft.libraryIds.length ? `${draft.libraryIds.length} lessons chosen from the library` : 'Pick lessons from the library', done: draft.libraryIds.length > 0, go: 'library' as Section },
    { title: 'Add your chapters and words', detail: draft.chapters.length + draft.lessons.length ? 'Your own content is added' : 'Link your sheets and add your own vocabulary', done: draft.chapters.length + draft.lessons.length > 0, go: 'chapters' as Section },
    { title: 'Publish and share your code', detail: pack.version > 1 && !isDirty ? 'Published. Give students your code.' : 'Publish, then give students your code', done: pack.version > 1 && !isDirty, go: 'home' as Section },
  ];

  const nav = (
    <View style={[styles.nav, isWide && styles.navWide]}>
      {navItems.map((item) => {
        const selected = section === item.id;
        return (
          <Pressable
            key={item.id}
            onPress={() => setSection(item.id)}
            style={[styles.navItem, isWide ? styles.navItemWide : styles.navItemNarrow, { borderColor: selected ? accent : 'transparent', backgroundColor: selected ? colors.primarySoft : 'transparent' }]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.navLabel, { color: colors.text }]}>{item.label}</Text>
            <Text style={[styles.navHint, { color: colors.secondaryText }]}>{item.hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const main = (
    <View style={styles.main}>
      {section === 'home' && (
        <>
          <SectionHeader title="Your Ellie" subtitle="Your own version of Ellie, for all your groups. Set how students see you, then share your link." />

          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>How students see you</Text>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Your name</Text>
            <TextInput
              value={draft.name}
              onChangeText={(name) => updateDraft({ name })}
              maxLength={60}
              placeholder="For example: Mr Dupont"
              placeholderTextColor={colors.secondaryText}
              style={[styles.input, styles.nameInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityLabel="Your name"
            />
            <Text style={[styles.label, { color: colors.secondaryText, marginTop: 6 }]}>Welcome message (optional)</Text>
            <TextInput
              value={draft.welcome}
              onChangeText={(welcome) => updateDraft({ welcome })}
              maxLength={300}
              multiline
              numberOfLines={3}
              placeholder="For example: Welcome to our English class. Revise a little every day!"
              placeholderTextColor={colors.secondaryText}
              style={[styles.input, styles.shortMultiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityLabel="Welcome message"
            />
            <Text style={[styles.body, { color: colors.secondaryText }]}>Shown at the top of your students' home screen. The preview on the right updates as you type.</Text>
          </View>

          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Share with your students</Text>
            <Text style={[styles.label, { color: colors.secondaryText }]}>Link</Text>
            <Text selectable style={[styles.linkText, { color: colors.text }]}>{makeTeacherLink(studentAppUrl, pack.code)}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>
              Send this link to your students. Ellie opens as your own version and remembers it. They type nothing. Grammar is the same for everyone.
            </Text>
            {Platform.OS === 'web' && (
              <Pressable onPress={() => handleCopy('link')} style={[styles.button, styles.buttonAuto, { backgroundColor: accent }]} accessibilityRole="button">
                <Text style={styles.buttonText}>{copied === 'link' ? 'Copied' : 'Copy link'}</Text>
              </Pressable>
            )}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[styles.label, { color: colors.secondaryText }]}>Teacher code</Text>
            <Text style={[styles.code, { color: colors.text }]}>{pack.code}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>
              Only needed if a student uses the Ellie app instead of the link: Settings, then Teacher code.
            </Text>
            {Platform.OS === 'web' && (
              <Pressable onPress={() => handleCopy('code')} style={[styles.button, styles.buttonAuto, { backgroundColor: accent }]} accessibilityRole="button">
                <Text style={styles.buttonText}>{copied === 'code' ? 'Copied' : 'Copy code'}</Text>
              </Pressable>
            )}
          </View>

          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Set up in three steps</Text>
            {steps.map((step, index) => (
              <Pressable
                key={step.title}
                onPress={() => setSection(step.go)}
                style={[styles.stepRow, { borderColor: colors.border }]}
                accessibilityRole="button"
              >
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
        </>
      )}

      {section === 'library' && <LibraryPicker draft={draft} onChange={updateDraft} accent={accent} />}
      {section === 'mine' && (
        <OwnLessons
          draft={draft}
          onChange={updateDraft}
          accent={accent}
          onEditStart={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
        />
      )}
      {section === 'chapters' && <ChaptersEditor draft={draft} onChange={updateDraft} accent={accent} />}
      {section === 'grammar' && <GrammarTopics draft={draft} onChange={updateDraft} accent={accent} />}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {topBar}
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.scroll, { paddingBottom: 24 }]}>
        <View style={[styles.layout, isWide && styles.layoutWide]}>
          {nav}
          {main}
          <PhonePreview draft={draft} accent={accent} />
        </View>
      </ScrollView>

      <View style={[styles.publishBar, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: insets.bottom + 12 }]}>
        <Text style={[styles.publishText, { color: colors.text }]}>
          {isDirty
            ? 'You have changes students cannot see yet.'
            : pack.version > 1
              ? 'Published. Your students have the latest version.'
              : 'Nothing to publish yet. Choose some lessons first.'}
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
    </View>
  );
}

type PreviewLesson = { title: string; thumb?: any };

// What a student sees after joining: the teacher's name and welcome message, then their lessons.
function PhonePreview({ draft, accent }: { draft: Draft; accent: string }) {
  const { colors } = useTheme();
  const picked = useMemo<PreviewLesson[]>(() => {
    const library = vocabularyCategories
      .flatMap((category) => category.lessons)
      .filter((lesson: any) => draft.libraryIds.includes(String(lesson.id)))
      .map((lesson: any) => ({ title: String(lesson.title), thumb: getLessonThumbnailSource(lesson) }));
    return [...library, ...draft.lessons.map((lesson) => ({ title: lesson.title, thumb: getLessonThumbnailSource(lesson) }))];
  }, [draft.libraryIds, draft.lessons]);
  const shown = picked.slice(0, 5);
  const grammarOn = GRAMMAR_TOPIC_COUNT - draft.hiddenGrammarTopics.length;

  return (
    <View style={styles.preview}>
      <Text style={[styles.label, { color: colors.secondaryText, alignSelf: 'flex-start' }]}>What students see</Text>
      <View style={[styles.phone, { backgroundColor: colors.card }]}>
        <View style={[styles.phoneHeader, { backgroundColor: accent }]}>
          <Text style={styles.phoneBrand}>Your teacher</Text>
          <Text style={styles.phoneName}>{draft.name.trim() || 'Your name'}</Text>
          {!!draft.welcome.trim() && <Text style={styles.phoneWelcome}>{draft.welcome}</Text>}
        </View>
        <Text style={[styles.phoneSection, { color: colors.secondaryText }]}>Vocabulary</Text>
        <View style={styles.phoneList}>
          {shown.map((lesson) => (
            <View key={lesson.title} style={[styles.phoneItem, { borderColor: colors.border }]}>
              <View style={[styles.phoneThumb, { backgroundColor: colors.surface }]}>
                {lesson.thumb ? <Image source={lesson.thumb} style={StyleSheet.absoluteFill} contentFit="cover" /> : <MaterialIcons name="style" size={16} color={colors.secondaryText} />}
              </View>
              <Text numberOfLines={1} style={[styles.phoneItemText, { color: colors.text }]}>{lesson.title}</Text>
            </View>
          ))}
          {picked.length === 0 && <Text style={[styles.phoneEmpty, { color: colors.secondaryText }]}>Pick lessons to see them here.</Text>}
          {picked.length > 5 && <Text style={[styles.phoneEmpty, { color: colors.secondaryText, textAlign: 'left' }]}>+ {picked.length - 5} more lessons</Text>}
        </View>
        <Text style={[styles.phoneSection, { color: colors.secondaryText }]}>Grammar</Text>
        <View style={styles.phoneList}>
          <View style={[styles.phoneItem, { borderColor: colors.border }]}>
            <Text style={[styles.phoneItemText, { color: colors.text }]}>{grammarOn} of {GRAMMAR_TOPIC_COUNT} topics</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.pageTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.sectionSubtitle, { color: colors.secondaryText }]}>{subtitle}</Text>
    </View>
  );
}

function LessonCard({ lesson, checked, onToggle, accent }: { lesson: any; checked: boolean; onToggle: () => void; accent: string }) {
  const { colors } = useTheme();
  const source = getLessonThumbnailSource(lesson);
  const words = countLessonWords(lesson);

  return (
    <Pressable
      onPress={onToggle}
      style={[styles.lessonCard, { backgroundColor: colors.card, borderColor: checked ? accent : colors.border, borderWidth: checked ? 2.5 : 1.5 }]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={String(lesson.title)}
    >
      <View style={[styles.lessonThumb, { backgroundColor: colors.surface }]}>
        {source ? (
          <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <MaterialIcons name="style" size={40} color={colors.secondaryText} />
        )}
        <View style={[styles.lessonBadge, { backgroundColor: checked ? accent : 'rgba(255,255,255,0.94)', borderColor: checked ? accent : '#9AA3B0' }]}>
          {checked && <MaterialIcons name="check" size={18} color="#FFFFFF" />}
        </View>
      </View>
      <View style={styles.lessonBody}>
        <Text numberOfLines={1} style={[styles.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
        {!!lesson.description && (
          <Text numberOfLines={2} style={[styles.lessonDesc, { color: colors.secondaryText }]}>{lesson.description}</Text>
        )}
        <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{words} words</Text>
      </View>
    </Pressable>
  );
}

function LibraryPicker({ draft, onChange, accent }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; accent: string }) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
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
    { id: false, label: `All lessons (${LIBRARY_LESSON_COUNT})` },
    { id: true, label: `Chosen (${draft.libraryIds.length})` },
  ];

  return (
    <>
      <SectionHeader
        title="Lesson library"
        subtitle="Tick the vocabulary lessons your students should have. They stay linked to the original, so improvements reach your students too."
      />
      <View style={styles.toolbar}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search lessons"
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, styles.search, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          accessibilityLabel="Search lessons"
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
                  <Text style={[styles.countPillText, { color: picked ? '#FFFFFF' : colors.secondaryText }]}>{picked} of {ids.length}</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => onChange({ libraryIds: toggleLibraryCategory(draft.libraryIds, ids) })}
                style={[styles.smallButton, { borderColor: colors.border, backgroundColor: colors.card }]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{picked === ids.length ? 'Clear all' : 'Select all'}</Text>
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
          <Text style={[styles.body, { color: colors.secondaryText }]}>
            {onlyChosen && !needle ? 'You have not chosen any lesson yet.' : 'No lesson matches this search.'}
          </Text>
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
        <Text style={[styles.cardTitle, { color: colors.text }]}>Grammar your students see</Text>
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

// One picture the teacher can upload, with a preview. Optional: a lesson works with words alone.
function ImageSlot({
  label,
  hint,
  url,
  maxSide,
  frameStyle,
  onChange,
  accent,
}: {
  label: string;
  hint: string;
  url: string;
  maxSide: number;
  frameStyle: object;
  onChange: (url: string) => void;
  accent: string;
}) {
  const { colors } = useTheme();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = async () => {
    setError('');
    setIsBusy(true);
    try {
      const file = await pickImageFile();
      if (!file) return;
      onChange(await uploadTeacherImage(file, maxSide));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Upload failed. Try again.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <View style={styles.slot}>
      <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>{label}</Text>
      <Pressable
        onPress={choose}
        disabled={isBusy}
        style={[styles.slotFrame, frameStyle, { borderColor: url ? colors.border : accent, backgroundColor: colors.surface }]}
        accessibilityRole="button"
        accessibilityLabel={url ? `Replace ${label}` : `Upload ${label}`}
      >
        {isBusy ? (
          <ActivityIndicator color={accent} />
        ) : url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <MaterialIcons name="add-photo-alternate" size={34} color={accent} />
            <Text style={[styles.chipText, { color: colors.text }]}>Upload a picture</Text>
          </View>
        )}
      </Pressable>
      <Text style={[styles.lessonDesc, { color: colors.secondaryText, marginTop: 0 }]}>{hint}</Text>
      {!!url && !isBusy && (
        <View style={styles.slotButtons}>
          <Pressable onPress={choose} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.text }]}>Replace</Text>
          </Pressable>
          <Pressable onPress={() => onChange('')} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.text }]}>Remove</Text>
          </Pressable>
        </View>
      )}
      {!!error && <Text style={[styles.label, { color: '#B91C1C' }]}>{error}</Text>}
    </View>
  );
}

function OwnLessons({
  draft,
  onChange,
  accent,
  onEditStart,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  accent: string;
  onEditStart: () => void;
}) {
  const { colors } = useTheme();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const words = useMemo(() => parseWordList(text), [text]);
  const canAdd = title.trim().length > 0 && words.length > 0;

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setText('');
    setThumbnailUrl('');
    setImageUrl('');
  };

  const startEdit = (lesson: Draft['lessons'][number]) => {
    setEditingId(lesson.id);
    setTitle(lesson.title);
    setText(wordsToText(lesson.flashcards));
    setThumbnailUrl(lesson.thumbnailUrl ?? '');
    setImageUrl(lesson.imageUrl ?? '');
    onEditStart();
  };

  // Saving an edit keeps the lesson's id and place, so chapters linked to it keep working.
  const save = () => {
    if (!canAdd) return;
    if (editingId) {
      onChange({
        lessons: draft.lessons.map((lesson) =>
          lesson.id === editingId
            ? { ...lesson, title: title.trim(), flashcards: words, thumbnailUrl, imageUrl }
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
            category: 'Class lessons',
            flashcards: words,
            thumbnailUrl,
            imageUrl,
            createdAt: new Date().toISOString(),
          },
        ],
      });
    }
    clearForm();
  };

  return (
    <>
      <SectionHeader
        title="Your lessons"
        subtitle="Create your own vocabulary lessons, with your own pictures. Paste a word list from a spreadsheet: one word per line, with the translation after a tab, a comma or a semicolon."
      />
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{editingId ? 'Edit lesson' : 'New lesson'}</Text>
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

        <View style={styles.slotRow}>
          <ImageSlot
            label="Card picture"
            hint="Small picture on your lesson card in the vocabulary list."
            url={thumbnailUrl}
            maxSide={THUMBNAIL_MAX_SIDE}
            frameStyle={styles.slotThumb}
            onChange={setThumbnailUrl}
            accent={accent}
          />
          <ImageSlot
            label="Lesson image"
            hint="The picture or sheet students see inside the lesson, for example your word sheet."
            url={imageUrl}
            maxSide={LESSON_IMAGE_MAX_SIDE}
            frameStyle={styles.slotSheet}
            onChange={setImageUrl}
            accent={accent}
          />
        </View>

        <View style={styles.slotButtons}>
          <Pressable
            onPress={save}
            disabled={!canAdd}
            style={[styles.button, { backgroundColor: accent }, !canAdd && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{editingId ? 'Save changes' : 'Add to my Ellie'}</Text>
          </Pressable>
          {!!editingId && (
            <Pressable onPress={clearForm} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
            </Pressable>
          )}
        </View>
      </View>

      {draft.lessons.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Lessons you added</Text>
          {draft.lessons.map((lesson) => (
            <View key={lesson.id} style={[styles.ownRow, { borderColor: colors.border }]}>
              <View style={[styles.ownThumb, { backgroundColor: colors.surface }]}>
                {lesson.thumbnailUrl ? (
                  <Image source={{ uri: lesson.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <MaterialIcons name="style" size={20} color={colors.secondaryText} />
                )}
              </View>
              <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]}>{lesson.title}</Text>
              <Text style={[styles.label, { color: colors.secondaryText, marginBottom: 0 }]}>{lesson.flashcards.length} words</Text>
              <Pressable
                onPress={() => startEdit(lesson)}
                style={[styles.smallButton, { borderColor: editingId === lesson.id ? accent : colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${lesson.title}`}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>Edit</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (editingId === lesson.id) clearForm();
                  onChange({ lessons: draft.lessons.filter((item) => item.id !== lesson.id) });
                }}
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
  scroll: { width: '100%', maxWidth: 1400, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingVertical: 6 },
  eyebrow: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 28, fontWeight: '800', marginTop: 2 },
  card: { borderWidth: 1.5, borderRadius: 14, padding: 16, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  code: { fontSize: 40, fontWeight: '800', letterSpacing: 4 },
  linkText: { fontSize: 15, fontWeight: '700' },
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
  lessonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  lessonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1.5, borderRadius: 12, padding: 12, flexGrow: 1, flexBasis: 260, minHeight: 44 },
  lessonText: { flex: 1 },
  lessonTitle: { fontSize: 15, fontWeight: '700' },
  lessonDesc: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  ownRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingTop: 10 },
  publishBar: { borderTopWidth: 1, paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  publishText: { flex: 1, minWidth: 220, fontSize: 14, fontWeight: '700' },
  publishButton: { minHeight: 48 },
  topBar: { borderBottomWidth: 1, paddingBottom: 8, paddingHorizontal: 16 },
  topBarRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  brand: { fontSize: 24, fontWeight: '800' },
  brandSub: { fontSize: 14, fontWeight: '600' },
  topName: { fontSize: 14, fontWeight: '700' },
  codePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  codePillText: { fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  errorCard: { margin: 16, alignSelf: 'center', width: '100%', maxWidth: 560 },
  errorScroll: { paddingBottom: 24 },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 32 },
  layout: { gap: 20 },
  layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  nav: { gap: 6, flexDirection: 'row', flexWrap: 'wrap' },
  navWide: { flexDirection: 'column', flexWrap: 'nowrap', width: 220 },
  navItem: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44 },
  navItemWide: { width: '100%' },
  navItemNarrow: { flexGrow: 1, flexBasis: 150 },
  navLabel: { fontSize: 15, fontWeight: '700' },
  navHint: { fontSize: 13, marginTop: 2 },
  main: { flex: 1, minWidth: 0, gap: 16 },
  pageTitle: { fontSize: 28, fontWeight: '800' },
  sectionHeader: { gap: 4 },
  sectionSubtitle: { fontSize: 15, lineHeight: 22 },
  nameInput: { fontSize: 18, fontWeight: '700', minHeight: 50 },
  divider: { height: 1, marginVertical: 10 },
  stepTitle: { fontSize: 16, fontWeight: '700' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  search: { flexGrow: 1, flexBasis: 240, minWidth: 200 },
  segment: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  segmentButton: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  categoryBlock: { gap: 10 },
  categoryTitle: { fontSize: 20, fontWeight: '800' },
  countPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  countPillText: { fontSize: 12, fontWeight: '800' },
  lessonCard: { flexGrow: 1, flexBasis: 200, minWidth: 180, maxWidth: 300, borderRadius: 16, overflow: 'hidden' },
  lessonThumb: { height: 130, alignItems: 'center', justifyContent: 'center' },
  lessonBadge: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lessonBody: { padding: 12, gap: 3 },
  lessonMeta: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  slotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  slot: { flexGrow: 1, flexBasis: 220, gap: 8 },
  slotFrame: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slotThumb: { height: 130 },
  slotSheet: { height: 190 },
  slotButtons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  ownThumb: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  buttonAuto: { alignSelf: 'flex-start' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 44 },
  stepBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { fontSize: 15, fontWeight: '800' },
  preview: { alignItems: 'center', gap: 10, width: '100%', maxWidth: 320, alignSelf: 'center' },
  phone: { width: 290, minHeight: 520, borderWidth: 8, borderColor: '#1B2430', borderRadius: 34, overflow: 'hidden' },
  phoneHeader: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 14 },
  phoneBrand: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  phoneName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 2 },
  phoneWelcome: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, marginTop: 6 },
  phoneSection: { fontSize: 13, fontWeight: '800', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 },
  phoneList: { paddingHorizontal: 14, gap: 8 },
  phoneItem: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  phoneThumb: { width: 34, height: 34, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  phoneItemText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  phoneEmpty: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },
});
