import { GRAMMAR_LEVELS, createMixedGrammarLesson, prepareCustomGrammarLesson } from '../../content/lessons/grammarRegistry';
import type { GrammarTextAccent, GrammarTextCard } from '../../types/lessonTypes';
import { isFillExercise, isQuizExercise, normalizeAnswer, tokenizeTranslateAnswer } from './grammarExercises/GrammarExerciseUtils';

// A grammar lesson written in Studio (no code). The same limits are applied by the class-packs edge
// function when it is published, so keep the two in step.
export const GRAMMAR_LIMITS = {
  title: 120,
  description: 300,
  topic: 60,
  url: 500,
  cards: 20,
  text: 600,
  columns: 4,
  rows: 20,
  cells: 4,
  examples: 20,
  exercises: 80,
  options: 8,
  words: 40,
  lessons: 200,
} as const;

const ACCENTS: GrammarTextAccent[] = ['blue', 'coral', 'amber', 'teal', 'green'];
export const DEFAULT_GRAMMAR_TOPIC = 'My lessons';

export type CustomGrammarExercise = {
  question: string;
  answer: string | boolean;
  options?: string[];
  type?: 'fill' | 'translate' | 'reorder';
  prompt?: string;
  wordBank?: string[];
  // Reorder: the blocks of the sentence, in the right order.
  words?: string[];
};

export type CustomGrammarLesson = {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  // One of GRAMMAR_LEVELS, and the topic (subcategory) it is listed under; a new topic name creates one.
  level: string;
  topic: string;
  // Also practise by putting the words of each translate answer in order (derived, nothing to write).
  reorder: boolean;
  cards: GrammarTextCard[];
  // Quiz (true/false or multiple choice) and fill-the-gap exercises.
  exercises: CustomGrammarExercise[];
  // Sentences written as blocks (Subject, Verb, ...) to put in order.
  reorderExercises: CustomGrammarExercise[];
  // Do not offer Fill, although the lesson has gap sentences (a multiple-choice question with a gap is also a fill).
  hideFill?: boolean;
  // French sentence to build in English.
  translateExercises: CustomGrammarExercise[];
  isCustom: true;
  createdAt: string;
  updatedAt: string;
};

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const httpsUrl = (value: unknown) => {
  const url = text(value, GRAMMAR_LIMITS.url);
  return /^https:\/\//i.test(url) ? url : '';
};

const sameAnswer = (a: string, b: string) => normalizeAnswer(a) === normalizeAnswer(b);

// Every word of the answer has to be in the word bank, as often as it is in the answer.
export const wordBankCoversAnswer = (answer: string, wordBank: string[]) => {
  const available = new Map<string, number>();
  wordBank.forEach((word) => {
    const key = normalizeAnswer(word);
    available.set(key, (available.get(key) ?? 0) + 1);
  });
  return tokenizeTranslateAnswer(answer).every((token) => {
    const key = normalizeAnswer(token);
    const left = available.get(key) ?? 0;
    if (left <= 0) return false;
    available.set(key, left - 1);
    return true;
  });
};

const normalizeQuizExercise = (value: any): CustomGrammarExercise | null => {
  const question = text(value?.question, GRAMMAR_LIMITS.text);
  if (!question) return null;

  if (typeof value.answer === 'boolean') return { question, answer: value.answer };

  const answer = text(value?.answer, GRAMMAR_LIMITS.text);
  if (!answer) return null;

  const options = Array.isArray(value.options)
    ? value.options.map((option: unknown) => text(option, GRAMMAR_LIMITS.text)).filter(Boolean)
    : [];
  const unique = options.filter((option: string, index: number) => options.indexOf(option) === index).slice(0, GRAMMAR_LIMITS.options);

  if (unique.length >= 2) {
    // A multiple-choice question has to offer its own answer.
    return unique.some((option: string) => sameAnswer(option, answer)) ? { question, answer, options: unique } : null;
  }
  // No choices: it can only be a fill-the-gap sentence, typed in.
  return question.includes('___') ? { question, answer, type: 'fill' } : null;
};

const normalizeTranslateExercise = (value: any): CustomGrammarExercise | null => {
  const prompt = text(value?.prompt, GRAMMAR_LIMITS.text);
  const answer = text(value?.answer, GRAMMAR_LIMITS.text);
  if (!prompt || !answer) return null;

  const wordBank = Array.isArray(value.wordBank)
    ? value.wordBank.map((word: unknown) => text(word, 80)).filter(Boolean).slice(0, GRAMMAR_LIMITS.words)
    : [];

  return {
    type: 'translate',
    question: 'Translate into English.',
    prompt,
    answer,
    // Without a word bank the app builds one from the answer. A bank that misses a word would make the
    // exercise impossible, so it is ignored.
    ...(wordBank.length && wordBankCoversAnswer(answer, wordBank) ? { wordBank } : {}),
  };
};

// A table row is one line of text, or a few parts shown side by side (["Like", "Do"]).
const normalizeRow = (raw: unknown): string | string[] => {
  if (!Array.isArray(raw)) return text(raw, GRAMMAR_LIMITS.text);
  const cells = raw.map((cell) => text(cell, GRAMMAR_LIMITS.text)).filter(Boolean).slice(0, GRAMMAR_LIMITS.cells);
  return cells.length > 1 ? cells : cells[0] ?? '';
};

export const REORDER_QUESTION = 'Put the words in order.';

// The blocks written out as the sentence they make: a block like 's belongs to the one before it.
export const joinReorderWords = (words: string[]) => words.join(' ').replace(/ +('s)(?=[\s.,!?;:]|$)/gi, '$1');

// The answer is always the blocks in order, so the two can never disagree.
const normalizeReorderExercise = (value: any): CustomGrammarExercise | null => {
  const words = (Array.isArray(value?.words) ? value.words : [])
    .map((word: unknown) => text(word, 80))
    .filter(Boolean)
    .slice(0, GRAMMAR_LIMITS.words);
  if (words.length < 2) return null;

  return { type: 'reorder', question: REORDER_QUESTION, words, answer: joinReorderWords(words) };
};

const normalizeCard = (value: any): GrammarTextCard | null => {
  if (!value || typeof value !== 'object') return null;

  const accent = (raw: unknown): GrammarTextAccent => (ACCENTS.includes(raw as GrammarTextAccent) ? (raw as GrammarTextAccent) : 'blue');
  const card: GrammarTextCard = {};
  const eyebrow = text(value.eyebrow, GRAMMAR_LIMITS.text);
  const paragraph = text(value.paragraph, GRAMMAR_LIMITS.text);
  const tip = text(value.tip, GRAMMAR_LIMITS.text);
  if (eyebrow) card.eyebrow = eyebrow;
  if (paragraph) card.paragraph = paragraph;
  if (tip) card.tip = tip;

  const columns = (Array.isArray(value.columns) ? value.columns : [])
    .slice(0, GRAMMAR_LIMITS.columns)
    .map((column: any) => ({
      label: text(column?.label, GRAMMAR_LIMITS.text),
      accent: accent(column?.accent),
      rows: (Array.isArray(column?.rows) ? column.rows : [])
        .map(normalizeRow)
        .filter((row: string | string[]) => row.length > 0)
        .slice(0, GRAMMAR_LIMITS.rows),
    }))
    .filter((column: { rows: unknown[] }) => column.rows.length > 0);
  if (columns.length) card.columns = columns;

  const examples = (Array.isArray(value.examples) ? value.examples : [])
    .slice(0, GRAMMAR_LIMITS.examples)
    .map((example: any) => ({
      en: text(example?.en, GRAMMAR_LIMITS.text),
      fr: text(example?.fr, GRAMMAR_LIMITS.text),
      ...(example?.correct === false ? { correct: false } : {}),
    }))
    .filter((example: { en: string }) => example.en);
  if (examples.length) card.examples = examples;

  const subsections = (Array.isArray(value.subsections) ? value.subsections : [])
    .slice(0, GRAMMAR_LIMITS.columns)
    .map((section: any) => ({
      text: text(section?.text, GRAMMAR_LIMITS.text),
      accent: accent(section?.accent),
      rows: (Array.isArray(section?.rows) ? section.rows : [])
        .map((row: unknown) => text(row, GRAMMAR_LIMITS.text))
        .filter(Boolean)
        .slice(0, GRAMMAR_LIMITS.rows),
    }))
    .filter((section: { text: string }) => section.text);
  if (subsections.length) card.subsections = subsections;

  return Object.keys(card).length ? card : null;
};

// Reads a stored lesson, dropping anything that could not be played. Returns null when nothing is left.
export const normalizeCustomGrammarLesson = (value: any): CustomGrammarLesson | null => {
  if (!value || typeof value !== 'object') return null;

  const id = text(value.id, 64);
  const title = text(value.title, GRAMMAR_LIMITS.title);
  if (!id || !title) return null;

  const cards = (Array.isArray(value.cards) ? value.cards : Array.isArray(value.textContent?.cards) ? value.textContent.cards : [])
    .slice(0, GRAMMAR_LIMITS.cards)
    .map(normalizeCard)
    .filter((card: GrammarTextCard | null): card is GrammarTextCard => !!card);
  const exercises = (Array.isArray(value.exercises) ? value.exercises : [])
    .slice(0, GRAMMAR_LIMITS.exercises)
    .map(normalizeQuizExercise)
    .filter((exercise: CustomGrammarExercise | null): exercise is CustomGrammarExercise => !!exercise);
  const translateExercises = (Array.isArray(value.translateExercises) ? value.translateExercises : [])
    .slice(0, GRAMMAR_LIMITS.exercises)
    .map(normalizeTranslateExercise)
    .filter((exercise: CustomGrammarExercise | null): exercise is CustomGrammarExercise => !!exercise);
  const reorderExercises = (Array.isArray(value.reorderExercises) ? value.reorderExercises : [])
    .slice(0, GRAMMAR_LIMITS.exercises)
    .map(normalizeReorderExercise)
    .filter((exercise: CustomGrammarExercise | null): exercise is CustomGrammarExercise => !!exercise);

  if (!cards.length && !exercises.length && !translateExercises.length && !reorderExercises.length) return null;

  const now = new Date().toISOString();

  return {
    id,
    title,
    description: text(value.description, GRAMMAR_LIMITS.description),
    imageUrl: httpsUrl(value.imageUrl),
    level: GRAMMAR_LEVELS.includes(value.level) ? value.level : GRAMMAR_LEVELS[0],
    topic: text(value.topic, GRAMMAR_LIMITS.topic) || DEFAULT_GRAMMAR_TOPIC,
    reorder: value.reorder === true,
    cards,
    exercises,
    reorderExercises,
    translateExercises,
    ...(value.hideFill === true ? { hideFill: true } : {}),
    isCustom: true,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now,
  };
};

// What an author should fix before publishing. Works on the raw form values (nothing dropped yet).
export const validateCustomGrammarLesson = (lesson: Partial<CustomGrammarLesson>): string[] => {
  const problems: string[] = [];
  if (!text(lesson.title, GRAMMAR_LIMITS.title)) problems.push('titleMissing');

  const exercises = lesson.exercises ?? [];
  const translateExercises = lesson.translateExercises ?? [];
  const reorderExercises = lesson.reorderExercises ?? [];
  const cards = lesson.cards ?? [];
  if (!cards.some((card) => normalizeCard(card)) && !exercises.length && !translateExercises.length && !reorderExercises.length) problems.push('nothingInside');
  if (lesson.imageUrl && !/^https:\/\//i.test(lesson.imageUrl.trim())) problems.push('imageNotHttps');

  exercises.forEach((exercise, index) => {
    const filled = typeof exercise.answer === 'boolean' || String(exercise.question ?? '').trim() || String(exercise.answer ?? '').trim();
    if (!filled) return;
    if (!normalizeQuizExercise(exercise)) problems.push(`exercise:${index}`);
  });
  translateExercises.forEach((exercise, index) => {
    if (!String(exercise.prompt ?? '').trim() && !String(exercise.answer ?? '').trim()) return;
    if (!normalizeTranslateExercise(exercise)) problems.push(`translate:${index}`);
  });
  reorderExercises.forEach((exercise, index) => {
    if (!(exercise.words ?? []).some((word) => String(word ?? '').trim())) return;
    if (!normalizeReorderExercise(exercise)) problems.push(`reorder:${index}`);
  });
  return problems;
};

// The lesson as the Grammar screens play it, prepared like a built-in lesson. A practice mode is offered
// only when the lesson has something for it.
export const toPlayableGrammarLesson = (lesson: CustomGrammarLesson) => {
  const { cards, reorder, reorderExercises = [], hideFill, ...rest } = lesson;
  const reorderFromTranslate = reorder && lesson.translateExercises.length > 0;
  const hasFill = lesson.exercises.some(isFillExercise) && !hideFill;
  const hasQuiz = lesson.exercises.some(isQuizExercise);
  const hasReorder = reorderFromTranslate || reorderExercises.length > 0;
  const hasTranslate = lesson.translateExercises.length > 0;
  const base = {
    ...rest,
    ...(cards.length ? { textContent: { cards } } : {}),
    exercises: [...lesson.exercises, ...reorderExercises],
    translateExercises: lesson.translateExercises,
  };

  return prepareCustomGrammarLesson(base, {
    // A lesson with nothing to practise keeps its Quiz tab, as it always had.
    quiz: hasQuiz || !(hasFill || hasReorder || hasTranslate),
    fill: hasFill,
    reorder: hasReorder,
    reorderFromTranslate,
    translate: hasTranslate,
  });
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type Level = { group: string; title: string; subcategories: Array<{ title: string; lessons: any[]; mixedLesson?: any }> };

export const withMix = (subcategory: { title: string; lessons: any[] }) => ({
  ...subcategory,
  mixedLesson: createMixedGrammarLesson({
    idSeed: subcategory.title,
    title: `Mixed practice: ${subcategory.title}`,
    description: `Mix sentences from ${subcategory.lessons.length} grammar lessons.`,
    sourceLessons: subcategory.lessons,
  }),
});

// Puts Studio's grammar lessons into their level and topic (a new topic is created when none matches),
// after the built-in lessons. A Studio lesson with the id of a built-in one takes its place, so a
// correction made in Studio shows at once. The mixed practice of every topic that changed is rebuilt.
export const mergeCustomGrammar = <T extends Level>(base: T[], custom: any[]): T[] => {
  if (!custom.length) return base;

  const levels = base.map((level) => ({ ...level, subcategories: level.subcategories.map((sub) => ({ ...sub, lessons: [...sub.lessons] })) }));
  const touched = new Set<string>();

  custom.forEach((lesson) => {
    const id = String(lesson.id ?? '');
    let replaced = false;
    levels.forEach((level) => {
      level.subcategories.forEach((sub) => {
        const index = sub.lessons.findIndex((item) => id && String(item?.id ?? '') === id);
        if (index >= 0) {
          // Marked, so the lesson is not taken for a new one: it is the lesson it replaces, edited.
          sub.lessons[index] = { ...lesson, replacesLesson: true };
          touched.add(`${level.group}::${sub.title}`);
          replaced = true;
        }
      });
    });
    if (replaced) return;

    const level = levels.find((item) => item.group === lesson.level) ?? levels[0];
    let sub = level.subcategories.find((item) => sameName(item.title, String(lesson.topic ?? '')));
    if (!sub) {
      sub = { title: String(lesson.topic || DEFAULT_GRAMMAR_TOPIC), lessons: [] };
      level.subcategories.push(sub);
    }
    sub.lessons.push(lesson);
    touched.add(`${level.group}::${sub.title}`);
  });

  return levels.map((level) => ({
    ...level,
    subcategories: level.subcategories.map((sub) => (touched.has(`${level.group}::${sub.title}`) ? withMix(sub) : sub)),
  })) as T[];
};
