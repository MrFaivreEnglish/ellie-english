import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, AppState, View, StyleSheet, ScrollView, TextInput, TouchableOpacity, Linking, Platform, useWindowDimensions } from 'react-native';
import { normalizeSearchText } from '../home/searchContent';
import BackButton from '../shared/BackButton';
import Text from '../shared/ThemedText';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { TabParamList, RootStackParamList } from '../../types/navigationTypes';
import { useTheme } from '../settings/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lessonCategories as chapterCategories } from '../../content/lessons/chapterData';
import { resourceCategories as resourceLinkCategories } from '../../content/lessons/resourceLinks';
import { resolveChapterAppLink } from '../../content/lessons/appLessonRegistry';
import { createMixedGrammarLesson } from '../../content/lessons/grammarRegistry';
import { getDesktopContentMaxWidth, getDesktopTypographyScale, getTopSafeAreaInset, isDesktopWebWidth, NARROW_CARD_WIDTH, NARROW_TRAY_WIDTH } from '../shared/responsiveLayout';
import { DesktopTypographyProvider } from '../shared/DesktopTypography';
import type { ResolvedChapterAppLink } from '../../content/lessons/lessonTypes';
import { getLessonImage, getSerializableVocabularyLesson } from '../vocabulary/vocabularyUtils';
import { getLessonWords } from '../vocabulary/knownWords';
import { getMenuCopy } from '../shared/menuCopy';
import LessonHighlightBadge from '../shared/LessonHighlightBadge';
import { getLessonHighlightKind, useSeenLessonHighlights, type LessonHighlightKind } from '../shared/lessonHighlights';
import {
  getCustomChapterLinkOverrides,
  makeChapterLinkOverrideId,
  normalizeChapterLinkOverrides,
  type ChapterLinkOverride,
} from './chapterLinkStorage';
import { getSoftShadow, uiRadii } from '../shared/uiPrimitives';
import { FRESH_COLORS } from '../shared/freshDirection';
import type { Word } from '../../types/VocabularyTypes';
import { getCustomChapters, type CustomChapter } from './customChapterStorage';
import { mergeCustomChapters } from './chapterContent';
import { getActivePack } from '../packs/packStorage';
import { getCustomVocabularyLessons, type CustomVocabularyLesson } from './customLessonStorage';
import { applyChapterEdits, editedVocabularyLessons, makeLevelEditId } from './builtInEdits';
import { useBuiltInEdits } from './useBuiltInEdits';
import { combineChapters, promotedChapters } from './promotedChapters';
import { useGrammarCatalog } from '../grammar/useGrammarCatalog';
import { vocabularyLessons as bundledVocabularyLessons } from '../../content/lessons/vocabularyRegistry';

const bundledCustomChapterLinks = require('../../content/lessons/customChapterLinks.json') as any[];
const OPEN_LEVELS_STORAGE_KEY = '@lessons_open_levels_v1';

const LEVEL_COLORS = [
  '#ee9cb0ff',
  '#D9A6E8',
  '#B79CFF',
  '#8F9BFF',
  '#6FA8FF',
  '#92c490ff',
];

const getVocabularyLessonImageUrl = (lesson: any) => {
  const rawImage = lesson?.imageUrl ?? lesson?.image;

  if (typeof rawImage === 'string' && rawImage.trim().length > 0) {
    return rawImage.trim();
  }

  return lesson?.title ? getLessonImage(lesson.title) : undefined;
};

const parseChapterTitle = (title: string) => {
  const match = title.match(/^\s*((?:Mini\s+)?Chapter\s+\d+)\s*:?\s*(.+)$/i);

  if (!match) {
    return {
      label: '',
      labelPrefix: '',
      labelNumber: '',
      title,
    };
  }

  const labelNumberMatch = match[1].match(/^(.+?)\s+(\d+)$/);

  return {
    label: match[1],
    labelPrefix: labelNumberMatch ? labelNumberMatch[1] : match[1],
    labelNumber: labelNumberMatch ? labelNumberMatch[2] : '',
    title: match[2],
  };
};

const vocabWordKey = (word: Word) => `${word.english.trim().toLowerCase()}|${word.french.trim().toLowerCase()}`;

type LessonsNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Lessons'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export default function LessonsScreen() {
  const navigation = useNavigation<LessonsNavigationProp>();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDesktopWeb = isDesktopWebWidth(windowWidth, undefined, windowHeight);
  const desktopContentMaxWidth = getDesktopContentMaxWidth(windowWidth, 'scroll', windowHeight);

  const desktopScale = getDesktopTypographyScale(windowWidth, windowHeight, 'scroll');
  // Tablet keeps the mobile structural layout (isDesktopWeb stays false)
  // but still gets a real desktopScale > 1, numeric-only scale call sites
  // gate on this instead of isDesktopWeb alone, which would leave tablet
  // at the flat phone size even though its own scale is already correct.
  const isScaledLayout = isDesktopWeb || desktopScale > 1;

  const isNarrowScreen = windowWidth < NARROW_CARD_WIDTH;
  const isHeaderTitleCompact = windowWidth < NARROW_TRAY_WIDTH;
  const { isDarkMode, colors, isAndroidStatusBarEnabled } = useTheme();
  const appCopy = getMenuCopy();
  const copy = appCopy.lessons;
  const commonCopy = appCopy.common;
  const insets = useSafeAreaInsets();
  const topContentInset = getTopSafeAreaInset(Platform.OS, insets.top, isAndroidStatusBarEnabled);
  const [viewMode, setViewMode] = useState<'chapters' | 'resources'>('chapters');

  const [openChapterLevels, setOpenChapterLevels] = useState<Set<string>>(() => new Set());
  const [openResourceLevels, setOpenResourceLevels] = useState<Set<string>>(() => new Set());
  const hasLoadedOpenLevelsRef = useRef(false);

  // Remembers which years the student left open (6e, 4e…), so they don't have to reopen
  // their own on every visit.
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(OPEN_LEVELS_STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const saved = JSON.parse(raw) as { chapters?: unknown; resources?: unknown };
        const toSet = (value: unknown) =>
          new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
        setOpenChapterLevels(toSet(saved.chapters));
        setOpenResourceLevels(toSet(saved.resources));
      })
      .catch(() => {})
      .finally(() => {
        if (active) hasLoadedOpenLevelsRef.current = true;
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // Skip the initial empty state so it can't overwrite what's saved before it loads.
    if (!hasLoadedOpenLevelsRef.current) return;
    AsyncStorage.setItem(
      OPEN_LEVELS_STORAGE_KEY,
      JSON.stringify({ chapters: [...openChapterLevels], resources: [...openResourceLevels] })
    ).catch(() => {});
  }, [openChapterLevels, openResourceLevels]);
  const bundledChapterLinkOverrides = useMemo(
    () => normalizeChapterLinkOverrides(bundledCustomChapterLinks),
    []
  );
  const [localChapterLinkOverrides, setLocalChapterLinkOverrides] = useState<ChapterLinkOverride[]>([]);
  const [customChapters, setCustomChapters] = useState<CustomChapter[]>([]);
  const [customVocabularyLessons, setLiveVocabularyLessons] = useState<CustomVocabularyLesson[]>([]);
  const { edits: builtInEdits, refresh: refreshBuiltInEdits } = useBuiltInEdits();
  // Chapters may link grammar lessons written in Studio, which are not in the built-in registry.
  const grammarCatalog = useGrammarCatalog();
  // Studio lessons, plus the built-in lessons the owner edited (a chapter finds them by their old title too).
  const liveVocabularyLessons = useMemo(
    () => [...customVocabularyLessons, ...editedVocabularyLessons(bundledVocabularyLessons, builtInEdits.vocabulary)] as CustomVocabularyLesson[],
    [customVocabularyLessons, builtInEdits.vocabulary]
  );
  const seenLessonHighlights = useSeenLessonHighlights();
  const getAppLinkHighlight = (appLink: ResolvedChapterAppLink): LessonHighlightKind | undefined =>
    appLink.target === 'vocabulary' || appLink.target === 'grammar'
      ? getLessonHighlightKind(appLink.target, appLink.lesson, seenLessonHighlights)
      : undefined;
  // Levels start collapsed, so the header shows the strongest badge of any lesson inside.
  const getLevelHighlight = (chapters: Array<{ appLinks?: any[] }>): LessonHighlightKind | undefined => {
    const kinds = chapters
      .flatMap((chapter) => chapter.appLinks ?? [])
      .filter((link) => link.target !== 'pronunciation')
      .map((link) => resolveChapterAppLink(link, linkOptions))
      .map((link) => (link ? getAppLinkHighlight(link) : undefined));
    return kinds.includes('new') ? 'new' : kinds.includes('updated') ? 'updated' : undefined;
  };
  // What a chapter's lesson links are looked up in, besides the built-in lessons.
  const linkOptions = useMemo(
    () => ({ vocabularyLessons: liveVocabularyLessons, grammarLessons: grammarCatalog.lessons }),
    [liveVocabularyLessons, grammarCatalog.lessons]
  );
  // The bundled year chapters are MrFaivre's own classes; a joined class shows only its teacher's chapters.
  const [isClassPackActive, setIsClassPackActive] = useState(false);
  // The name students read for a level: the owner may have renamed it in Studio. A class never gets that.
  const levelName = (title: string) => (!isClassPackActive && builtInEdits.chapters[makeLevelEditId(title)]?.title) || title;
  const effectiveChapterCategories = useMemo(
    () =>
      mergeCustomChapters(
        isClassPackActive ? [] : applyChapterEdits(chapterCategories, builtInEdits.chapters),
        // A class shows only its teacher's chapters; Ellie shows the promoted ones and the ones added in Studio.
        isClassPackActive ? customChapters : combineChapters(promotedChapters, customChapters)
      ),
    [customChapters, isClassPackActive, builtInEdits.chapters]
  );
  const chapterLinkOverrideMap = useMemo(() => {
    const map = new Map<string, ChapterLinkOverride>();

    bundledChapterLinkOverrides.forEach((override) => {
      map.set(override.id, override);
    });

    localChapterLinkOverrides.forEach((override) => {
      map.set(override.id, override);
    });

    return map;
  }, [bundledChapterLinkOverrides, localChapterLinkOverrides]);

  const refreshLiveContent = React.useCallback(async () => {
    const [overrides, chapters, vocabularyLessons] = await Promise.all([
      getCustomChapterLinkOverrides({ forceRefresh: true }),
      getCustomChapters({ forceRefresh: true }),
      getCustomVocabularyLessons({ forceRefresh: true }),
    ]);
    void refreshBuiltInEdits();
    setLocalChapterLinkOverrides(overrides);
    setCustomChapters(chapters);
    setLiveVocabularyLessons(vocabularyLessons);
    setIsClassPackActive((await getActivePack()) !== null);
  }, [refreshBuiltInEdits]);

  useFocusEffect(
    React.useCallback(() => {
      void refreshLiveContent();
      return undefined;
    }, [refreshLiveContent])
  );

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshLiveContent();
    });
    return () => subscription.remove();
  }, [refreshLiveContent]);

  const openLink = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert(copy.cannotOpenUrl);
      }
    } catch {
      Alert.alert(copy.openUrlError);
    }
  };

  const openAppLink = (appLink: ResolvedChapterAppLink) => {
    if (appLink.target === 'vocabulary') {
      navigation.navigate('Vocabulary', {
        screen: 'VocabularyLesson',
        params: {
          lesson: getSerializableVocabularyLesson(appLink.lesson),
          backLabel: commonCopy.backToChapters,
          backTarget: 'Lessons',
        },
      });
      return;
    }

    if (appLink.target !== 'grammar') return;

    navigation.navigate('Grammar', {
      lesson: appLink.lesson,
      backLabel: commonCopy.backToChapters,
      backTarget: 'Lessons',
      openKey: Date.now(),
    });
  };

  const openMixedGrammarPractice = (
    displayLessonTitle: string,
    chapterTitle: string,
    grammarAppLinks: ResolvedChapterAppLink[]
  ) => {
    const mixedLesson = createMixedGrammarLesson({
      idSeed: `chapter-${displayLessonTitle}`,
      title: `${copy.mixedGrammarPractice}: ${chapterTitle}`,
      description: appCopy.grammar.mixedPracticeSubtitle.replace(
        '{count}',
        String(grammarAppLinks.length)
      ),
      sourceLessons: grammarAppLinks.map((appLink) => appLink.lesson),
    });

    if (!mixedLesson) return;

    navigation.navigate('Grammar', {
      lesson: mixedLesson,
      backLabel: commonCopy.backToChapters,
      backTarget: 'Lessons',
      openKey: Date.now(),
    });
  };

  const openMixedVocabularyPractice = (
    displayLessonTitle: string,
    chapterTitle: string,
    vocabularyAppLinks: ResolvedChapterAppLink[]
  ) => {
    const seenWords = new Set<string>();
    const mixedWords: Word[] = [];

    vocabularyAppLinks.forEach((appLink) => {
      if (appLink.target !== 'vocabulary') return;
      const sourceLesson = { id: String(appLink.lesson.id ?? appLink.label), title: appLink.lesson.title };

      // Lessons keep their words flat or in groups; getLessonWords reads both.
      getLessonWords(appLink.lesson).forEach((word) => {
        const key = vocabWordKey(word);
        if (seenWords.has(key)) return;
        seenWords.add(key);
        mixedWords.push({ ...word, sourceLesson } as Word);
      });
    });

    if (!mixedWords.length) return;

    const sourceLessonImageCards = vocabularyAppLinks
      .filter((appLink): appLink is Extract<ResolvedChapterAppLink, { target: 'vocabulary' }> => appLink.target === 'vocabulary')
      .map((appLink) => {
        const imageUrl = getVocabularyLessonImageUrl(appLink.lesson);
        return imageUrl
          ? { id: String(appLink.lesson.id ?? appLink.label), title: String(appLink.lesson.title ?? ''), imageUrl }
          : null;
      })
      .filter((imageCard): imageCard is { id: string; title: string; imageUrl: string } => !!imageCard);
    const sourceLessonImages = sourceLessonImageCards.map((imageCard) => imageCard.imageUrl);

    navigation.navigate('Vocabulary', {
      screen: 'VocabularyLesson',
      params: {
        lesson: {
          id: `chapter-vocab-mix-${displayLessonTitle}`,
          title: `${appCopy.vocabulary.mixedPracticeTitle}: ${chapterTitle}`,
          description: appCopy.vocabulary.mixedPracticeSubtitle.replace('{count}', String(vocabularyAppLinks.length)),
          imageUrl: sourceLessonImages[0] ?? '',
          flashcards: mixedWords,
          isVocabularyMix: true,
          sourceLessonCount: vocabularyAppLinks.length,
          sourceLessonImageCards,
          sourceLessonImages,
        },
        backLabel: commonCopy.backToChapters,
        backTarget: 'Lessons',
      },
    });
  };

  const handleViewModeChange = (mode: 'chapters' | 'resources') => {
    setViewMode(mode);
  };

  const toggleChapterLevel = (title: string) => {
    setOpenChapterLevels((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title); else next.add(title);
      return next;
    });
  };

  const toggleResourceLevel = (title: string) => {
    setOpenResourceLevels((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title); else next.add(title);
      return next;
    });
  };

  const collapseAll = () => {
    if (viewMode === 'chapters') setOpenChapterLevels(new Set());
    else setOpenResourceLevels(new Set());
  };

  const hasAnyOpen = viewMode === 'chapters' ? openChapterLevels.size > 0 : openResourceLevels.size > 0;

  const [scrollViewportHeight, setScrollViewportHeight] = useState(0);
  const [search, setSearch] = useState('');
  const query = normalizeSearchText(search.trim());
  const matches = (...texts: (string | undefined)[]) => texts.some((text) => !!text && normalizeSearchText(text).includes(query));
  const shownChapterCategories = effectiveChapterCategories
    .map((category, levelIndex) => {
      const indexed = category.lessons.map((lesson, index) => ({ lesson, index }));
      if (!query || matches(category.title, levelName(category.title))) return { category, levelIndex, shown: indexed };
      const shown = indexed.filter(({ lesson }) => {
        const override = chapterLinkOverrideMap.get(makeChapterLinkOverrideId(category.title, lesson.title));
        return matches(
          lesson.title,
          override?.displayTitle,
          override?.appLink?.lessonTitle,
          lesson.liveAppLink?.label,
          lesson.liveAppLink?.lessonTitle,
          ...(lesson.appLinks ?? []).flatMap((link) => [link.label, link.lessonTitle]),
        );
      });
      return { category, levelIndex, shown };
    })
    .filter((entry) => entry.shown.length > 0);
  const shownResourceCategories = resourceLinkCategories
    .map((category) => ({
      category,
      shown: !query || matches(category.title, levelName(category.title))
        ? category.resources
        : category.resources.filter((resource) => matches(resource.title, resource.description)),
    }))
    .filter((entry) => entry.shown.length > 0);
  const nothingFound = !!query && (viewMode === 'chapters' ? shownChapterCategories.length === 0 : shownResourceCategories.length === 0);
  const [scrollContentHeight, setScrollContentHeight] = useState(0);
  const [isNearScrollEnd, setIsNearScrollEnd] = useState(false);
  const canShowScrollHint = scrollContentHeight > scrollViewportHeight + 40 && !isNearScrollEnd;

  return (
    <DesktopTypographyProvider mode="scroll">
    <View style={{ flex: 1 }}>
    <ScrollView
      style={[
        styles.container,
        { backgroundColor: colors.background }
      ]}
      contentContainerStyle={{
        paddingTop: topContentInset,
        paddingBottom: 24,
      }}
      onLayout={(event) => setScrollViewportHeight(event.nativeEvent.layout.height)}
      onContentSizeChange={(_width, height) => setScrollContentHeight(height)}
      onScroll={(event) => {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
        setIsNearScrollEnd(distanceFromBottom < 40);
      }}
      scrollEventThrottle={32}
    >
      <View style={isDesktopWeb && [styles.desktopContentWrap, { maxWidth: desktopContentMaxWidth }]}>
      <BackButton label={commonCopy.backToHome} onPress={() => (navigation as any).navigate('Home')} />

      <View style={styles.headerRow}>
        <Text
          style={[
            styles.headerTitle,
            isHeaderTitleCompact && styles.headerTitleCompact,
            { color: colors.text },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {copy.header}
        </Text>
        {hasAnyOpen && (
          <TouchableOpacity
            onPress={collapseAll}
            style={[
              styles.collapseAllPill,
              isScaledLayout && {
                paddingHorizontal: Math.round(16 * desktopScale),
                paddingVertical: Math.round(9 * desktopScale),
              },
              { backgroundColor: colors.card },
              getSoftShadow(isDarkMode, 'soft', colors.shadow, colors.visualStyle === 'pixel'),
            ]}
            accessibilityRole="button"
            accessibilityLabel="Collapse all"
          >
            <Text style={[styles.collapseAllText, { color: colors.text }]} numberOfLines={1}>Collapse all</Text>
          </TouchableOpacity>
        )}
      </View>

      <View
        style={[
          styles.modeToggle,
          isScaledLayout && {
            marginBottom: Math.round(18 * desktopScale),
            marginHorizontal: Math.round(16 * desktopScale),
            padding: Math.round(5 * desktopScale),
            gap: Math.round(2 * desktopScale),
          },
          { backgroundColor: colors.card },
          getSoftShadow(isDarkMode, 'soft', colors.shadow, colors.visualStyle === 'pixel'),
        ]}
      >
        <TouchableOpacity
          style={[
            styles.modeOption,
            isScaledLayout && { minHeight: Math.round(44 * desktopScale) },
            viewMode === 'chapters' && { backgroundColor: colors.buttonBackground },
          ]}
          onPress={() => handleViewModeChange('chapters')}
          activeOpacity={0.86}
          accessibilityRole="button"
          accessibilityLabel={copy.showChapters}
          accessibilityState={{ selected: viewMode === 'chapters' }}
        >
          <Text
            style={[
              styles.modeOptionText,
              { color: viewMode === 'chapters' ? colors.buttonText : colors.text },
            ]}
          >
            {copy.chapters}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.modeOption,
            isScaledLayout && { minHeight: Math.round(44 * desktopScale) },
            viewMode === 'resources' && { backgroundColor: colors.buttonBackground },
          ]}
          onPress={() => handleViewModeChange('resources')}
          activeOpacity={0.86}
          accessibilityRole="button"
          accessibilityLabel={copy.showResources}
          accessibilityState={{ selected: viewMode === 'resources' }}
        >
          <Text
            style={[
              styles.modeOptionText,
              { color: viewMode === 'resources' ? colors.buttonText : colors.text },
            ]}
          >
            {copy.resources}
          </Text>
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.searchBar,
          isScaledLayout && { marginHorizontal: Math.round(16 * desktopScale), marginBottom: Math.round(16 * desktopScale) },
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <MaterialIcons name="search" size={22} color={colors.secondaryText} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={viewMode === 'chapters' ? 'Search chapters and lessons' : 'Search resources'}
          placeholderTextColor={colors.secondaryText}
          style={[styles.searchInput, { color: colors.text }]}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={viewMode === 'chapters' ? 'Search chapters and lessons' : 'Search resources'}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the search">
            <MaterialIcons name="close" size={20} color={colors.secondaryText} />
          </TouchableOpacity>
        ) : null}
      </View>

      {nothingFound ? (
        <Text style={[styles.noResults, { color: colors.secondaryText }]}>{`Nothing found for "${search.trim()}".`}</Text>
      ) : null}

      {viewMode === 'chapters' && shownChapterCategories.map(({ category, levelIndex, shown }) => {
        const isOpen = !!query || openChapterLevels.has(category.title);
        const levelColor = LEVEL_COLORS[levelIndex % LEVEL_COLORS.length];
        const levelHighlight = getLevelHighlight(category.lessons);

        return (
          <View
            key={category.title}
            style={[
              styles.categoryContainer,
              isScaledLayout && {
                marginBottom: Math.round(16 * desktopScale),
                marginHorizontal: Math.round(16 * desktopScale),
              },
              {
                backgroundColor: colors.card,
                borderWidth: 2.5,
                borderColor: '#FFFFFF',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.levelRow,
                isScaledLayout && {
                  paddingVertical: Math.round(16 * desktopScale),
                  paddingHorizontal: Math.round(18 * desktopScale),
                  gap: Math.round(12 * desktopScale),
                },
                { backgroundColor: levelColor },
              ]}
              onPress={() => toggleChapterLevel(category.title)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`${isOpen ? commonCopy.collapse : commonCopy.expand} ${levelName(category.title)} ${copy.chapterPlural}`}
              accessibilityState={{ expanded: isOpen }}
            >
              <Text style={styles.levelIcon}>{category.icon}</Text>
              {levelHighlight ? (
                <View style={styles.levelTitleBlock}>
                  <Text style={styles.levelTitle} numberOfLines={1}>{levelName(category.title)}</Text>
                  <LessonHighlightBadge kind={levelHighlight} variant="inline" style={styles.levelHighlightBadge} />
                </View>
              ) : (
                <Text style={styles.levelTitle} numberOfLines={1}>{levelName(category.title)}</Text>
              )}
              <View style={styles.levelCountPill}>
                <Text style={styles.levelCountText}>
                  {category.lessons.length} {category.lessons.length > 1 ? copy.chapterPlural : copy.chapterSingular}
                </Text>
              </View>
              <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={Math.round(22 * desktopScale)} color="white" />
            </TouchableOpacity>

            {isOpen && (
              <View
                style={[
                  styles.lessonsContainer,
                  isScaledLayout && { padding: Math.round(14 * desktopScale), gap: Math.round(10 * desktopScale) },
                ]}
              >
                {shown.map(({ lesson, index: lessonIndex }) => {
                  const chapterLinkOverride = chapterLinkOverrideMap.get(
                    makeChapterLinkOverrideId(category.title, lesson.title)
                  );
                  const chapterUrl = chapterLinkOverride?.url ?? lesson.url;
                  const displayLessonTitle = chapterLinkOverride?.displayTitle || lesson.title;
                  const chapter = parseChapterTitle(displayLessonTitle);
                  const overrideAppLink = chapterLinkOverride?.appLink
                    ? resolveChapterAppLink({
                        label: displayLessonTitle,
                        target: chapterLinkOverride.appLink.target,
                        lessonTitle: chapterLinkOverride.appLink.lessonTitle,
                        ...(chapterLinkOverride.appLink.lessonId ? { lessonId: chapterLinkOverride.appLink.lessonId } : {}),
                      }, linkOptions)
                    : null;
                  const directLiveAppLink = lesson.liveAppLink
                    ? resolveChapterAppLink(lesson.liveAppLink, linkOptions)
                    : null;
                  const primaryAppLink = overrideAppLink ?? directLiveAppLink;
                  const appLinks = (lesson.appLinks ?? [])
                    .filter((link) => link.target !== 'pronunciation')
                    .map((link) => resolveChapterAppLink(link, linkOptions))
                    .filter((link): link is ResolvedChapterAppLink => !!link);
                  const vocabularyAppLinks = appLinks.filter((link) => link.target === 'vocabulary');
                  const grammarAppLinks = appLinks.filter(
                    (link) => link.target === 'grammar' && link.lesson?.practiceType !== 'vocabulary'
                  );

                  const isLinksOnlyChapter = category.title === 'Irregular Verbs';

                  return (
                    <View
                      key={lesson.id ?? lessonIndex}
                      style={[
                        styles.chapterCard,
                        {
                          backgroundColor: isDarkMode ? colors.surface : '#FDFCFA',
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <View style={[styles.chapterCardHeaderRow, isNarrowScreen && styles.chapterCardHeaderRowNarrow]}>
                        <View style={[styles.chapterBadge, { backgroundColor: levelColor }]}>
                          <Text style={styles.chapterBadgePrefix} numberOfLines={1}>
                            {chapter.labelPrefix ? chapter.labelPrefix.toUpperCase() : copy.chapterFallback.toUpperCase()}
                          </Text>
                          <Text style={styles.chapterBadgeNumber}>
                            {chapter.labelNumber || lessonIndex + 1}
                          </Text>
                        </View>
                        <Text style={[styles.chapterCardTitle, { color: colors.text }]} numberOfLines={2}>
                          {chapter.title}
                        </Text>
                        {(!!primaryAppLink || !!chapterUrl.trim()) && (
                        <TouchableOpacity
                          style={[
                            styles.openChapterPill,
                            isNarrowScreen && styles.openChapterPillNarrow,
                            { backgroundColor: colors.card, borderColor: levelColor },
                          ]}
                          onPress={() => (primaryAppLink ? openAppLink(primaryAppLink) : openLink(chapterUrl))}
                          activeOpacity={0.82}
                          accessibilityRole="link"
                          accessibilityLabel={`Open ${displayLessonTitle}`}
                        >
                          <Text style={[styles.openChapterPillText, { color: colors.text }]} numberOfLines={1}>
                            {primaryAppLink ? 'Open chapter' : 'Open chapter ↗'}
                          </Text>
                        </TouchableOpacity>
                        )}
                      </View>

                      <View style={[styles.chapterDivider, { backgroundColor: colors.border }]} />

                      {isLinksOnlyChapter ? (
                        <View style={styles.chipRow}>
                          {appLinks.map((appLink) => (
                            <TouchableOpacity
                              key={appLink.label}
                              style={[
                                styles.chip,
                                { backgroundColor: FRESH_COLORS.grammarLavenderFill, borderColor: FRESH_COLORS.grammarLavenderBorder },
                              ]}
                              onPress={() => openAppLink(appLink)}
                              activeOpacity={0.84}
                              accessibilityRole="button"
                              accessibilityLabel={`${copy.practice} ${appLink.label}`}
                            >
                              <Text style={[styles.chipText, { color: FRESH_COLORS.grammarLavenderText }]} numberOfLines={1}>
                                {appLink.label}
                              </Text>
                              {!!getAppLinkHighlight(appLink) && (
                                <LessonHighlightBadge kind={getAppLinkHighlight(appLink)!} style={styles.chipHighlightBadge} />
                              )}
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : (
                      <View style={[styles.chapterColumns, isNarrowScreen && styles.chapterColumnsNarrow]}>
                        <View style={[styles.chapterColumn, isNarrowScreen && styles.chapterColumnNarrow]}>
                          <Text style={[styles.chapterColumnHeader, { color: colors.secondaryText }, isNarrowScreen && styles.chapterColumnHeaderNarrow]}>
                            📕 VOCABULARY
                          </Text>
                          {vocabularyAppLinks.length ? (
                            <View style={[styles.chipRow, isNarrowScreen && styles.chipRowNarrow]}>
                              {vocabularyAppLinks.map((appLink) => (
                                <TouchableOpacity
                                  key={appLink.label}
                                  style={[
                                    styles.chip,
                                    { backgroundColor: FRESH_COLORS.vocabCoralChipFill, borderColor: FRESH_COLORS.vocabCoralChipBorder },
                                  ]}
                                  onPress={() => openAppLink(appLink)}
                                  activeOpacity={0.84}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${copy.practice} ${appLink.label}`}
                                >
                                  <Text style={[styles.chipText, { color: FRESH_COLORS.vocabCoralChipText }]} numberOfLines={1}>
                                    {appLink.label}
                                  </Text>
                                  {!!getAppLinkHighlight(appLink) && (
                                    <LessonHighlightBadge kind={getAppLinkHighlight(appLink)!} style={styles.chipHighlightBadge} />
                                  )}
                                </TouchableOpacity>
                              ))}
                              {vocabularyAppLinks.length >= 2 && (
                                <TouchableOpacity
                                  style={[styles.mixChip, { backgroundColor: FRESH_COLORS.vocabCoralSolid }]}
                                  onPress={() => openMixedVocabularyPractice(displayLessonTitle, chapter.title, vocabularyAppLinks)}
                                  activeOpacity={0.86}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${copy.practice} Mix`}
                                >
                                  <Text style={styles.mixChipText}>🎲 Mix</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          ) : (
                            <Text style={[styles.emptyColumnText, { color: colors.secondaryText }]}>
                              No vocabulary lesson in this chapter
                            </Text>
                          )}
                        </View>

                        <View
                          style={[
                            isNarrowScreen ? styles.chapterColumnHorizontalDivider : styles.chapterColumnVerticalDivider,
                            { backgroundColor: colors.border },
                          ]}
                        />

                        <View style={[styles.chapterColumn, isNarrowScreen && styles.chapterColumnNarrow]}>
                          <Text style={[styles.chapterColumnHeader, { color: colors.secondaryText }, isNarrowScreen && styles.chapterColumnHeaderNarrow]}>
                            ✏️ GRAMMAR
                          </Text>
                          {grammarAppLinks.length ? (
                            <View style={[styles.chipRow, isNarrowScreen && styles.chipRowNarrow]}>
                              {grammarAppLinks.map((appLink) => (
                                <TouchableOpacity
                                  key={appLink.label}
                                  style={[
                                    styles.chip,
                                    { backgroundColor: FRESH_COLORS.grammarLavenderFill, borderColor: FRESH_COLORS.grammarLavenderBorder },
                                  ]}
                                  onPress={() => openAppLink(appLink)}
                                  activeOpacity={0.84}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${copy.practice} ${appLink.label}`}
                                >
                                  <Text style={[styles.chipText, { color: FRESH_COLORS.grammarLavenderText }]} numberOfLines={1}>
                                    {appLink.label}
                                  </Text>
                                  {!!getAppLinkHighlight(appLink) && (
                                    <LessonHighlightBadge kind={getAppLinkHighlight(appLink)!} style={styles.chipHighlightBadge} />
                                  )}
                                </TouchableOpacity>
                              ))}
                              {grammarAppLinks.length >= 2 && (
                                <TouchableOpacity
                                  style={[styles.mixChip, { backgroundColor: FRESH_COLORS.primaryBlue }]}
                                  onPress={() => openMixedGrammarPractice(displayLessonTitle, chapter.title, grammarAppLinks)}
                                  activeOpacity={0.86}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${copy.practice} ${copy.mixedGrammarPractice}`}
                                >
                                  <Text style={styles.mixChipText}>🎲 Mix</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          ) : (
                            <Text style={[styles.emptyColumnText, { color: colors.secondaryText }]}>
                              No grammar lesson in this chapter
                            </Text>
                          )}
                        </View>
                      </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}

      {viewMode === 'resources' && shownResourceCategories.map(({ category, shown }) => {
        const isOpen = !!query || openResourceLevels.has(category.title);

        return (
          <View
            key={category.title}
            style={[
              styles.categoryContainer,
              isScaledLayout && {
                marginBottom: Math.round(16 * desktopScale),
                marginHorizontal: Math.round(16 * desktopScale),
              },
              {
                backgroundColor: colors.card,
                borderWidth: 2.5,
                borderColor: '#FFFFFF',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.levelRow,
                isScaledLayout && {
                  paddingVertical: Math.round(16 * desktopScale),
                  paddingHorizontal: Math.round(18 * desktopScale),
                  gap: Math.round(12 * desktopScale),
                },
                { backgroundColor: category.color },
              ]}
              onPress={() => toggleResourceLevel(category.title)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`${isOpen ? commonCopy.collapse : commonCopy.expand} ${levelName(category.title)} ${copy.resources}`}
              accessibilityState={{ expanded: isOpen }}
            >
              <Text style={styles.levelIcon}>{category.icon}</Text>
              <Text style={styles.levelTitle} numberOfLines={1}>{levelName(category.title)}</Text>
              <View style={styles.levelCountPill}>
                <Text style={styles.levelCountText}>
                  {category.resources.length} {category.resources.length > 1 ? copy.linkPlural : copy.linkSingular}
                </Text>
              </View>
              <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={Math.round(22 * desktopScale)} color="white" />
            </TouchableOpacity>

            {isOpen && (
              <View
                style={[
                  styles.lessonsContainer,
                  isScaledLayout && { padding: Math.round(14 * desktopScale), gap: Math.round(10 * desktopScale) },
                ]}
              >
                {shown.map((resource, resourceIndex) => (
                  <TouchableOpacity
                    key={resource.title}
                    style={[
                      styles.resourceItem,
                      { backgroundColor: isDarkMode ? colors.surface : '#FDFCFA', borderColor: colors.border },
                    ]}
                    activeOpacity={0.82}
                    onPress={() => openLink(resource.url)}
                    accessibilityRole="link"
                    accessibilityLabel={`Open ${resource.title}`}
                  >
                    <View style={[styles.resourceNumberBadge, { backgroundColor: category.color }]}>
                      <Text style={styles.resourceNumberText}>{resourceIndex + 1}</Text>
                    </View>
                    <View style={styles.resourceTextBlock}>
                      <Text style={[styles.resourceTitle, { color: colors.text }]}>{resource.title}</Text>
                      <Text style={[styles.resourceDescription, { color: colors.secondaryText }]}>{resource.description}</Text>
                    </View>
                    <MaterialIcons name="open-in-new" size={Math.round(18 * desktopScale)} color={colors.secondaryText} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        );
      })}
      </View>
    </ScrollView>
    {canShowScrollHint && (
      <View style={[styles.scrollHintWrap, { pointerEvents: 'none' }]}>
        <View style={[styles.scrollHintBubble, { backgroundColor: colors.card }]}>
          <MaterialIcons name="keyboard-arrow-down" size={Math.round(20 * desktopScale)} color={colors.secondaryText} />
        </View>
      </View>
    )}
    </View>
    </DesktopTypographyProvider>
  );
}

const styles = StyleSheet.create({
  chipHighlightBadge: { top: -10, right: -6 },
  levelTitleBlock: { flex: 1, minWidth: 0 },
  levelHighlightBadge: { alignSelf: 'flex-start', marginTop: 4 },
  container: {
    flex: 1,
  },
  scrollHintWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 14,
    alignItems: 'center',
  },
  scrollHintBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopContentWrap: {
    width: '100%',
    maxWidth: 1680,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  headerTitle: {
    flex: 1,
    fontSize: 32,
    fontWeight: 'bold',
    minWidth: 0,
  },
  headerTitleCompact: {
    fontSize: 26,
  },
  collapseAllPill: {
    flexShrink: 0,
    borderRadius: uiRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  collapseAllText: {
    fontSize: 13,
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: uiRadii.pill,
    paddingHorizontal: 14,
    minHeight: 46,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 10,
  },
  noResults: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    marginHorizontal: 16,
    marginBottom: 16,
  },
  modeToggle: {
    borderRadius: uiRadii.pill,
    flexDirection: 'row',
    marginBottom: 18,
    marginHorizontal: 16,
    padding: 5,
    gap: 2,
  },
  modeOption: {
    alignItems: 'center',
    borderRadius: uiRadii.pill,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  modeOptionText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  categoryContainer: {
    marginBottom: 16,
    marginHorizontal: 16,
    borderRadius: uiRadii.card,
    overflow: 'hidden',
  },
  lessonsContainer: {
    padding: 14,
    gap: 10,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    gap: 12,
  },
  levelIcon: {
    fontSize: 20,
  },
  levelTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: 'white',
  },
  levelCountPill: {
    borderRadius: uiRadii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  levelCountText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '700',
  },
  chapterCard: {
    borderWidth: 2,
    borderRadius: uiRadii.card,
    padding: 14,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  chapterCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  chapterCardHeaderRowNarrow: {
    flexWrap: 'wrap',
    rowGap: 10,
  },
  chapterBadge: {
    minWidth: 64,
    borderRadius: uiRadii.chapterBadge,
    paddingHorizontal: 11,
    paddingVertical: 7,
    alignItems: 'center',
  },
  chapterBadgePrefix: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  chapterBadgeNumber: {
    color: 'white',
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 22,
  },
  chapterCardTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    minWidth: 0,
  },
  openChapterPill: {
    borderRadius: uiRadii.pill,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  openChapterPillNarrow: {
    width: '100%',
    alignItems: 'center',
  },
  openChapterPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  chapterDivider: {
    height: 1,
    marginVertical: 12,
  },
  chapterColumns: {
    flexDirection: 'row',
    gap: 18,
  },
  chapterColumnsNarrow: {
    flexDirection: 'column',
    gap: 14,
  },
  chapterColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  chapterColumnNarrow: {
    flex: undefined,
    width: '100%',
    alignItems: 'flex-start',
  },
  chapterColumnVerticalDivider: {
    width: 1,
  },
  chapterColumnHorizontalDivider: {
    width: '100%',
    height: 1,
  },
  chapterColumnHeader: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 9,
    textAlign: 'center',
  },
  chapterColumnHeaderNarrow: {
    textAlign: 'left',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  chipRowNarrow: {
    justifyContent: 'flex-start',
  },
  chip: {
    borderRadius: uiRadii.pill,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  mixChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: uiRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 4,
  },
  mixChipText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyColumnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  resourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: uiRadii.card,
    borderWidth: 2,
  },
  resourceNumberBadge: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  resourceNumberText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  resourceTextBlock: {
    flex: 1,
    marginRight: 12,
  },
  resourceTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  resourceDescription: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    marginTop: 4,
  },
});
