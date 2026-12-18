import { useMemo } from 'react';
import { useBuiltInEdits } from '../lessons/useBuiltInEdits';
import { applyChapterEdits, applyVocabularyEdits, editedVocabularyLessons } from '../lessons/builtInEdits';
import { mergeCustomChapters } from '../lessons/chapterContent';
import { combineChapters, promotedChapters } from '../lessons/promotedChapters';
import { makeChapterLinkOverrideId, normalizeChapterLinkOverrides } from '../lessons/chapterLinkStorage';
import { useGrammarCatalog } from '../grammar/useGrammarCatalog';
import { lessonCategories as chapterCategories } from '../../content/lessons/chapterData';
import { resolveChapterAppLink } from '../../content/lessons/appLessonRegistry';
import { vocabularyCategories, vocabularyLessons as bundledVocabularyLessons } from '../../content/lessons/vocabularyRegistry';
import type { ChapterAppLinkDefinition } from '../../content/lessons/lessonTypes';
import {
  cupsFrom,
  grammarSubgroupThemes,
  vocabularyTopicThemes,
  wordListThemes,
  yearThemes,
  type BattleCup,
  type BattleThemeGrammarLesson,
} from './battleThemes';

const bundledChapterLinks = normalizeChapterLinkOverrides(require('../../content/lessons/customChapterLinks.json'));

type YearLink = Parameters<typeof yearThemes>[1][number];

export function useBattleCups(): BattleCup[] {
  const { edits } = useBuiltInEdits();
  const grammarCatalog = useGrammarCatalog();

  return useMemo(() => {
    const linkOptions = {
      vocabularyLessons: editedVocabularyLessons(bundledVocabularyLessons, edits.vocabulary),
      grammarLessons: grammarCatalog.lessons,
    };
    const linkOverrides = new Map(bundledChapterLinks.map((link) => [link.id, link] as const));
    const years = mergeCustomChapters(applyChapterEdits(chapterCategories, edits.chapters), combineChapters(promotedChapters, []))
      .flatMap((year) => {
        const seen = new Set<unknown>();
        const links: YearLink[] = [];
        year.lessons.forEach((chapter) => {
          const override = linkOverrides.get(makeChapterLinkOverrideId(year.title, chapter.title))?.appLink;
          const definitions: ChapterAppLinkDefinition[] = [
            ...(chapter.appLinks ?? []),
            ...(chapter.liveAppLink ? [chapter.liveAppLink] : []),
            ...(override ? [{ label: chapter.title, ...override } as ChapterAppLinkDefinition] : []),
          ];
          definitions.forEach((definition) => {
            if (definition.target !== 'vocabulary' && definition.target !== 'grammar') return;
            const resolved = resolveChapterAppLink(definition, linkOptions);
            if (!resolved || seen.has(resolved.lesson)) return;
            seen.add(resolved.lesson);
            links.push(resolved.target === 'grammar'
              ? { target: 'grammar', lesson: resolved.lesson as BattleThemeGrammarLesson }
              : { target: 'vocabulary', lesson: resolved.lesson });
          });
        });
        return cupsFrom('year', year.title, yearThemes(year.title, links));
      });

    const vocabulary = applyVocabularyEdits(vocabularyCategories, edits.vocabulary).flatMap((group: { title: string; lessons: unknown[] }) =>
      cupsFrom('vocabulary', group.title, vocabularyTopicThemes([group]))
    );

    const grammar = grammarCatalog.categories.flatMap((stage: { title: string; subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }) =>
      cupsFrom('grammar', stage.title.replace(/^[^\p{L}\p{N}]+/u, '').trim() || stage.title, grammarSubgroupThemes([stage]))
    );

    const wordLists = grammarCatalog.categories.flatMap((stage: { subcategories: { title: string; lessons: BattleThemeGrammarLesson[] }[] }) =>
      stage.subcategories.flatMap((subgroup) => {
        const themes = wordListThemes(subgroup.title, subgroup.lessons);
        return themes.length >= 2 ? cupsFrom('grammar', subgroup.title, themes) : [];
      })
    );

    return [...years, ...vocabulary, ...grammar, ...wordLists];
  }, [edits.chapters, edits.vocabulary, grammarCatalog.categories, grammarCatalog.lessons]);
}
