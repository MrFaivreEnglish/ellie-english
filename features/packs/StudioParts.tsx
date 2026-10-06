import { useMemo, useState } from 'react';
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

export function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.pageTitle, { color: colors.text }]}>{title}</Text>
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
        </View>
      </Pressable>
      <View style={[styles.lessonBody, styles.lessonMetaRow, { paddingTop: 0 }]}>
        <Text style={[styles.lessonMeta, { color: colors.secondaryText }]}>{t('words', { count: words })}</Text>
        <Pressable
          onPress={onPreview}
          style={[styles.smallButton, { borderColor: colors.border, minHeight: 34 }]}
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

type PreviewLesson = { title: string; thumb?: any };

// What a student sees after joining: the teacher's name and welcome message, then their lessons.
export function PhonePreview({ draft, accent }: { draft: PackDraft; accent: string }) {
  const { colors } = useTheme();
  const { t } = useStudioText();
  const tones = useStudioTones();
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
      <Text style={[styles.label, { color: colors.secondaryText, alignSelf: 'flex-start' }]}>{t('previewHeading')}</Text>
      <View style={[styles.phone, { backgroundColor: colors.card, borderColor: tones.phoneFrame }]}>
        <View style={[styles.phoneHeader, { backgroundColor: accent }]}>
          <Text style={styles.phoneBrand}>{t('yourTeacher')}</Text>
          <Text style={styles.phoneName}>{draft.name.trim() || t('yourNameFallback')}</Text>
          {!!draft.welcome.trim() && <Text style={styles.phoneWelcome}>{draft.welcome}</Text>}
        </View>
        <Text style={[styles.phoneSection, { color: colors.secondaryText }]}>{t('vocabularyHeading')}</Text>
        <View style={styles.phoneList}>
          {shown.map((lesson, index) => (
            <View key={`${lesson.title}-${index}`} style={[styles.phoneItem, { borderColor: colors.border }]}>
              <View style={[styles.phoneThumb, { backgroundColor: colors.surface }]}>
                {lesson.thumb ? <Image source={lesson.thumb} style={StyleSheet.absoluteFill} contentFit="cover" /> : <MaterialIcons name="style" size={16} color={colors.secondaryText} />}
              </View>
              <Text numberOfLines={1} style={[styles.phoneItemText, { color: colors.text }]}>{lesson.title}</Text>
            </View>
          ))}
          {picked.length === 0 && <Text style={[styles.phoneEmpty, { color: colors.secondaryText }]}>{t('pickToSee')}</Text>}
          {picked.length > 5 && <Text style={[styles.phoneEmpty, { color: colors.secondaryText, textAlign: 'left' }]}>{t('moreLessons', { count: picked.length - 5 })}</Text>}
        </View>
        <Text style={[styles.phoneSection, { color: colors.secondaryText }]}>{t('grammarHeading')}</Text>
        <View style={styles.phoneList}>
          <View style={[styles.phoneItem, { borderColor: colors.border }]}>
            <Text style={[styles.phoneItemText, { color: colors.text }]}>{t('grammarTopics', { count: grammarOn, total: GRAMMAR_TOPIC_COUNT })}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
