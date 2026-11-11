import { bundledCustomVocabularyLessons } from '../../content/lessons/bundledCustomLessons';
import { vocabularyCategories } from '../../content/lessons/vocabularyRegistry';
import { applyVocabularyEditsToList } from '../lessons/builtInEdits';
import { emptyBuiltInEdits } from '../lessons/builtInEditsSchema';
import { getBuiltInEdits } from '../lessons/builtInEditsStorage';
import { getCustomVocabularyLessons } from '../lessons/customLessonStorage';
import { filterCategoriesByLibrary, filterLessonsByLibrary } from '../packs/packLibrary';
import { getActiveLibraryVocabIds } from '../packs/packStorage';
import {
  getLearnedFlashcardKeysByLesson,
  getLearnedFlashcardRecencyByActivityKey,
  normalizeFlashcardLessonKey,
} from './flashcardProgressStorage';
import { shuffleArray } from './vocabularyUtils';
import type { Word } from '../../types/VocabularyTypes';


export const getLessonProgressKey = (lesson: any) =>
  normalizeFlashcardLessonKey(String(lesson?.id || lesson?.title || 'lesson'));

export const vocabularyWordKey = (word: Word) => `${word.english.trim().toLowerCase()}|${word.french.trim().toLowerCase()}`;

// The text a card shows, compared loosely: case, extra spaces and a final full stop don't count.
const cardText = (text: unknown) =>
  String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');

/**
 * Keeps the first of any words that would show the same English card or the same French card.
 * Two lessons can share a word with a slightly different translation ("pretty" = "joli" in one,
 * "jolie" in another); without this a mix showed two "pretty" cards in matching, and matching
 * the wrong one counted as a mistake.
 */
export const dedupeWordsByCardText = <T extends Word>(words: T[]): T[] => {
  const seenEnglish = new Set<string>();
  const seenFrench = new Set<string>();
  return words.filter((word) => {
    const english = cardText(word?.english);
    const french = cardText(word?.french);
    if ((english && seenEnglish.has(english)) || (french && seenFrench.has(french))) return false;
    if (english) seenEnglish.add(english);
    if (french) seenFrench.add(french);
    return true;
  });
};

export const getLessonWords = (lesson: any): Word[] => {
  if (!lesson?.flashcards) return [];

  const words = Array.isArray(lesson.flashcards[0]?.words)
    ? lesson.flashcards.flatMap((group: any) => group.words ?? [])
    : lesson.flashcards;

  return words
    .map((word: any) => ({
      english: String(word?.english ?? '').trim(),
      french: String(word?.french ?? '').trim(),
    }))
    .filter((word: Word) => word.english && word.french);
};




export const MAX_VOCAB_RUSH_WORDS = 30;


// Every vocabulary lesson a student can have learned words in: bundled, teacher-added, built-in.
export const getAllVocabularyLessons = async (): Promise<any[]> => {
  const customLessons = await getCustomVocabularyLessons().catch(() => []);
  const libraryIds = await getActiveLibraryVocabIds().catch(() => null);
  const edits = await getBuiltInEdits().catch(() => emptyBuiltInEdits());
  return [
    ...filterLessonsByLibrary(bundledCustomVocabularyLessons, libraryIds),
    ...customLessons,
    ...applyVocabularyEditsToList(
      filterCategoriesByLibrary(vocabularyCategories, libraryIds).flatMap((category) => category.lessons),
      edits.vocabulary
    ),
  ];
};

export const getKnownVocabularyWords = async (limit = MAX_VOCAB_RUSH_WORDS): Promise<Word[]> => {
  const allLessons = await getAllVocabularyLessons();

  const [learnedByLesson, recencyByActivityKey] = await Promise.all([
    getLearnedFlashcardKeysByLesson(),
    getLearnedFlashcardRecencyByActivityKey(),
  ]);
  const seenWords = new Set<string>();
  const knownWords: { word: Word; recencyDate: string }[] = [];

  allLessons.forEach((lesson) => {
    const lessonKey = getLessonProgressKey(lesson);
    const learnedKeys = learnedByLesson.get(lessonKey);
    if (!learnedKeys?.size) return;

    getLessonWords(lesson).forEach((word) => {
      const wordKey = vocabularyWordKey(word);
      if (!learnedKeys.has(wordKey) || seenWords.has(wordKey)) return;

      seenWords.add(wordKey);


      const recencyDate = recencyByActivityKey.get(`${lessonKey}:${wordKey}`) ?? '';
      knownWords.push({ word, recencyDate });
    });
  });

  if (knownWords.length <= limit) {
    return shuffleArray(knownWords.map((entry) => entry.word));
  }






  const sortedByRecency = [...knownWords].sort((a, b) =>
    b.recencyDate > a.recencyDate ? 1 : b.recencyDate < a.recencyDate ? -1 : 0
  );
  const recentPoolSize = Math.max(limit, Math.ceil(sortedByRecency.length * 0.5));
  const recentPool = shuffleArray(sortedByRecency.slice(0, recentPoolSize));
  const olderPool = shuffleArray(sortedByRecency.slice(recentPoolSize));

  const recentCount = Math.min(recentPool.length, Math.ceil(limit * 0.7));
  const olderCount = Math.min(olderPool.length, limit - recentCount);
  const selected = [...recentPool.slice(0, recentCount), ...olderPool.slice(0, olderCount)];

  if (selected.length < limit) {
    const leftover = [...recentPool.slice(recentCount), ...olderPool.slice(olderCount)];
    selected.push(...leftover.slice(0, limit - selected.length));
  }

  return shuffleArray(selected.map((entry) => entry.word)).slice(0, limit);
};
