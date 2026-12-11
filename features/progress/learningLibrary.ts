import { getGrammarCatalog } from '../grammar/customGrammarStorage';
import {
  getGrammarLessonProgressCounts,
  getGrammarLessonProgressKey,
  getGrammarProgressSummary,
} from '../grammar/grammarProgressStorage';
import {
  getLearnedFlashcardKeysByLesson,
  getLearnedFlashcardRecencyByActivityKey,
} from '../vocabulary/flashcardProgressStorage';
import {
  getAllVocabularyLessons,
  getLessonProgressKey,
  getLessonWords,
  vocabularyWordKey,
} from '../vocabulary/knownWords';
import { getLessonThumbnailSource } from '../vocabulary/vocabularyUtils';
import { getMasteredReviewWordCount, getReviewWords, getTodayKey, type ReviewWord } from '../vocabulary/reviewWordsStorage';
import type { Word } from '../../types/VocabularyTypes';
import { getSheetThumbnailUri } from '../shared/lessonSheetThumbnail';

// Everything the My dictionary screen shows: what a student has learnt, lesson by lesson, and
// what is waiting for review. Read-only; it only gathers what other stores already keep.

export type LearnedWordGroup = {
  lessonTitle: string;
  words: Word[];
  // How many words the lesson has in all, for "3 of 20".
  lessonWordCount: number;
  // Bundled image (number) or { uri }, the same picture the lesson card shows.
  thumbnail?: number | { uri: string };
};

export type PractisedGrammarLesson = {
  title: string;
  answers: number;
};

// Words saved in the last RECENT_DAYS days, newest first.
export const RECENT_DAYS = 7;
export const MAX_RECENT_WORDS = 12;

export type LearningLibrary = {
  recentWords: Word[];
  learnedGroups: LearnedWordGroup[];
  learnedWordCount: number;
  // Distinct words across every vocabulary lesson, for "x of y" progress.
  totalWordCount: number;
  grammarLessons: PractisedGrammarLesson[];
  grammarAnswerCount: number;
  reviewWords: ReviewWord[];
  dueReviewCount: number;
  masteredReviewCount: number;
};

const OTHER_PRACTICE_TITLE = 'Other practice';

const byTitle = (a: { lessonTitle?: string; title?: string }, b: { lessonTitle?: string; title?: string }) =>
  String(a.lessonTitle ?? a.title).localeCompare(String(b.lessonTitle ?? b.title));

const getLearnedWordGroups = async (): Promise<{ groups: LearnedWordGroup[]; totalWordCount: number; recentWords: Word[] }> => {
  const [lessons, learnedByLesson, recencyByActivityKey] = await Promise.all([
    getAllVocabularyLessons(),
    getLearnedFlashcardKeysByLesson(),
    getLearnedFlashcardRecencyByActivityKey(),
  ]);

  // The first lesson each word appears in, so a word marked learnt during mixed practice
  // (saved under the mix, not its lesson) still lands under the lesson it comes from.
  const homeByWordKey = new Map<string, { word: Word; lessonTitle: string }>();
  const lessonTitleByKey = new Map<string, string>();
  const lessonInfoByTitle = new Map<string, { lessonWordCount: number; thumbnail?: number | { uri: string } }>();
  lessons.forEach((lesson) => {
    const title = String(lesson?.title ?? '').trim();
    if (!title) return;
    lessonTitleByKey.set(getLessonProgressKey(lesson), title);
    if (!lessonInfoByTitle.has(title)) {
      const own = lesson.imageUrl ?? lesson.image;
      lessonInfoByTitle.set(title, {
        lessonWordCount: getLessonWords(lesson).length,
        thumbnail: getLessonThumbnailSource(lesson) ?? (typeof own === 'string' && own ? { uri: getSheetThumbnailUri(own) } : undefined),
      });
    }
    getLessonWords(lesson).forEach((word) => {
      const key = vocabularyWordKey(word);
      if (!homeByWordKey.has(key)) homeByWordKey.set(key, { word, lessonTitle: title });
    });
  });

  const groups = new Map<string, Map<string, Word>>();
  const addWord = (lessonTitle: string, key: string, word: Word) => {
    const group = groups.get(lessonTitle) ?? new Map<string, Word>();
    group.set(key, word);
    groups.set(lessonTitle, group);
  };
  const placed = new Set<string>();
  const recentCutoff = new Date();
  recentCutoff.setDate(recentCutoff.getDate() - RECENT_DAYS);
  const cutoffKey = `${recentCutoff.getFullYear()}-${String(recentCutoff.getMonth() + 1).padStart(2, '0')}-${String(recentCutoff.getDate()).padStart(2, '0')}`;
  const recent: Array<{ word: Word; date: string }> = [];

  learnedByLesson.forEach((wordKeys, lessonKey) => {
    const lessonTitle = lessonTitleByKey.get(lessonKey);
    wordKeys.forEach((key) => {
      if (placed.has(key)) return;
      placed.add(key);

      const home = homeByWordKey.get(key);
      const learntOn = recencyByActivityKey.get(`${lessonKey}:${key}`);
      if (home) {
        addWord(lessonTitle ?? home.lessonTitle, key, home.word);
        if (learntOn && learntOn >= cutoffKey) recent.push({ word: home.word, date: learntOn });
        return;
      }

      // A word from a lesson that no longer exists: show it as it was saved.
      const [english = '', french = ''] = key.split('|');
      if (english && french) addWord(lessonTitle ?? OTHER_PRACTICE_TITLE, key, { english, french });
    });
  });

  const sortedGroups = [...groups.entries()]
    .map(([lessonTitle, words]) => ({
      lessonTitle,
      words: [...words.values()].sort((a, b) => a.english.localeCompare(b.english)),
      lessonWordCount: lessonInfoByTitle.get(lessonTitle)?.lessonWordCount ?? words.size,
      thumbnail: lessonInfoByTitle.get(lessonTitle)?.thumbnail,
    }))
    .sort(byTitle);

  const recentWords = recent
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_RECENT_WORDS)
    .map((entry) => entry.word);

  return { groups: sortedGroups, totalWordCount: homeByWordKey.size, recentWords };
};

const getPractisedGrammarLessons = async (): Promise<PractisedGrammarLesson[]> => {
  const keyed = (await getGrammarCatalog()).lessons
    .filter((lesson) => lesson?.title)
    .map((lesson) => ({ title: String(lesson.title), key: getGrammarLessonProgressKey(lesson) }));
  const counts = await getGrammarLessonProgressCounts(keyed.map((lesson) => lesson.key));

  const practised = new Map<string, PractisedGrammarLesson>();
  keyed.forEach(({ title, key }) => {
    const answers = counts[key] ?? 0;
    // The same lesson can be listed under more than one level; show it once.
    if (answers > 0 && !practised.has(key)) practised.set(key, { title, answers });
  });
  return [...practised.values()].sort(byTitle);
};

export const getLearningLibrary = async (): Promise<LearningLibrary> => {
  const [learned, practisedGrammar, grammarSummary, reviewWords, masteredReviewCount] = await Promise.all([
    getLearnedWordGroups(),
    getPractisedGrammarLessons(),
    getGrammarProgressSummary(),
    getReviewWords(),
    getMasteredReviewWordCount(),
  ]);
  const today = getTodayKey();
  const learnedGroups = learned.groups;

  return {
    recentWords: learned.recentWords,
    learnedGroups,
    learnedWordCount: learnedGroups.reduce((total, group) => total + group.words.length, 0),
    totalWordCount: learned.totalWordCount,
    grammarLessons: practisedGrammar,
    grammarAnswerCount: grammarSummary.totalCorrectAnswers,
    reviewWords,
    dueReviewCount: reviewWords.filter((word) => word.dueOn <= today).length,
    masteredReviewCount,
  };
};
