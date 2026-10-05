import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { studentAppUrl } from '../../lib/config';
import { confirmDestructive } from '../lessons/admin/adminDialogs';
import {
  createTeacherPack,
  fetchTeacherSpace,
  publishTeacherPack,
  registerAsTeacher,
  type DailyOpens,
  type TeacherPack,
} from './teacherPackApi';
import { makeTeacherLink, sameContent, type PackDraft } from './teacherPackLogic';
import { clearDraftSnapshot, loadDraftSnapshot, preflightWarnings, saveDraftSnapshot, type PreflightWarning } from './studioSafety';
import { useStudioText, type StudioKey } from './studioText';
import { styles } from './studioStyles';
import { Banner, LanguageSwitch, LIBRARY_LESSON_COUNT, PhonePreview, ThemeToggle, describeWarning } from './StudioParts';
import {
  ChaptersEditor,
  GrammarTopics,
  HomeSection,
  LibraryPicker,
  OwnLessons,
  type Section,
} from './StudioSections';
import { AdminTeachers } from './StudioAdmin';

type Draft = PackDraft;

const WIDE_BREAKPOINT = 960;
const RULE_KEYS: StudioKey[] = ['rule1', 'rule2', 'rule3', 'rule4', 'rule5'];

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
  const { t } = useStudioText();
  const isWide = width >= WIDE_BREAKPOINT;

  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [pack, setPack] = useState<TeacherPack | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [stats, setStats] = useState<DailyOpens[]>([]);
  const [restorable, setRestorable] = useState<Draft | null>(null);
  const [review, setReview] = useState<PreflightWarning[] | null>(null);
  const [section, setSection] = useState<Section>('home');
  const [isBusy, setIsBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setNotice('');
    setLoadFailed(false);
    try {
      const space = await fetchTeacherSpace();
      setIsAdmin(space.isAdmin);
      setSuspended(space.suspended);
      setNeedsRegistration(!space.isTeacher && !space.suspended);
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
  }, [t]);

  useEffect(() => {
    void load();
    // Load once; changing the language must not reload the teacher's work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isDirty = !!draft && !!saved && !sameContent(draft, saved);

  // Closing the tab with unpublished changes asks first.
  useEffect(() => {
    if (Platform.OS !== 'web' || !isDirty || typeof window === 'undefined') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // Unpublished changes are kept in this browser while the teacher works.
  useEffect(() => {
    if (!pack || !draft || !saved || restorable || sameContent(draft, saved)) return;
    const timer = setTimeout(() => void saveDraftSnapshot(pack.code, pack.version, draft), 500);
    return () => clearTimeout(timer);
  }, [pack, draft, saved, restorable]);

  const scrollToTop = () => scrollRef.current?.scrollTo({ y: 0, animated: true });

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

  const publishNow = async () => {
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

  // Gentle checks first; the teacher can always publish anyway.
  const requestPublish = () => {
    if (!draft) return;
    const warnings = preflightWarnings(draft);
    if (warnings.length > 0) {
      setReview(warnings);
      scrollToTop();
      return;
    }
    void publishNow();
  };

  const signOut = () => {
    if (isDirty) confirmDestructive(t('signOut'), t('signOutUnsaved'), onSignOut);
    else onSignOut();
  };

  const updateDraft = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  const accent = colors.primary;
  const cardStyle = { backgroundColor: colors.card, borderColor: colors.border };
  const seeAsStudent = () => pack && Linking.openURL(makeTeacherLink(studentAppUrl, pack.code));

  const topBar = (
    <View style={[styles.topBar, { backgroundColor: colors.card, borderColor: colors.border, paddingTop: insets.top + 10 }]}>
      <View style={styles.topBarRow}>
        <View style={styles.brandRow}>
          <Text style={[styles.brand, { color: accent }]}>Ellie</Text>
          <Text style={[styles.brandSub, { color: colors.secondaryText }]}>{t('studio')}</Text>
        </View>
        <View style={styles.brandRow}>
          {pack && (
            <>
              <Text style={[styles.topName, { color: colors.text }]}>{draft?.name.trim() || pack.name}</Text>
              <View style={[styles.codePill, { backgroundColor: colors.surface }]}>
                <Text style={[styles.codePillText, { color: colors.text }]}>{pack.code}</Text>
              </View>
              <Pressable onPress={seeAsStudent} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="link">
                <Text style={[styles.chipText, { color: colors.text }]}>{t('seeAsStudent')}</Text>
              </Pressable>
            </>
          )}
          <LanguageSwitch />
          <ThemeToggle />
          <Pressable onPress={signOut} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel={t('signOut')}>
            <Text style={[styles.chipText, { color: colors.text }]}>{username ? t('signOutAs', { username }) : t('signOut')}</Text>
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

  if (!pack || !draft) {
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

  const hiddenCount = draft.hiddenGrammarTopics.length;
  const navItems: { id: Section; label: string; hint: string }[] = [
    { id: 'home', label: t('navHome'), hint: t('navHomeHint') },
    { id: 'library', label: t('navLibrary'), hint: t('navLibraryHint', { count: draft.libraryIds.length, total: LIBRARY_LESSON_COUNT }) },
    { id: 'mine', label: t('navMine'), hint: draft.lessons.length ? t('navMineHint', { count: draft.lessons.length }) : t('navMineEmpty') },
    { id: 'chapters', label: t('navChapters'), hint: draft.chapters.length ? t('navChaptersHint', { count: draft.chapters.length }) : t('navChaptersEmpty') },
    { id: 'grammar', label: t('navGrammar'), hint: hiddenCount ? t('navGrammarHidden', { count: hiddenCount }) : t('navGrammarAll') },
    ...(isAdmin ? [{ id: 'teachers' as Section, label: t('navTeachers'), hint: t('navTeachersHint') }] : []),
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
      {noticeBanner}

      {restorable && (
        <Banner kind="info" text={t('draftFound')}>
          <View style={styles.buttonRow}>
            <Pressable
              onPress={() => {
                setDraft(restorable);
                setRestorable(null);
              }}
              style={[styles.smallButton, { borderColor: accent, backgroundColor: colors.card }]}
              accessibilityRole="button"
            >
              <Text style={[styles.chipText, { color: colors.text }]}>{t('restore')}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setRestorable(null);
                void clearDraftSnapshot(pack.code);
              }}
              style={[styles.smallButton, { borderColor: colors.border, backgroundColor: colors.card }]}
              accessibilityRole="button"
            >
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
            <Pressable onPress={() => void publishNow()} style={[styles.button, { backgroundColor: accent }]} accessibilityRole="button">
              <Text style={styles.buttonText}>{t('publishAnyway')}</Text>
            </Pressable>
            <Pressable onPress={() => setReview(null)} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('goBack')}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {section === 'home' && (
        <HomeSection pack={pack} draft={draft} isDirty={isDirty} onChange={updateDraft} onGo={setSection} accent={accent} stats={stats} />
      )}
      {section === 'library' && <LibraryPicker draft={draft} onChange={updateDraft} accent={accent} />}
      {section === 'mine' && <OwnLessons draft={draft} onChange={updateDraft} accent={accent} onEditStart={scrollToTop} />}
      {section === 'chapters' && <ChaptersEditor draft={draft} onChange={updateDraft} accent={accent} />}
      {section === 'grammar' && <GrammarTopics draft={draft} onChange={updateDraft} accent={accent} />}
      {section === 'teachers' && isAdmin && <AdminTeachers />}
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
          {isDirty ? t('pubDirty') : pack.version > 1 ? t('pubDone') : t('pubEmpty')}
        </Text>
        <Pressable
          onPress={requestPublish}
          disabled={isBusy || !isDirty}
          style={[styles.button, styles.publishButton, { backgroundColor: accent }, (isBusy || !isDirty) && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{isBusy ? t('publishing') : t('publish')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
