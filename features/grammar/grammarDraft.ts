import type { GrammarTextAccent, GrammarTextCard } from '../../types/lessonTypes';
import { normalizeAnswer, tokenizeTranslateAnswer } from './grammarExercises/GrammarExerciseUtils';
import {
  DEFAULT_GRAMMAR_TOPIC,
  GRAMMAR_LIMITS,
  type CustomGrammarExercise,
  type CustomGrammarLesson,
} from './customGrammar';

// What the grammar editor in Studio works with: plain text boxes, one exercise or example per line.
//   Quiz and fill:   question | answer | wrong 1 ; wrong 2        ("She ___ swim. | can" is a fill-in)
//                    She can swim. | true                           (true or false)
//   Translate:       Je peux nager. | I can swim. | extra word ; another extra word
//   Examples:        I can swim. | Je sais nager.                   (start with ! for a wrong example)

export type GrammarCardForm = {
  eyebrow: string;
  paragraph: string;
  tip: string;
  tableLabel: string;
  tableAccent: GrammarTextAccent;
  tableRows: string;
  examples: string;
};

export type GrammarForm = {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  level: string;
  topic: string;
  reorder: boolean;
  cards: GrammarCardForm[];
  quiz: string;
  translate: string;
  createdAt?: string;
};

export const emptyGrammarCard = (): GrammarCardForm => ({
  eyebrow: '',
  paragraph: '',
  tip: '',
  tableLabel: '',
  tableAccent: 'blue',
  tableRows: '',
  examples: '',
});

export const emptyGrammarForm = (level: string, id = ''): GrammarForm => ({
  id,
  title: '',
  description: '',
  imageUrl: '',
  level,
  topic: '',
  reorder: false,
  cards: [emptyGrammarCard()],
  quiz: '',
  translate: '',
});

export const makeGrammarLessonId = (now = Date.now()) => `gram-${now}`;

const lines = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const parts = (line: string) => line.split('|').map((part) => part.trim());
const list = (value: string | undefined) => (value ?? '').split(';').map((item) => item.trim()).filter(Boolean);

const TRUE_WORDS = ['true', 'vrai'];
const FALSE_WORDS = ['false', 'faux'];

// ---- Quiz and fill -----------------------------------------------------------------------------

export const parseQuizText = (value: string): { exercises: CustomGrammarExercise[]; bad: number[] } => {
  const exercises: CustomGrammarExercise[] = [];
  const bad: number[] = [];

  lines(value).forEach((line, index) => {
    const [question, answer, wrong] = parts(line);
    if (!question || !answer) {
      bad.push(index + 1);
      return;
    }
    const word = answer.toLowerCase();
    if (wrong === undefined && (TRUE_WORDS.includes(word) || FALSE_WORDS.includes(word))) {
      exercises.push({ question, answer: TRUE_WORDS.includes(word) });
      return;
    }
    const wrongs = list(wrong);
    if (wrongs.length) {
      const options = [answer, ...wrongs.filter((option) => normalizeAnswer(option) !== normalizeAnswer(answer))];
      if (options.length < 2) {
        bad.push(index + 1);
        return;
      }
      exercises.push({ question, answer, options });
      return;
    }
    if (question.includes('___')) exercises.push({ question, answer, type: 'fill' });
    else bad.push(index + 1);
  });

  return { exercises, bad };
};

export const quizToText = (exercises: CustomGrammarExercise[]) =>
  exercises
    .map((exercise) => {
      if (typeof exercise.answer === 'boolean') return `${exercise.question} | ${exercise.answer ? 'true' : 'false'}`;
      const answer = String(exercise.answer);
      const others = (exercise.options ?? []).filter((option) => normalizeAnswer(option) !== normalizeAnswer(answer));
      return others.length ? `${exercise.question} | ${answer} | ${others.join(' ; ')}` : `${exercise.question} | ${answer}`;
    })
    .join('\n');

// ---- Translate ---------------------------------------------------------------------------------

export const parseTranslateText = (value: string): { exercises: CustomGrammarExercise[]; bad: number[] } => {
  const exercises: CustomGrammarExercise[] = [];
  const bad: number[] = [];

  lines(value).forEach((line, index) => {
    const [prompt, answer, extras] = parts(line);
    if (!prompt || !answer) {
      bad.push(index + 1);
      return;
    }
    const extra = list(extras);
    exercises.push({
      type: 'translate',
      question: 'Translate into English.',
      prompt,
      answer,
      // Extra words make the exercise harder; without any, the app adds its own.
      ...(extra.length ? { wordBank: [...tokenizeTranslateAnswer(answer), ...extra] } : {}),
    });
  });

  return { exercises, bad };
};

export const translateToText = (exercises: CustomGrammarExercise[]) =>
  exercises
    .map((exercise) => {
      const answer = String(exercise.answer);
      const remaining = tokenizeTranslateAnswer(answer).map(normalizeAnswer);
      const extras = (exercise.wordBank ?? []).filter((word) => {
        const at = remaining.indexOf(normalizeAnswer(word));
        if (at < 0) return true;
        remaining.splice(at, 1);
        return false;
      });
      return extras.length ? `${exercise.prompt} | ${answer} | ${extras.join(' ; ')}` : `${exercise.prompt} | ${answer}`;
    })
    .join('\n');

// ---- Examples ----------------------------------------------------------------------------------

type Example = NonNullable<GrammarTextCard['examples']>[number];

export const parseExamplesText = (value: string): Example[] =>
  lines(value)
    .map((line) => {
      const wrong = line.startsWith('!');
      const [en, fr] = parts(wrong ? line.slice(1) : line);
      return en ? { en, fr: fr ?? '', ...(wrong ? { correct: false } : {}) } : null;
    })
    .filter((example): example is Example => !!example);

export const examplesToText = (examples: Example[] = []) =>
  examples.map((example) => `${example.correct === false ? '!' : ''}${example.en} | ${example.fr}`.trimEnd()).join('\n');

// ---- The whole lesson --------------------------------------------------------------------------

const cardFromForm = (card: GrammarCardForm): GrammarTextCard => {
  const rows = lines(card.tableRows);
  const examples = parseExamplesText(card.examples);
  return {
    ...(card.eyebrow.trim() ? { eyebrow: card.eyebrow.trim() } : {}),
    ...(card.paragraph.trim() ? { paragraph: card.paragraph.trim() } : {}),
    ...(card.tip.trim() ? { tip: card.tip.trim() } : {}),
    ...(rows.length ? { columns: [{ label: card.tableLabel.trim(), accent: card.tableAccent, rows }] } : {}),
    ...(examples.length ? { examples } : {}),
  };
};

const cardToForm = (card: GrammarTextCard): GrammarCardForm => {
  const column = card.columns?.[0];
  return {
    eyebrow: card.eyebrow ?? '',
    paragraph: card.paragraph ?? '',
    tip: card.tip ?? '',
    tableLabel: column?.label ?? '',
    tableAccent: column?.accent ?? 'blue',
    tableRows: (column?.rows ?? []).map((row) => (Array.isArray(row) ? row.join(' / ') : row)).join('\n'),
    examples: examplesToText(card.examples),
  };
};

export const lessonToForm = (lesson: CustomGrammarLesson): GrammarForm => ({
  id: lesson.id,
  title: lesson.title,
  description: lesson.description,
  imageUrl: lesson.imageUrl,
  level: lesson.level,
  topic: lesson.topic === DEFAULT_GRAMMAR_TOPIC ? '' : lesson.topic,
  reorder: lesson.reorder,
  cards: lesson.cards.length ? lesson.cards.map(cardToForm) : [emptyGrammarCard()],
  quiz: quizToText(lesson.exercises),
  translate: translateToText(lesson.translateExercises),
  createdAt: lesson.createdAt,
});

export type GrammarFormResult = {
  lesson: CustomGrammarLesson;
  // 1-based line numbers the editor could not understand, so the author can fix them.
  badQuizLines: number[];
  badTranslateLines: number[];
};

export const formToLesson = (form: GrammarForm, now = new Date().toISOString()): GrammarFormResult => {
  const quiz = parseQuizText(form.quiz);
  const translate = parseTranslateText(form.translate);
  const cards = form.cards.map(cardFromForm).filter((card) => Object.keys(card).length > 0);

  return {
    badQuizLines: quiz.bad,
    badTranslateLines: translate.bad,
    lesson: {
      id: form.id || makeGrammarLessonId(),
      title: form.title.trim().slice(0, GRAMMAR_LIMITS.title),
      description: form.description.trim().slice(0, GRAMMAR_LIMITS.description),
      imageUrl: form.imageUrl.trim(),
      level: form.level,
      topic: form.topic.trim().slice(0, GRAMMAR_LIMITS.topic) || DEFAULT_GRAMMAR_TOPIC,
      reorder: form.reorder,
      cards,
      exercises: quiz.exercises,
      translateExercises: translate.exercises,
      isCustom: true,
      createdAt: form.createdAt ?? now,
      updatedAt: now,
    },
  };
};
