import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useTheme } from '../settings/ThemeContext';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { grammarCategories } from '../../content/lessons/grammarRegistry';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import { pickImageFile, uploadTeacherImage } from './teacherImages';
import { countLessonWords, lessonWordGroups, type PackDraft } from './teacherPackLogic';
import type { PreflightWarning } from './studioSafety';
import { useStudioText, type StudioLanguage } from './studioText';
import { styles } from './studioStyles';

export const GRAMMAR_TOPIC_COUNT = new Set(
  grammarCategories.flatMap((level) => level.subcategories.map((sub) => sub.title))
).size;
export const LIBRARY_LESSON_COUNT = vocabularyCategories.reduce((sum, category) => sum + category.lessons.length, 0);

// A hosted picture link (or a picture bundled in the app) as an image source; nothing when there is none.
export const lessonImageSource = (value: unknown): any => {
  if (!value) return undefined;
  if (typeof value === 'string') return value.trim() ? { uri: value.trim() } : undefined;
  return value;
};

// The small picture of a lesson in a list, or an icon when it has none.
export function LessonThumb({ source, icon = 'style', size = 44 }: { source?: any; icon?: string; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.ownThumb, { width: size, height: size, backgroundColor: colors.surface }]}>
      {source ? (
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <MaterialIcons name={icon as any} size={Math.round(size / 2.2)} color={colors.secondaryText} />
      )}
    </View>
  );
}

// Brings what it holds into view when it appears: on the web the page does not move by itself, so an editor
// that opens far down a list would otherwise sit out of sight.
export function ScrollToMe({ children, style }: { children: ReactNode; style?: object }) {
  const ref = useRef<View>(null);
  useEffect(() => {
    const node = ref.current as unknown as { scrollIntoView?: (options: object) => void } | null;
    node?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, []);
  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
}

export function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.sectionSubtitle, { color: colors.secondaryText }]}>{subtitle}</Text>
    </View>
  );
}

// Reds and greens that stay readable on both the light and the dark background.
export const useStudioTones = () => {
  const { isDarkMode } = useTheme();
  return {
    isDarkMode,
    error: isDarkMode ? '#F87171' : '#B91C1C',
    errorBackground: isDarkMode ? '#3A1517' : '#FDECEC',
    errorText: isDarkMode ? '#FCA5A5' : '#7F1D1D',
    okBackground: isDarkMode ? '#12301F' : '#E3F4EA',
    okText: isDarkMode ? '#86EFAC' : '#14532D',
    phoneFrame: isDarkMode ? '#3B4658' : '#1B2430',
  };
};

export function ThemeToggle() {
  const { colors, isDarkMode, toggleTheme } = useTheme();
  const { t } = useStudioText();
  return (
    <Pressable
      onPress={toggleTheme}
      style={[styles.iconButton, { borderColor: colors.border, backgroundColor: colors.card }]}
      accessibilityRole="button"
      accessibilityLabel={isDarkMode ? t('themeToLight') : t('themeToDark')}
    >
      <MaterialIcons name={isDarkMode ? 'light-mode' : 'dark-mode'} size={20} color={colors.text} />
    </Pressable>
  );
}

export type Workspace = 'original' | 'teacher';

// The owner chooses between editing the original Ellie and their own teacher version.
export function WorkspaceSwitch({ value, onChange }: { value: Workspace; onChange: (next: Workspace) => void }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const options: Array<{ id: Workspace; label: string }> = [
    { id: 'original', label: t('workspaceOriginal') },
    { id: 'teacher', label: t('workspaceTeacher') },
  ];
  return (
    <View style={[styles.langSwitch, { borderColor: colors.border }]}>
      {options.map((option) => (
        <Pressable
          key={option.id}
          onPress={() => onChange(option.id)}
          style={[styles.langButton, { backgroundColor: value === option.id ? colors.primary : colors.card }]}
          accessibilityRole="button"
          accessibilityState={{ selected: value === option.id }}
        >
          <Text style={[styles.chipText, { color: value === option.id ? '#FFFFFF' : colors.text }]}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function LanguageSwitch() {
  const { colors } = useTheme();
  const { language, setLanguage } = useStudioText();
  const options: StudioLanguage[] = ['en', 'fr'];

  return (
    <View style={[styles.langSwitch, { borderColor: colors.border }]}>
      {options.map((option) => (
        <Pressable
          key={option}
          onPress={() => setLanguage(option)}
          style={[styles.langButton, { backgroundColor: language === option ? colors.primary : colors.card }]}
          accessibilityRole="button"
          accessibilityState={{ selected: language === option }}
          accessibilityLabel={option === 'en' ? 'English' : 'Français'}
        >
          <Text style={[styles.chipText, { color: language === option ? '#FFFFFF' : colors.text }]}>{option.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// An on-page message. React Native's Alert does nothing in a browser, so errors would be invisible.
export function Banner({
  kind,
  text,
  onClose,
  children,
}: {
  kind: 'error' | 'info';
  text: string;
  onClose?: () => void;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const isError = kind === 'error';
  return (
    <View
      style={[styles.banner, { backgroundColor: isError ? tones.errorBackground : colors.primarySoft, borderColor: isError ? tones.error : colors.primary }]}
      accessibilityRole="alert"
    >
      <Text style={[styles.bannerText, { color: isError ? tones.errorText : colors.text }]}>{text}</Text>
      {children}
      {onClose && (
        <Pressable onPress={onClose} style={[styles.smallButton, { borderColor: colors.border, backgroundColor: colors.card }]} accessibilityRole="button">
          <Text style={[styles.chipText, { color: colors.text }]}>{t('close')}</Text>
        </Pressable>
      )}
    </View>
  );
}

// Words for a preflight warning, in the teacher's language.
export function describeWarning(warning: PreflightWarning, t: ReturnType<typeof useStudioText>['t']): string {
  switch (warning.kind) {
    case 'noName':
      return t('warnNoName');
    case 'empty':
      return t('warnEmpty');
    case 'noPicture':
    case 'broken': {
      const key = warning.kind === 'noPicture' ? 'warnNoPicture' : 'warnBroken';
      return t(key, {
        count: warning.titles.length,
        titles: warning.titles.slice(0, 3).join(', '),
        more: warning.titles.length > 3 ? t('andMore', { count: warning.titles.length - 3 }) : '',
      });
    }
  }
}

// One picture the teacher can upload, with a preview. Optional: a lesson works with words alone.
export function ImageSlot({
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
  const { t } = useStudioText();
  const tones = useStudioTones();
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
      setError(caught instanceof Error ? caught.message : t('uploadFailed'));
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
        accessibilityLabel={url ? `${t('replace')}: ${label}` : `${t('uploadPicture')}: ${label}`}
      >
        {isBusy ? (
          <ActivityIndicator color={accent} />
        ) : url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <MaterialIcons name="add-photo-alternate" size={34} color={accent} />
            <Text style={[styles.chipText, { color: colors.text }]}>{t('uploadPicture')}</Text>
          </View>
        )}
      </Pressable>
      <Text style={[styles.lessonDesc, { color: colors.secondaryText, marginTop: 0 }]}>{hint}</Text>
      {!!url && !isBusy && (
        <View style={styles.buttonRow}>
          <Pressable onPress={choose} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.text }]}>{t('replace')}</Text>
          </Pressable>
          <Pressable onPress={() => onChange('')} style={[styles.smallButton, { borderColor: colors.border }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.text }]}>{t('remove')}</Text>
          </Pressable>
        </View>
      )}
      {!!error && <Text style={[styles.label, { color: tones.error }]}>{error}</Text>}
    </View>
  );
}

export function LessonCard({
  lesson,
  checked,
  onToggle,
  onPreview,
  accent,
}: {
  lesson: any;
  checked: boolean;
  onToggle: () => void;
  onPreview: () => void;
  accent: string;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const source = getLessonThumbnailSource(lesson);
  const words = countLessonWords(lesson);

  return (
    <View style={[styles.lessonCard, { backgroundColor: colors.card, borderColor: checked ? accent : colors.border, borderWidth: checked ? 2.5 : 1.5 }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={String(lesson.title)}
      >
        <View style={[styles.lessonThumb, { backgroundColor: colors.surface }]}>
          {source ? (
            <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <MaterialIcons name="style" size={28} color={colors.secondaryText} />
          )}
          <View style={[styles.lessonBadge, { backgroundColor: checked ? accent : 'rgba(255,255,255,0.94)', borderColor: checked ? accent : '#9AA3B0' }]}>
            {checked && <MaterialIcons name="check" size={18} color="#FFFFFF" />}
          </View>
        </View>
        <View style={styles.lessonBody}>
          <Text numberOfLines={1} style={[styles.lessonTitle, { color: colors.text, fontSize: 14 }]}>{lesson.title}</Text>
        </View>
      </Pressable>
      <View style={[styles.lessonBody, styles.lessonMetaRow, { paddingTop: 0 }]}>
        <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('words', { count: words })}</Text>
        <Pressable
          onPress={onPreview}
          style={[styles.smallButton, { borderColor: colors.border, minHeight: 30, paddingHorizontal: 8 }]}
          accessibilityRole="button"
          accessibilityLabel={`${t('preview')}: ${lesson.title}`}
        >
          <Text style={[styles.chipText, { color: colors.text }]}>{t('preview')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// A library lesson's words, so the teacher can decide before adding it.
export function LessonPreviewModal({
  lesson,
  chosen,
  onToggle,
  onClose,
  accent,
}: {
  lesson: any | null;
  chosen: boolean;
  onToggle: () => void;
  onClose: () => void;
  accent: string;
}) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  if (!lesson) return null;
  const groups = lessonWordGroups(lesson);
  const image = typeof lesson.imageUrl === 'string' && /^https?:\/\//i.test(lesson.imageUrl) ? lesson.imageUrl : undefined;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <Text style={[styles.pageTitle, { color: colors.text, fontSize: 22 }]}>{lesson.title}</Text>
            {!!lesson.description && <Text style={[styles.body, { color: colors.secondaryText }]}>{lesson.description}</Text>}
            <Text style={[styles.label, { color: colors.secondaryText }]}>{t('words', { count: countLessonWords(lesson) })}</Text>
            {image && <Image source={{ uri: image }} style={styles.modalImage} contentFit="cover" />}
            {groups.map((group, index) => (
              <View key={`${group.category ?? 'all'}-${index}`}>
                {!!group.category && <Text style={[styles.label, { color: colors.text, marginTop: 8 }]}>{group.category}</Text>}
                {group.words.map((word: any, wordIndex: number) => (
                  <View key={`${word.english}-${wordIndex}`} style={[styles.wordRow, { borderColor: colors.border }]}>
                    <Text style={[styles.wordCell, { color: colors.text, fontWeight: '700' }]}>{word.english}</Text>
                    <Text style={[styles.wordCell, { color: colors.secondaryText }]}>{word.french}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
          <View style={[styles.buttonRow, { padding: 12, borderTopWidth: 1, borderColor: colors.border }]}>
            <Pressable
              onPress={onToggle}
              style={[styles.button, { backgroundColor: chosen ? colors.surface : accent }]}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, chosen && { color: colors.text }]}>{chosen ? t('removeFromEllie') : t('addToEllie')}</Text>
            </Pressable>
            <Pressable onPress={onClose} style={[styles.button, { backgroundColor: colors.surface }]} accessibilityRole="button">
              <Text style={[styles.buttonText, { color: colors.text }]}>{t('close')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

type PreviewScreen = 'home' | 'vocab' | 'chapters';
type PreviewLesson = { title: string; thumb?: any; words: number; description: string };

// The colours of the real Ellie's four home tiles.
const TILES = [
  { key: 'grammar', label: 'Grammar', hint: 'Sharpen your grammar skills', color: '#4BA3F2', icon: 'edit' },
  { key: 'vocab', label: 'Vocabulary', hint: 'Build your word bank', color: '#35C9B1', icon: 'style' },
  { key: 'chapters', label: 'Chapters', hint: 'Everything from class', color: '#A894E8', icon: 'menu-book' },
  { key: 'settings', label: 'Settings', hint: 'Make Ellie yours', color: '#9BA9B8', icon: 'settings' },
] as const;

const TABS = [
  { key: 'grammar', label: 'Grammar', icon: 'edit' },
  { key: 'vocab', label: 'Vocab', icon: 'style' },
  { key: 'chapters', label: 'Chapters', icon: 'menu-book' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
] as const;

// What a student sees after joining, drawn like the real app: the Home tiles, the Vocabulary list
// and the Chapters list. The labels are the student app's own (English), not Studio's.
export function PhonePreview({ draft, accent }: { draft: PackDraft; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
  const [screen, setScreen] = useState<PreviewScreen>('home');

  const lessons = useMemo<PreviewLesson[]>(() => {
    const library = vocabularyCategories
      .flatMap((category) => category.lessons)
      .filter((lesson: any) => draft.libraryIds.includes(String(lesson.id)))
      .map((lesson: any) => ({
        title: String(lesson.title),
        thumb: getLessonThumbnailSource(lesson),
        words: countLessonWords(lesson),
        description: String(lesson.description ?? ''),
      }));
    const own = draft.lessons.map((lesson) => ({
      title: lesson.title,
      thumb: getLessonThumbnailSource(lesson),
      words: lesson.flashcards.length,
      description: lesson.description ?? '',
    }));
    return [...library, ...own];
  }, [draft.libraryIds, draft.lessons]);

  const levels = useMemo(() => {
    const groups = new Map<string, { title: string; color: string; icon: string; count: number }>();
    draft.chapters.forEach((chapter) => {
      const group = groups.get(chapter.categoryTitle) ?? {
        title: chapter.categoryTitle,
        color: chapter.categoryColor || '#1671B6',
        icon: chapter.categoryIcon || '📚',
        count: 0,
      };
      group.count += 1;
      groups.set(chapter.categoryTitle, group);
    });
    return [...groups.values()];
  }, [draft.chapters]);

  const welcome = draft.welcome.trim();
  const tabs: Array<{ id: PreviewScreen; label: string }> = [
    { id: 'home', label: t('previewHome') },
    { id: 'vocab', label: t('vocabularyHeading') },
    { id: 'chapters', label: t('navChapters') },
  ];
  const activeTab = screen === 'vocab' ? 'vocab' : screen === 'chapters' ? 'chapters' : '';

  return (
    <View style={styles.preview}>
      <Text style={[styles.label, { color: colors.secondaryText, alignSelf: 'flex-start' }]}>{t('previewHeading')}</Text>
      <View style={styles.segment}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.id}
            testID={`preview-tab-${tab.id}`}
            onPress={() => setScreen(tab.id)}
            style={[previewStyles.tab, { borderColor: screen === tab.id ? accent : colors.border, backgroundColor: screen === tab.id ? colors.primarySoft : colors.card }]}
            accessibilityRole="button"
            accessibilityState={{ selected: screen === tab.id }}
          >
            <Text style={[styles.chipText, { color: colors.text, fontSize: 13 }]}>{tab.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={[previewStyles.phone, { backgroundColor: colors.background, borderColor: tones.phoneFrame }]}>
        <View style={previewStyles.screen}>
          {screen === 'home' && (
            <>
              <View style={previewStyles.homeHeader}>
                <Text style={[previewStyles.welcome, { color: colors.text }]}>Welcome! 😊</Text>
                <View style={[previewStyles.avatar, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <MaterialIcons name="thumb-up" size={20} color={accent} />
                </View>
              </View>

              {!!welcome && (
                <View style={[previewStyles.teacherCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[previewStyles.teacherWelcome, { color: colors.text, marginTop: 0 }]}>{welcome}</Text>
                </View>
              )}

              <View style={previewStyles.tiles}>
                {TILES.map((tile) => (
                  <View key={tile.key} style={[previewStyles.tile, { backgroundColor: tile.color }]}>
                    <MaterialIcons name={tile.icon} size={26} color="#FFFFFF" />
                    <Text style={previewStyles.tileLabel}>{tile.label}</Text>
                    <Text style={previewStyles.tileHint}>{tile.hint}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {screen === 'vocab' && (
            <>
              <Text style={[previewStyles.title, { color: colors.text }]}>Vocabulary</Text>
              <View style={[previewStyles.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <MaterialIcons name="search" size={16} color={colors.secondaryText} />
                <Text style={[previewStyles.searchText, { color: colors.secondaryText }]}>Search lessons...</Text>
              </View>
              {lessons.slice(0, 4).map((lesson, index) => (
                <View key={`${lesson.title}-${index}`} style={[previewStyles.lessonCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[previewStyles.lessonThumb, { backgroundColor: colors.surface }]}>
                    {lesson.thumb ? (
                      <Image source={lesson.thumb} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <MaterialIcons name="style" size={22} color={colors.secondaryText} />
                    )}
                  </View>
                  <View style={previewStyles.lessonInfo}>
                    <Text numberOfLines={1} style={[previewStyles.lessonTitle, { color: colors.text }]}>{lesson.title}</Text>
                    <Text style={[previewStyles.lessonWords, { color: colors.text }]}>{t('words', { count: lesson.words })}</Text>
                    {!!lesson.description && (
                      <Text numberOfLines={1} style={[previewStyles.lessonDesc, { color: colors.secondaryText }]}>{lesson.description}</Text>
                    )}
                  </View>
                </View>
              ))}
              {lessons.length === 0 && <Text style={[previewStyles.empty, { color: colors.secondaryText }]}>{t('pickToSee')}</Text>}
              {lessons.length > 4 && <Text style={[previewStyles.empty, { color: colors.secondaryText }]}>{t('moreLessons', { count: lessons.length - 4 })}</Text>}
            </>
          )}

          {screen === 'chapters' && (
            <>
              <Text style={[previewStyles.title, { color: colors.text }]}>Chapters & Links</Text>
              {levels.map((level) => (
                <View key={level.title} style={[previewStyles.levelCard, { backgroundColor: level.color }]}>
                  <Text style={previewStyles.levelIcon}>{level.icon}</Text>
                  <Text numberOfLines={1} style={previewStyles.levelTitle}>{level.title}</Text>
                  <View style={previewStyles.levelPill}>
                    <Text style={previewStyles.levelPillText}>{level.count} {level.count === 1 ? 'chapter' : 'chapters'}</Text>
                  </View>
                </View>
              ))}
              {levels.length === 0 && <Text style={[previewStyles.empty, { color: colors.secondaryText }]}>{t('navChaptersEmpty')}</Text>}
            </>
          )}
        </View>

        <View style={[previewStyles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {TABS.map((tab) => (
            <View key={tab.key} style={previewStyles.tabItem}>
              <MaterialIcons name={tab.icon} size={18} color={activeTab === tab.key ? colors.text : colors.secondaryText} />
              <Text style={[previewStyles.tabLabel, { color: activeTab === tab.key ? colors.text : colors.secondaryText }]}>{tab.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const previewStyles = StyleSheet.create({
  tab: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  phone: { width: 290, height: 580, borderWidth: 8, borderRadius: 34, overflow: 'hidden' },
  screen: { flex: 1, paddingHorizontal: 12, paddingTop: 16, gap: 8, overflow: 'hidden' },
  homeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  welcome: { fontSize: 22, fontWeight: '900' },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  teacherCard: { borderWidth: 1.5, borderRadius: 14, padding: 10 },
  teacherWelcome: { fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 3 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', flexGrow: 1, minHeight: 92, borderRadius: 16, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tileLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  tileHint: { color: '#FFFFFF', fontSize: 9, textAlign: 'center', opacity: 0.95 },
  title: { fontSize: 20, fontWeight: '900' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 10, minHeight: 34 },
  searchText: { fontSize: 12 },
  lessonCard: { flexDirection: 'row', gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 8, alignItems: 'center' },
  lessonThumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  lessonInfo: { flex: 1, minWidth: 0 },
  lessonTitle: { fontSize: 14, fontWeight: '800' },
  lessonWords: { fontSize: 11, fontWeight: '800', marginTop: 1 },
  lessonDesc: { fontSize: 11, marginTop: 1 },
  levelCard: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 2, borderColor: '#FFFFFF', paddingHorizontal: 12, minHeight: 50 },
  levelIcon: { fontSize: 18 },
  levelTitle: { flex: 1, color: '#1B2430', fontSize: 15, fontWeight: '900' },
  levelPill: { backgroundColor: 'rgba(255,255,255,0.45)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  levelPillText: { color: '#1B2430', fontSize: 10, fontWeight: '800' },
  empty: { fontSize: 12, textAlign: 'center', paddingVertical: 12 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: 6 },
  tabItem: { flex: 1, alignItems: 'center', gap: 1 },
  tabLabel: { fontSize: 9, fontWeight: '700' },
});
