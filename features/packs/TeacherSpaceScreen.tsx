import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from './StudioFontText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from './studioTokens';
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
import { makeTeacherLink, sameContent, summariseChanges, type PackDraft } from './teacherPackLogic';
import { clearDraftSnapshot, loadDraftSnapshot, preflightWarnings, saveDraftSnapshot, type PreflightWarning } from './studioSafety';
import { useStudioText, type StudioKey } from './studioText';
import { styles } from './studioStyles';
import { Banner, PhonePreview, StudioTour, describeChanges, describeWarning } from './StudioParts';
import { KeptForOwnerProvider, keptForOwner } from './studioOwnerOnly';
import { getOwnerOnlyLessons, type OwnerOnlyLessons } from './ownerOnlyStorage';
import { teacherLibraryCategories } from './packLibrary';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { GrammarTopics, LibraryPicker, type Section } from './StudioSections';
import { TeacherHome } from './StudioTeacherHome';
import { FirstSetup, type FirstSetupValues } from './StudioFirstSetup';
import { OverviewPage } from './StudioOverview';
import { AdminTeachers } from './StudioAdmin';
import { LeaderboardPage } from './StudioLeaderboard';
import { StudentsPage } from './StudioStudents';
import { StudioGlobalSearch } from './StudioGlobalSearch';
import { AccountMenu, LanguageSegmented, Logo, PublishBar, Sidebar, ThemeButton, type NavItem } from './StudioShell';
import type { EditorHandle } from './studioEditor';
import { buildSearchItems, type SearchItem } from './searchLogic';
import { GrammarPage } from './StudioGrammar';
import { VocabularyPage } from './StudioVocabulary';
import { ChaptersPage } from './StudioChapters';

type Draft = PackDraft;
type Workspace = 'original' | 'teacher';

const WIDE_BREAKPOINT = 900;
const PHONE_BREAKPOINT = 600;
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
  const isPhone = width < PHONE_BREAKPOINT;

  const [showPreview, setShowPreview] = useState(false);
  // The editor that is open (a lesson, a chapter...) and whether it holds a draft that is not saved yet.
  const [editor, setEditor] = useState<EditorHandle | null>(null);
  // The lessons the owner keeps for the original Ellie: a teacher cannot pick them.
  const [ownerMarked, setOwnerMarked] = useState<OwnerOnlyLessons | null>(null);
  // Something was just deleted: what it held, so the teacher can take it back for a few seconds.
  const [undo, setUndo] = useState<Partial<Draft> | null>(null);
  // A field has the keyboard (phones only hide the publish bar then, so it never sits over what is typed).
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [signupCode, setSignupCode] = useState('');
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
  // The "New ..." button was pressed: the page's editor opens its empty form, then clears this.
  const [newRequest, setNewRequest] = useState(false);
  // The owner pages' search box, which narrows every list on the page.
  const [pageQuery, setPageQuery] = useState('');
  // "Draft saved in this browser" once the autosave has run, and the message after a publish.
  const [draftSaved, setDraftSaved] = useState(false);
  const [success, setSuccess] = useState('');
  const setSection = (next: Section) => {
    setSectionOnly(next);
    setNewRequest(false);
    setPageQuery('');
  };
  const [isBusy, setIsBusy] = useState(false);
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
      void getOwnerOnlyLessons({ forceRefresh: true }).then(setOwnerMarked).catch(() => {});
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
  const editorDirty = !!editor?.meta.dirty;
  const activeDraft = isOriginal ? liveDraft : draft;
  const kept = useMemo(() => keptForOwner(ownerMarked), [ownerMarked]);
  const searchableItems = useMemo(() => (activeDraft ? buildSearchItems(activeDraft, isOriginal, kept.vocabulary) : []), [activeDraft, isOriginal, kept.vocabulary]);

  // Closing the tab with unpublished changes asks first.
  useEffect(() => {
    if (Platform.OS !== 'web' || !(anyDirty || editorDirty) || typeof window === 'undefined') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyDirty, editorDirty]);

  // Unpublished changes are kept in this browser while the teacher works.
  useEffect(() => {
    if (!pack || !draft || !saved || restorable || sameContent(draft, saved)) return;
    const timer = setTimeout(() => void saveDraftSnapshot(pack.code, pack.version, draft).then(() => setDraftSaved(true)), 500);
    return () => clearTimeout(timer);
  }, [pack, draft, saved, restorable]);

  useEffect(() => {
    if (!live || !liveDraft || !liveSaved || liveRestorable || sameContent(liveDraft, liveSaved)) return;
    const timer = setTimeout(() => void saveDraftSnapshot(LIVE_DRAFT_KEY, live.version, liveDraft).then(() => setDraftSaved(true)), 500);
    return () => clearTimeout(timer);
  }, [live, liveDraft, liveSaved, liveRestorable]);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isPhone || typeof document === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const isField = (target: EventTarget | null) => target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(target.tagName);
    const onFocusIn = (event: FocusEvent) => {
      if (timer) clearTimeout(timer);
      if (isField(event.target)) setIsTyping(true);
    };
    // Moving from one field to the next fires focusout then focusin: wait a tick so the bar does not flicker.
    const onFocusOut = () => {
      timer = setTimeout(() => setIsTyping(false), 50);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, [isPhone]);

  useEffect(() => {
    if (!anyDirty) setDraftSaved(false);
  }, [anyDirty]);

  // A new change takes the "published" message away: it is no longer the whole truth.
  useEffect(() => {
    if (activeDirty) setSuccess('');
  }, [activeDirty]);

  const scrollToTop = () => scrollRef.current?.scrollTo({ y: 0, animated: true });

  const handleRegister = async () => {
    setIsBusy(true);
    setNotice('');
    try {
      await registerAsTeacher(signupCode);
      await load();
    } catch (error) {
      setNotice(`${t('couldNotStart')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
    } finally {
      setIsBusy(false);
    }
  };

  // The first Ellie: created with its name, then the welcome and the lessons from the set-up are kept as a draft,
  // so the teacher checks them and publishes from the bar like any other change.
  const handleCreate = async (values: FirstSetupValues) => {
    setIsBusy(true);
    setNotice('');
    try {
      const created = await createTeacherPack(values.name);
      setPack(created);
      setSaved(toDraft(created));
      setDraft({
        ...toDraft(created),
        welcome: values.welcome.trim(),
        showCredit: values.showCredit,
        creditName: values.creditName.trim(),
        libraryIds: values.libraryIds.filter((id) => !kept.vocabulary.has(id)),
      });
      setSection('home');
    } catch (error) {
      setNotice(`${t('couldNotSetup')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
    } finally {
      setIsBusy(false);
    }
  };

  const publishTeacher = async (next: Draft | null = draft) => {
    if (!pack || !next) return;
    setIsBusy(true);
    setNotice('');
    setReview(null);
    try {
      // A lesson the owner keeps back is never published in a class, even if it was picked earlier.
      const result = await publishTeacherPack({ code: pack.code, ...next, libraryIds: next.libraryIds.filter((id) => !kept.vocabulary.has(id)) });
      setPack({ ...pack, ...next, version: result.version, publishedAt: result.publishedAt });
      setSaved({ ...next });
      void clearDraftSnapshot(pack.code);
      setSuccess(t('publishedTeacher'));
      scrollToTop();
    } catch (error) {
      setNotice(`${t('couldNotPublish')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
      scrollToTop();
    } finally {
      setIsBusy(false);
    }
  };

  const publishOriginal = async (next: Draft | null = liveDraft) => {
    if (!live || !next) return;
    setIsBusy(true);
    setNotice('');
    setReview(null);
    try {
      const result = await publishLiveContent({
        baseVersion: live.version,
        lessons: next.lessons,
        chapters: next.chapters,
        grammarLessons: next.grammarLessons ?? [],
        edits: next.builtInEdits ?? emptyBuiltInEdits(),
      });
      setLive({ version: result.version, publishedAt: result.publishedAt });
      setLiveSaved({ ...next });
      void clearDraftSnapshot(LIVE_DRAFT_KEY);
      setSuccess(t('publishedOriginal'));
      scrollToTop();
    } catch (error) {
      setNotice(`${t('couldNotPublish')}: ${error instanceof Error ? error.message : t('somethingWrong')}`);
      scrollToTop();
    } finally {
      setIsBusy(false);
    }
  };

  // Publishing the original Ellie reaches every student at once, so it is confirmed.
  const confirmOriginal = (next: Draft | null) => confirmDestructive(t('liveConfirmTitle'), t('liveConfirmBody'), () => void publishOriginal(next));
  const publishNow = (next: Draft | null = activeDraft) => (isOriginal ? confirmOriginal(next) : void publishTeacher(next));

  // Gentle checks first; the teacher can always publish anyway.
  const requestPublish = (next: Draft | null = activeDraft) => {
    if (!next) return;
    // The original Ellie has every library lesson and an owner-chosen name, so only pictures are checked.
    const warnings = preflightWarnings(next).filter((warning) => !isOriginal || warning.kind === 'noPicture');
    if (warnings.length > 0) {
      setReview(warnings);
      scrollToTop();
      return;
    }
    publishNow(next);
  };

  const signOut = () => {
    if (anyDirty || editorDirty) confirmDestructive(t('signOut'), t('signOutUnsaved'), onSignOut);
    else onSignOut();
  };

  // Leaving a page, or opening another editor, while one holds an unsaved draft asks first.
  const guarded = (action: () => void) => {
    if (!editor?.meta.dirty) {
      action();
      return;
    }
    confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), () => {
      editor.discard();
      action();
    });
  };

  // The bar's three buttons while a draft is open: drop it, keep it in the pack, or keep it and publish.
  const discardEditor = () => confirmDestructive(t('pbDiscardTitle'), t('pbDiscardConfirm'), () => editor?.discard());
  const saveEditor = (andPublish: boolean) => {
    const patch = editor?.save();
    if (!patch) return;
    updateActive(patch);
    const base = isOriginal ? liveDraft : draft;
    if (andPublish && base) requestPublish({ ...base, ...patch });
  };

  const updateActive = (patch: Partial<Draft>) => {
    // A change that leaves fewer lessons, chapters or grammar lessons is a deletion: remember what was there.
    const base = isOriginal ? liveDraft : draft;
    const removed: Partial<Draft> = {};
    // A promoted lesson's live copy goes with its adjustment or hide: that is not a deletion to undo.
    if (base && !patch.builtInEdits) {
      if (patch.lessons && patch.lessons.length < base.lessons.length) removed.lessons = base.lessons;
      if (patch.chapters && patch.chapters.length < base.chapters.length) removed.chapters = base.chapters;
      if (patch.grammarLessons && patch.grammarLessons.length < (base.grammarLessons?.length ?? 0)) removed.grammarLessons = base.grammarLessons;
    }
    setUndo(Object.keys(removed).length ? removed : null);
    if (isOriginal) setLiveDraft((current) => (current ? { ...current, ...patch } : current));
    else setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const undoDelete = () => {
    if (!undo) return;
    const back = undo;
    setUndo(null);
    if (isOriginal) setLiveDraft((current) => (current ? { ...current, ...back } : current));
    else setDraft((current) => (current ? { ...current, ...back } : current));
  };

  // A search result opens its page on the right list, with the page's search box filled in (the owner's pages).
  const openResult = (item: SearchItem) =>
    guarded(() => {
      setSectionOnly(item.section);
      setNewRequest(false);
      setPageQuery(isOriginal ? item.target ?? item.title : '');
      scrollToTop();
    });

  const accent = colors.primary;
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };
  const studentUrl = isOriginal || !pack ? studentAppUrl : makeTeacherLink(studentAppUrl, pack.code);

  // The header: logo, the one search field, language, theme and the account menu. On a phone the search drops to its own row.
  const searchField = searchableItems.length > 0 && <StudioGlobalSearch items={searchableItems} draft={activeDraft} isOwner={isOriginal} onPick={openResult} />;
  const header = (
    <View role="banner" style={[styles.hdr, { backgroundColor: colors.card, borderBottomColor: colors.border, paddingTop: insets.top + 10 }, isPhone && styles.hdrPhone]}>
      <View style={styles.hdrRow}>
        <Logo compact={isPhone && width < 420} />
        {!isPhone && <View style={styles.hdrSearch}>{searchField}</View>}
        {isPhone && <View style={styles.hdrFill} />}
        <View style={styles.hdrTools}>
          <LanguageSegmented dense={isPhone} />
          <ThemeButton />
          <AccountMenu username={username} onSignOut={signOut} showName={!isPhone} />
        </View>
      </View>
      {isPhone && !!searchField && <View style={styles.hdrSearchRow}>{searchField}</View>}
    </View>
  );
  const topBar = header;

  const noticeBanner = notice ? <Banner kind="error" text={notice} onClose={() => setNotice('')} /> : null;
  const successBanner = success ? <Banner kind="success" text={success} onClose={() => setSuccess('')} /> : null;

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
            <Text style={[styles.label, { color: colors.text, marginTop: 6 }]}>{t('signupCode')}</Text>
            <Text style={[styles.body, { color: colors.secondaryText }]}>{t('signupCodeHelp')}</Text>
            <TextInput
              value={signupCode}
              onChangeText={setSignupCode}
              placeholder={t('signupCode')}
              placeholderTextColor={colors.secondaryText}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={64}
              style={[styles.input, { color: colors.text, borderColor: colors.inputBorder, backgroundColor: colors.surface }]}
              accessibilityLabel={t('signupCode')}
            />
            <Pressable
              onPress={handleRegister}
              disabled={isBusy || !acceptedRules || !signupCode.trim()}
              style={[styles.button, { backgroundColor: accent }, (isBusy || !acceptedRules || !signupCode.trim()) && styles.disabled]}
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
      <KeptForOwnerProvider marked={ownerMarked}>
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          {topBar}
          <ScrollView>
            <FirstSetup busy={isBusy} banner={noticeBanner} onCreate={(values) => void handleCreate(values)} />
          </ScrollView>
        </View>
      </KeptForOwnerProvider>
    );
  }

  // From here on there is something to edit: the original Ellie, or the teacher's own.
  const current = (isOriginal ? liveDraft : draft) as Draft;
  const activeRestorable = isOriginal ? liveRestorable : restorable;

  const hiddenCount = current.hiddenGrammarTopics.length + current.hiddenGrammarLessons.length;
  const libraryTotal = teacherLibraryCategories(vocabularyCategories, kept.vocabulary).reduce((sum, category) => sum + category.lessons.length, 0);
  const navItems: NavItem[] = isOriginal
    ? [
        { id: 'home', label: t('navOriginal'), hint: t('navOriginalHint'), icon: 'dashboard' },
        { id: 'mine', label: t('navOwnerVocab'), hint: t('navOwnerVocabHint'), icon: 'style' },
        { id: 'ownerGrammar', label: t('navOwnerGrammar'), hint: t('navOwnerGrammarHint'), icon: 'spellcheck' },
        { id: 'chapters', label: t('navOwnerChapters'), hint: t('navOwnerChaptersHint'), icon: 'bookmarks' },
        { id: 'teachers', label: t('navTeachers'), hint: t('navTeachersHint'), icon: 'groups' },
        { id: 'leaderboard', label: t('navLeaderboard'), hint: t('navLeaderboardHint'), icon: 'emoji-events' },
        { id: 'students', label: t('navStudents'), hint: t('navStudentsHint'), icon: 'manage-accounts' },
      ]
    : [
        { id: 'home', label: t('navHome'), hint: t('navHomeHint'), icon: 'dashboard' },
        { id: 'library', label: t('navLibrary'), hint: t('navLibraryHint', { count: current.libraryIds.length, total: libraryTotal }), icon: 'collections-bookmark' },
        { id: 'mine', label: t('navOwnerVocab'), hint: t('navOwnerVocabHint'), icon: 'style' },
        { id: 'chapters', label: t('navOwnerChapters'), hint: t('navOwnerChaptersHint'), icon: 'bookmarks' },
        { id: 'grammar', label: t('navGrammar'), hint: hiddenCount ? t('navGrammarHidden', { count: hiddenCount }) : t('navGrammarAll'), icon: 'spellcheck' },
        ...(isAdmin
          ? [
              { id: 'teachers', label: t('navTeachers'), hint: t('navTeachersHint'), icon: 'groups' },
              { id: 'leaderboard', label: t('navLeaderboard'), hint: t('navLeaderboardHint'), icon: 'emoji-events' },
              { id: 'students', label: t('navStudents'), hint: t('navStudentsHint'), icon: 'manage-accounts' },
            ]
          : []),
      ];

  const sidebar = (
    <View style={[isWide && styles.sidebarSticky]}>
      <Sidebar
        items={navItems}
        active={section}
        onSelect={(id) => guarded(() => setSection(id as Section))}
        studentUrl={studentUrl}
        compact={!isWide}
        classInfo={!isOriginal && pack ? { name: draft?.name.trim() || pack.name, code: pack.code } : undefined}
      />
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

  // The page's "new" button: a lesson, a grammar lesson or a chapter. The same one is a floating button on a phone.
  const newLabel = section === 'mine' ? t('newLesson') : section === 'ownerGrammar' && isOriginal ? t('newGrammarLesson') : section === 'chapters' ? t('newChapter') : '';
  const requestNew = () =>
    guarded(() => {
      setNewRequest(true);
    });
  const newHandled = () => setNewRequest(false);

  const main = (
    <View role="main" style={styles.main}>
      <StudioTour owner={isOriginal} accent={accent} />
      {noticeBanner}
      {successBanner}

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
          {section === 'home' && (
            <OverviewPage
              draft={current}
              stats={originalStats}
              accent={accent}
              onGo={(next) => guarded(() => setSection(next))}
              onStart={(next) =>
                guarded(() => {
                  setSection(next);
                  setNewRequest(true);
                })
              }
            />
          )}
          {section === 'mine' && (
            <VocabularyPage
              ownerMode
              draft={current}
              onChange={updateActive}
              accent={accent}
              onEditStart={scrollToTop}
              register={setEditor}
              newRequest={newRequest}
              onNewHandled={newHandled}
              query={pageQuery}
              onQueryChange={setPageQuery}
              showNewButton={!isPhone}
            />
          )}
          {section === 'ownerGrammar' && (
            <GrammarPage
              draft={current}
              onChange={updateActive}
              accent={accent}
              onEditStart={scrollToTop}
              register={setEditor}
              newRequest={newRequest}
              onNewHandled={newHandled}
              query={pageQuery}
              onQueryChange={setPageQuery}
              showNewButton={!isPhone}
            />
          )}
          {section === 'chapters' && (
            <ChaptersPage
              ownerMode
              draft={current}
              onChange={updateActive}
              onEditStart={scrollToTop}
              register={setEditor}
              newRequest={newRequest}
              onNewHandled={newHandled}
              query={pageQuery}
              onQueryChange={setPageQuery}
              showNewButton={!isPhone}
            />
          )}
          {section === 'teachers' && <AdminTeachers />}
          {section === 'leaderboard' && <LeaderboardPage />}
          {section === 'students' && <StudentsPage />}
        </>
      ) : (
        pack && (
          <>
            {section === 'home' && (
              <TeacherHome pack={pack} draft={current} isDirty={teacherDirty} onChange={updateActive} onGo={setSection} stats={stats} />
            )}
            {section === 'library' && <LibraryPicker draft={current} onChange={updateActive} accent={accent} />}
            {section === 'mine' && (
              <VocabularyPage
                ownerMode={false}
                draft={current}
                onChange={updateActive}
                accent={accent}
                onEditStart={scrollToTop}
                register={setEditor}
                newRequest={newRequest}
                onNewHandled={newHandled}
                query=""
                onQueryChange={() => {}}
                showNewButton={!isPhone}
              />
            )}
            {section === 'chapters' && (
              <ChaptersPage
                ownerMode={false}
                draft={current}
                onChange={updateActive}
                onEditStart={scrollToTop}
                register={setEditor}
                newRequest={newRequest}
                onNewHandled={newHandled}
                query=""
                onQueryChange={() => {}}
                showNewButton={!isPhone}
              />
            )}
            {section === 'grammar' && <GrammarTopics draft={current} onChange={updateActive} accent={accent} />}
            {section === 'teachers' && isAdmin && <AdminTeachers />}
            {section === 'leaderboard' && isAdmin && <LeaderboardPage />}
            {section === 'students' && isAdmin && <StudentsPage />}
          </>
        )
      )}
    </View>
  );

  const activeSaved = isOriginal ? liveSaved : saved;
  const changeLines = activeDirty && activeSaved ? describeChanges(summariseChanges(activeSaved, current), t) : [];

  // The bar at the bottom: nothing to publish, changes to publish, or a draft in an open editor that is not saved yet.
  const barState: 'published' | 'unpublished' | 'draft' = editorDirty ? 'draft' : activeDirty ? 'unpublished' : 'published';
  const draftContext = editor
    ? editor.meta.context === 'chapter'
      ? editor.meta.level
        ? t('pbDraftChapter', { level: editor.meta.level })
        : t('pbDraftChapterNoLevel')
      : editor.meta.context === 'adjust'
        ? t('pbDraftAdjust')
        : editor.meta.context === 'grammar'
          ? t('pbDraftGrammar')
          : t('pbDraftLesson')
    : '';
  const barDetail =
    barState === 'draft'
      ? draftContext
      : [t('pbUnpublishedBody'), changeLines.join(' · '), draftSaved ? t('pbSavedHere') : ''].filter(Boolean).join(' ');

  return (
    <KeptForOwnerProvider marked={ownerMarked}>
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      <View style={styles.root}>
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.scroll, isPhone && styles.scrollPhone, { paddingBottom: isPhone && newLabel ? 96 : 32 }]}>
          <View style={[styles.layout, isPhone && styles.layoutPhone, isWide && styles.layoutWide]}>
            {sidebar}
            {main}
            {!isOriginal && isPhone && (
              <>
                <Pressable
                  onPress={() => setShowPreview(!showPreview)}
                  style={[styles.previewToggle, cardStyle]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showPreview }}
                >
                  <Text style={[styles.navLabel, { color: colors.text }]}>{t('previewHeading')}</Text>
                  <MaterialIcons name={showPreview ? 'expand-less' : 'expand-more'} size={24} color={colors.secondaryText} />
                </Pressable>
                {showPreview && <PhonePreview draft={current} accent={accent} />}
              </>
            )}
            {!isOriginal && !isPhone && <PhonePreview draft={current} accent={accent} />}
          </View>
        </ScrollView>
        {isPhone && !!newLabel && !isTyping && !editor && (
          <Pressable onPress={requestNew} style={[styles.fab, { backgroundColor: accent }]} accessibilityRole="button">
            <MaterialIcons name="add" size={24} color="#FFFFFF" />
            <Text style={styles.buttonText}>{newLabel}</Text>
          </Pressable>
        )}
      </View>

      {undo && (
        <View style={[styles.undoBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.publishText, { color: colors.text }]}>{t('undoDeleted')}</Text>
          <Pressable onPress={undoDelete} style={[styles.smallButton, { borderColor: accent, backgroundColor: colors.primarySoft }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.text }]}>{t('undo')}</Text>
          </Pressable>
        </View>
      )}

      {/* On a phone the bar steps aside while a field has the keyboard, unless a draft is open: saving it is the point. */}
      {!(isPhone && isTyping && barState !== 'draft') && (
        <PublishBar
          state={barState}
          detail={barDetail}
          busy={isBusy}
          phone={isPhone}
          bottomInset={insets.bottom}
          canSave={editor?.meta.canSave ?? false}
          blockedReason={editor?.meta.blockedReason ?? ''}
          onPublish={() => requestPublish()}
          onDiscard={discardEditor}
          onSaveDraft={() => saveEditor(false)}
          onSaveAndPublish={() => saveEditor(true)}
        />
      )}
    </View>
    </KeptForOwnerProvider>
  );
}
