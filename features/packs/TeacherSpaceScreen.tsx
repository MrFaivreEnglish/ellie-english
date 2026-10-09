import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { studentAppUrl } from '../../lib/config';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import { emptyBuiltInEdits } from '../lessons/builtInEditsSchema';
import {
  createTeacherPack,
  fetchLiveContent,
  fetchTeacherSpace,
  publishLiveContent,
  publishTeacherPack,
  registerAsTeacher,
  type DailyOpens,
  type LiveContent,
  type TeacherPack,
} from './teacherPackApi';
import { makeTeacherLink, sameContent, type PackDraft } from './teacherPackLogic';
import { clearDraftSnapshot, loadDraftSnapshot, preflightWarnings, saveDraftSnapshot, type PreflightWarning } from './studioSafety';
import { useStudioText, type StudioKey } from './studioText';
import { styles } from './studioStyles';
import {
  Banner,
  LanguageSwitch,
  LIBRARY_LESSON_COUNT,
  PhonePreview,
  ThemeToggle,
  WorkspaceSwitch,
  describeWarning,
  type Workspace,
} from './StudioParts';
import {
  ChaptersEditor,
  GrammarTopics,
  HomeSection,
  LibraryPicker,
  OriginalHome,
  OwnLessons,
  type Section,
} from './StudioSections';
import { AdminTeachers } from './StudioAdmin';
import { BuiltInChapters, BuiltInLessons } from './StudioBuiltIn';
import { OwnerGrammar } from './StudioGrammarEditor';

type Draft = PackDraft;

const WIDE_BREAKPOINT = 960;
const RULE_KEYS: StudioKey[] = ['rule1', 'rule2', 'rule3', 'rule4', 'rule5'];
// The original Ellie's drafts are saved under this key instead of a teacher code.
const LIVE_DRAFT_KEY = 'LIVE';

const emptyDraft: Draft = {
  name: '',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
};

const toDraft = (pack: TeacherPack): Draft => ({
  name: pack.name,
  welcome: pack.welcome,
  showCredit: pack.showCredit,
  creditName: pack.creditName,
  libraryIds: pack.libraryIds,
  lessons: pack.lessons,
  chapters: pack.chapters,
  hiddenGrammarTopics: pack.hiddenGrammarTopics,
  hiddenGrammarLessons: pack.hiddenGrammarLessons,
});

// The original Ellie only has lessons and chapters: everything else is built into the app.
const liveToDraft = (content: LiveContent): Draft => ({
  ...emptyDraft,
  lessons: content.lessons,
  chapters: content.chapters,
  grammarLessons: content.grammarLessons,
  builtInEdits: content.edits,
});

// A teacher has one Ellie of their own. The owner also edits the original Ellie, the one every
// student without a teacher code uses.
export default function TeacherSpaceScreen({ username, onSignOut }: { username?: string; onSignOut: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const { t } = useStudioText();
  const isWide = width >= WIDE_BREAKPOINT;

  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace>('teacher');
  // A teacher's own Ellie
  const [pack, setPack] = useState<TeacherPack | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [stats, setStats] = useState<DailyOpens[]>([]);
  const [restorable, setRestorable] = useState<Draft | null>(null);
  // The original Ellie (owner only)
  const [live, setLive] = useState<{ version: number; publishedAt: string } | null>(null);
  const [originalStats, setOriginalStats] = useState<DailyOpens[]>([]);
  const [liveDraft, setLiveDraft] = useState<Draft | null>(null);
  const [liveSaved, setLiveSaved] = useState<Draft | null>(null);
  const [liveRestorable, setLiveRestorable] = useState<Draft | null>(null);
  const [liveError, setLiveError] = useState('');

  const [review, setReview] = useState<PreflightWarning[] | null>(null);
  const [section, setSectionOnly] = useState<Section>('home');
  // The owner's Vocabulary, Grammar and Chapters pages each have two tabs: what he wrote, and what is already in the app.
  const [ownerTab, setOwnerTab] = useState<'yours' | 'app'>('yours');
  const setSection = (next: Section) => {
    setSectionOnly(next);
    setOwnerTab('yours');
  };
  const [isBusy, setIsBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  const loadLive = useCallback(async () => {
    setLiveError('');
    try {
      const content = await fetchLiveContent();
      setLive({ version: content.version, publishedAt: content.publishedAt });
      setOriginalStats(content.stats);
      setLiveDraft(liveToDraft(content));
      setLiveSaved(liveToDraft(content));
      setLiveRestorable(null);
      const snapshot = await loadDraftSnapshot(LIVE_DRAFT_KEY);
      if (snapshot && snapshot.baseVersion === content.version && !sameContent(snapshot.draft, liveToDraft(content))) {
        setLiveRestorable(snapshot.draft);
      } else if (snapshot) {
        void clearDraftSnapshot(LIVE_DRAFT_KEY);
      }
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : t('liveLoadError'));
    }
  }, [t]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setNotice('');
    setLoadFailed(false);
    try {
      const space = await fetchTeacherSpace();
      setIsAdmin(space.isAdmin);
      setSuspended(space.suspended);
      setNeedsRegistration(!space.isTeacher && !space.suspended);
      if (space.isAdmin) {
        // The owner mainly adds to the original Ellie, so that is where Studio opens.
        setWorkspace('original');
        await loadLive();
      }
      if (!space.isTeacher) return;
      const mine = space.packs[0] ?? null;
      setPack(mine);
      setDraft(mine ? toDraft(mine) : null);
      setSaved(mine ? toDraft(mine) : null);
      setStats(space.stats);
      setRestorable(null);
      if (mine) {
        // Unpublished changes from a previous visit (crashed tab, closed laptop) are offered back.
        const snapshot = await loadDraftSnapshot(mine.code);
        if (snapshot && snapshot.baseVersion === mine.version && !sameContent(snapshot.draft, toDraft(mine))) {
          setRestorable(snapshot.draft);
        } else if (snapshot) {
          void clearDraftSnapshot(mine.code);
        }
      }
    } catch (error) {
      setLoadFailed(true);
      setNotice(error instanceof Error ? error.message : t('loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [t, loadLive]);

  useEffect(() => {
    void load();
    // Load once; changing the language must not reload the teacher's work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isOriginal = isAdmin && workspace === 'original';
  const teacherDirty = !!draft && !!saved && !sameContent(draft, saved);
  const liveDirty = !!liveDraft && !!liveSaved && !sameContent(liveDraft, liveSaved);
  const anyDirty = teacherDirty || liveDirty;
  const activeDirty = isOriginal ? liveDirty : teacherDirty;
  const activeDraft = isOriginal ? liveDraft : draft;

  // Closing the tab with unpublished changes asks first.
  useEffect(() => {
    if (Platform.OS !== 'web' || !anyDirty || typeof window === 'undefined') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyDirty]);

  // Unpublished changes are kept in this browser while the teacher works.
  useEffect(() => {
    if (!pack || !draft || !saved || restorable || sameContent(draft, saved)) return;
    const timer = setTimeout(() => void saveDraftSnapshot(pack.code, pack.version, draft), 500);
    return () => clearTimeout(timer);
  }, [pack, draft, saved, restorable]);

  useEffect(() => {
    if (!live || !liveDraft || !liveSaved || liveRestorable || sameContent(liveDraft, liveSaved)) return;
    const timer = setTimeout(() => void saveDraftSnapshot(LIVE_DRAFT_KEY, live.version, liveDraft), 500);
    return () => clearTimeout(timer);
  }, [live, liveDraft, liveSaved, liveRestorable]);

  const scrollToTop = () => scrollRef.current?.scrollTo({ y: 0, animated: true });

  const switchWorkspace = (next: Workspace) => {
    setWorkspace(next);
    setSection('home');
    setReview(null);
    setNotice('');
  };

  const handleRegister = async () => {
    setIsBusy(true);
    setNotice('');
    try {
      await registerAsTeacher();
      await load();
    } catch (error) {
      setNotice(`${t('couldNotStart')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreate = async () => {
    setIsBusy(true);
    setNotice('');
    try {
      const created = await createTeacherPack(newName);
      setPack(created);
      setDraft(toDraft(created));
      setSaved(toDraft(created));
      setNewName('');
      setSection('library');
    } catch (error) {
      setNotice(`${t('couldNotSetup')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
    } finally {
      setIsBusy(false);
    }
  };

  const publishTeacher = async () => {
    if (!pack || !draft) return;
    setIsBusy(true);
    setNotice('');
    setReview(null);
    try {
      const result = await publishTeacherPack({ code: pack.code, ...draft });
      setPack({ ...pack, ...draft, version: result.version, publishedAt: result.publishedAt });
      setSaved({ ...draft });
      void clearDraftSnapshot(pack.code);
    } catch (error) {
      setNotice(`${t('couldNotPublish')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
      scrollToTop();
    } finally {
      setIsBusy(false);
    }
  };

  const publishOriginal = async () => {
    if (!live || !liveDraft) return;
    setIsBusy(true);
    setNotice('');
    setReview(null);
    try {
      const result = await publishLiveContent({
        baseVersion: live.version,
        lessons: liveDraft.lessons,
        chapters: liveDraft.chapters,
        grammarLessons: liveDraft.grammarLessons ?? [],
        edits: liveDraft.builtInEdits ?? emptyBuiltInEdits(),
      });
      setLive({ version: result.version, publishedAt: result.publishedAt });
      setLiveSaved({ ...liveDraft });
      void clearDraftSnapshot(LIVE_DRAFT_KEY);
    } catch (error) {
      setNotice(`${t('couldNotPublish')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
      scrollToTop();
    } finally {
      setIsBusy(false);
    }
  };

  // Publishing the original Ellie reaches every student at once, so it is confirmed.
  const confirmOriginal = () => confirmDestructive(t('liveConfirmTitle'), t('liveConfirmBody'), publishOriginal);
  const publishNow = () => (isOriginal ? confirmOriginal() : void publishTeacher());

  // Gentle checks first; the teacher can always publish anyway.
  const requestPublish = () => {
    if (!activeDraft) return;
    // The original Ellie has every library lesson and an owner-chosen name, so only pictures are checked.
    const warnings = preflightWarnings(activeDraft).filter((warning) => !isOriginal || warning.kind === 'noPicture');
    if (warnings.length > 0) {
      setReview(warnings);
      scrollToTop();
      return;
    }
    publishNow();
  };

  const signOut = () => {
    if (anyDirty) confirmDestructive(t('signOut'), t('signOutUnsaved'), onSignOut);
    else onSignOut();
  };

  const updateActive = (patch: Partial<Draft>) => {
    if (isOriginal) setLiveDraft((current) => (current ? { ...current, ...patch } : current));
    else setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const accent = colors.primary;
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };
  const seeAsStudent = () => Linking.openURL(isOriginal || !pack ? studentAppUrl : makeTeacherLink(studentAppUrl, pack.code));

  const topBar = (
    <View style={[styles.topBar, { backgroundColor: colors.card, borderColor: colors.border, paddingTop: insets.top + 10 }]}>
      <View style={styles.topBarRow}>
        <View style={styles.brandRow}>
          <Text style={[styles.brand, { color: accent }]}>Ellie</Text>
          <Text style={[styles.brandSub, { color: colors.secondaryText }]}>{t('studio')}</Text>
          {isAdmin && <WorkspaceSwitch value={isOriginal ? 'original' : 'teacher'} onChange={switchWorkspace} />}
        </View>
        <View style={styles.brandRow}>
          {!isOriginal && pack && (
            <>
              <Text style={[styles.topName, { color: colors.text }]}>{draft?.name.trim() || pack.name}</Text>
              <View style={[styles.codePill, { backgroundColor: colors.surface }]}>
                <Text style={[styles.codePillText, { color: colors.text }]}>{pack.code}</Text>
              </View>
            </>
          )}
          {(isOriginal || pack) && (
            <Pressable onPress={seeAsStudent} style={[styles.smallButton, styles.topLink, { borderColor: colors.border }]} accessibilityRole="link">
              <MaterialIcons name="open-in-new" size={17} color={colors.text} />
              <Text style={[styles.chipText, { color: colors.text }]}>{isOriginal ? t('originalOpen') : t('seeAsStudent')}</Text>
            </Pressable>
          )}
          <LanguageSwitch />
          <ThemeToggle />
          {!!username && isWide && <Text style={[styles.topName, { color: colors.secondaryText }]}>{username}</Text>}
          <Pressable onPress={signOut} style={[styles.smallButton, styles.topLink, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel={username ? t('signOutAs', { username }) : t('signOut')}>
            <MaterialIcons name="logout" size={17} color={colors.text} />
            <Text style={[styles.chipText, { color: colors.text }]}>{t('signOut')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  const noticeBanner = notice ? <Banner kind="error" text={notice} onClose={() => setNotice('')} /> : null;

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ActivityIndicator color={accent} />
      </View>
    );
  }

  // A failed load must never fall through to "set up your Ellie": that would invite a second Ellie.
  if (loadFailed) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          {noticeBanner}
          <Pressable onPress={load} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
            <Text style={styles.buttonText}>{t('tryAgain')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (suspended) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('suspendedTitle')}</Text>
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('suspendedBody')}</Text>
        </View>
      </View>
    );
  }

  if (needsRegistration) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <ScrollView contentContainerStyle={styles.errorScroll}>
          <View style={[styles.card, cardStyle, styles.errorCard]}>
            {noticeBanner}
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t('registerTitle')}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>{t('registerIntro')}</Text>
            <Text style={[styles.label, { color: colors.text, marginTop: 6 }]}>{t('rulesTitle')}</Text>
            {RULE_KEYS.map((key) => (
              <View key={key} style={styles.ruleRow}>
                <Text style={[styles.body, { color: colors.secondaryText }]}>•</Text>
                <Text style={[styles.body, { color: colors.secondaryText, flex: 1 }]}>{t(key)}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => setAcceptedRules(!acceptedRules)}
              style={styles.ruleRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedRules }}
              accessibilityLabel={t('acceptRules')}
            >
              <MaterialIcons name={acceptedRules ? 'check-box' : 'check-box-outline-blank'} size={26} color={acceptedRules ? accent : colors.secondaryText} />
              <Text style={[styles.lessonTitle, { color: colors.text, flex: 1 }]}>{t('acceptRules')}</Text>
            </Pressable>
            <Pressable
              onPress={handleRegister}
              disabled={isBusy || !acceptedRules}
              style={[styles.button, { backgroundColor: accent }, (isBusy || !acceptedRules) && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{isBusy ? t('starting') : t('startBuilding')}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // The owner's original Ellie could not be loaded: say so, with a way to retry.
  if (isOriginal && (!live || !liveDraft)) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          <Banner kind="error" text={liveError || t('liveLoadError')} />
          <Pressable onPress={loadLive} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
            <Text style={styles.buttonText}>{t('tryAgain')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!isOriginal && (!pack || !draft)) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {topBar}
        <View style={[styles.card, cardStyle, styles.errorCard]}>
          {noticeBanner}
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('setupTitle')}</Text>
          <Text style={[styles.body, { color: colors.secondaryText }]}>{t('setupIntro')}</Text>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder={t('namePlaceholder')}
            placeholderTextColor={colors.secondaryText}
            maxLength={60}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityLabel={t('yourName')}
          />
          <Pressable
            onPress={handleCreate}
            disabled={isBusy || !newName.trim()}
            style={[styles.button, { backgroundColor: accent }, (isBusy || !newName.trim()) && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{t('createMyEllie')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // From here on there is something to edit: the original Ellie, or the teacher's own.
  const current = (isOriginal ? liveDraft : draft) as Draft;
  const activeRestorable = isOriginal ? liveRestorable : restorable;

  const hiddenCount = current.hiddenGrammarTopics.length + current.hiddenGrammarLessons.length;
  const navItems: { id: Section; label: string; hint: string; icon: string }[] = isOriginal
    ? [
        { id: 'home', label: t('navOriginal'), hint: t('navOriginalHint'), icon: 'dashboard' },
        { id: 'mine', label: t('navOwnerVocab'), hint: current.lessons.length ? t('navMineOwner', { count: current.lessons.length }) : t('navMineOwnerEmpty'), icon: 'style' },
        { id: 'ownerGrammar', label: t('navOwnerGrammar'), hint: current.grammarLessons?.length ? t('navOwnerGrammarHint', { count: current.grammarLessons.length }) : t('navOwnerGrammarEmpty'), icon: 'spellcheck' },
        { id: 'chapters', label: t('navOwnerChapters'), hint: current.chapters.length ? t('navChaptersOwner', { count: current.chapters.length }) : t('navChaptersOwnerEmpty'), icon: 'bookmarks' },
        { id: 'teachers', label: t('navTeachers'), hint: t('navTeachersHint'), icon: 'groups' },
      ]
    : [
        { id: 'home', label: t('navHome'), hint: t('navHomeHint'), icon: 'dashboard' },
        { id: 'library', label: t('navLibrary'), hint: t('navLibraryHint', { count: current.libraryIds.length, total: LIBRARY_LESSON_COUNT }), icon: 'collections-bookmark' },
        { id: 'mine', label: t('navMine'), hint: current.lessons.length ? t('navMineHint', { count: current.lessons.length }) : t('navMineEmpty'), icon: 'style' },
        { id: 'chapters', label: t('navChapters'), hint: current.chapters.length ? t('navChaptersHint', { count: current.chapters.length }) : t('navChaptersEmpty'), icon: 'bookmarks' },
        { id: 'grammar', label: t('navGrammar'), hint: hiddenCount ? t('navGrammarHidden', { count: hiddenCount }) : t('navGrammarAll'), icon: 'spellcheck' },
        ...(isAdmin ? [{ id: 'teachers' as Section, label: t('navTeachers'), hint: t('navTeachersHint'), icon: 'groups' }] : []),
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
            <View style={[styles.navIcon, { backgroundColor: selected ? accent : colors.surface }]}>
              <MaterialIcons name={item.icon as any} size={21} color={selected ? '#FFFFFF' : colors.secondaryText} />
            </View>
            <View style={styles.navText}>
              <Text style={[styles.navLabel, { color: colors.text }]}>{item.label}</Text>
              <Text style={[styles.navHint, { color: colors.secondaryText }]}>{item.hint}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const restoreDraft = () => {
    if (!activeRestorable) return;
    if (isOriginal) {
      setLiveDraft(activeRestorable);
      setLiveRestorable(null);
    } else {
      setDraft(activeRestorable);
      setRestorable(null);
    }
  };

  const discardDraft = () => {
    if (isOriginal) {
      setLiveRestorable(null);
      void clearDraftSnapshot(LIVE_DRAFT_KEY);
    } else {
      setRestorable(null);
      if (pack) void clearDraftSnapshot(pack.code);
    }
  };

  const main = (
    <View style={styles.main}>
      {noticeBanner}

      {activeRestorable && (
        <Banner kind="info" text={t('draftFound')}>
          <View style={styles.buttonRow}>
            <Pressable onPress={restoreDraft} style={[styles.smallButton, { borderColor: accent, backgroundColor: colors.card }]} accessibilityRole="button">
              <Text style={[styles.chipText, { color: colors.text }]}>{t('restore')}</Text>
            </Pressable>
            <Pressable onPress={discardDraft} style={[styles.smallButton, { borderColor: colors.border, backgroundColor: colors.card }]} accessibilityRole="button">
              <Text style={[styles.chipText, { color: colors.text }]}>{t('discard')}</Text>
            </Pressable>
          </View>
        </Banner>
      )}

      {review && (
        <View style={[styles.card, cardStyle, { borderColor: accent }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('reviewTitle')}</Text>
          {review.map((warning, index) => (
            <View key={`${warning.kind}-${index}`} style={styles.reviewRow}>
              <MaterialIcons name="info-outline" size={20} color={accent} />
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{describeWarning(warning, t)}</Text>
            </View>
          ))}
          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => {
                setReview(null);
                publishNow();
              }}
              style={[styles.button, { backgroundColor: accent }]}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{t('publishAnyway')}</Text>
            </Pressable>
            <Pressable onPress={() => setReview(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('goBack')}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {isOriginal ? (
        <>
          {section === 'home' && <OriginalHome draft={current} onGo={setSection} accent={accent} stats={originalStats} />}
          {(section === 'mine' || section === 'ownerGrammar' || section === 'chapters') && (
            <View style={styles.pageHeader}>
              <View style={styles.pageHeading}>
                <View style={[styles.pageIcon, { backgroundColor: colors.primarySoft }]}>
                  <MaterialIcons name={(navItems.find((item) => item.id === section)?.icon ?? 'style') as any} size={26} color={accent} />
                </View>
                <Text style={[styles.pageTitle, { color: colors.text }]}>{navItems.find((item) => item.id === section)?.label}</Text>
              </View>
              <View style={[styles.tabs, { backgroundColor: colors.surface }]}>
                {(['yours', 'app'] as const).map((name) => (
                  <Pressable
                    key={name}
                    onPress={() => setOwnerTab(name)}
                    style={[styles.tab, ownerTab === name && { backgroundColor: colors.card, borderColor: accent, borderWidth: 1.5 }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ownerTab === name }}
                  >
                    <Text style={[styles.tabText, { color: ownerTab === name ? colors.text : colors.secondaryText }]}>{name === 'yours' ? t('tabYours') : t('tabInApp')}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {section === 'mine' && ownerTab === 'yours' && <OwnLessons ownerMode draft={current} onChange={updateActive} accent={accent} onEditStart={scrollToTop} />}
          {section === 'mine' && ownerTab === 'app' && <BuiltInLessons kind="vocabulary" draft={current} onChange={updateActive} accent={accent} />}
          {section === 'ownerGrammar' && ownerTab === 'yours' && <OwnerGrammar draft={current} onChange={updateActive} accent={accent} onEditStart={scrollToTop} />}
          {section === 'ownerGrammar' && ownerTab === 'app' && <BuiltInLessons kind="grammar" draft={current} onChange={updateActive} accent={accent} />}
          {section === 'chapters' && ownerTab === 'yours' && <ChaptersEditor ownerMode draft={current} onChange={updateActive} accent={accent} onEditStart={scrollToTop} />}
          {section === 'chapters' && ownerTab === 'app' && <BuiltInChapters draft={current} onChange={updateActive} accent={accent} />}
          {section === 'teachers' && <AdminTeachers />}
        </>
      ) : (
        pack && (
          <>
            {section === 'home' && (
              <HomeSection pack={pack} draft={current} isDirty={teacherDirty} onChange={updateActive} onGo={setSection} accent={accent} stats={stats} />
            )}
            {section === 'library' && <LibraryPicker draft={current} onChange={updateActive} accent={accent} />}
            {section === 'mine' && <OwnLessons draft={current} onChange={updateActive} accent={accent} onEditStart={scrollToTop} />}
            {section === 'chapters' && <ChaptersEditor draft={current} onChange={updateActive} accent={accent} onEditStart={scrollToTop} />}
            {section === 'grammar' && <GrammarTopics draft={current} onChange={updateActive} accent={accent} />}
            {section === 'teachers' && isAdmin && <AdminTeachers />}
          </>
        )
      )}
    </View>
  );

  const barText = isOriginal
    ? activeDirty
      ? t('pubDirty')
      : live && live.version > 0
        ? t('liveDone')
        : t('liveEmpty')
    : activeDirty
      ? t('pubDirty')
      : pack && pack.version > 1
        ? t('pubDone')
        : t('pubEmpty');

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {topBar}
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.scroll, { paddingBottom: 24 }]}>
        <View style={[styles.layout, isWide && styles.layoutWide]}>
          {nav}
          {main}
          {!isOriginal && <PhonePreview draft={current} accent={accent} />}
        </View>
      </ScrollView>

      <View style={[styles.publishBar, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.publishStatus}>
          <View style={[styles.publishDot, { backgroundColor: activeDirty ? '#E8A317' : '#2E9E5B' }]} />
          <Text style={[styles.publishText, { color: colors.text }]}>{barText}</Text>
        </View>
        <Pressable
          onPress={requestPublish}
          disabled={isBusy || !activeDirty}
          style={[styles.button, styles.publishButton, { backgroundColor: accent }, (isBusy || !activeDirty) && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{isBusy ? t('publishing') : t('publish')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
