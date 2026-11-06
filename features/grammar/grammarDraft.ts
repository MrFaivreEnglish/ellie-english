import type { GrammarTextAccent, GrammarTextCard } from '../../types/lessonTypes';
import { normalizeAnswer, tokenizeTranslateAnswer } from './grammarExercises/GrammarExerciseUtils';
import {
  DEFAULT_GRAMMAR_TOPIC,
  GRAMMAR_LIMITS,
  REORDER_QUESTION,
  joinReorderWords,
  type CustomGrammarExercise,
  type CustomGrammarLesson,
} from './customGrammar';

// What the grammar editor in Studio works with: one row per exercise, one block per part of the text version.
// The "add several at once" boxes still read one exercise per line:
//   Quiz and fill:   question | answer | wrong 1 ; wrong 2        ("She ___ swim. | can" is a fill-in)
//                    She can swim. | true                           (true or false)
//   Reorder:         We / play / football / in the park / on Tuesdays.
//   Translate:       Je peux nager. | I can swim. | extra word ; another extra word

export type ChoiceRowForm = { question: string; answer: string; wrong: string[] };
export type TrueFalseRowForm = { statement: string; isTrue: boolean };
export type FillRowForm = { sentence: string; answer: string };
// The blocks of one sentence, in the right order, separated by "/".
export type ReorderRowForm = { blocks: string };
export type TranslateRowForm = { prompt: string; answer: string; extras: string };

export type GrammarTableForm = { label: string; accent: GrammarTextAccent; rows: string };
export type GrammarExampleForm = { en: string; fr: string; correct: boolean };
// A sentence with a coloured box of lines under it (a card's "subsection").
export type GrammarNoteForm = { text: string; accent: GrammarTextAccent; rows: string };

export type GrammarCardForm = {
  eyebrow: string;
  paragraph: string;
  tip: string;
  tables: GrammarTableForm[];
  examples: GrammarExampleForm[];
  notes: GrammarNoteForm[];
};

export type GrammarForm = {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  level: string;
  topic: string;
  // Also practise by putting the words of each translation answer in order.
  reorderFromTranslate: boolean;
  // Do not offer Fill to students, although the lesson has gap sentences.
  hideFill: boolean;
  cards: GrammarCardForm[];
  choice: ChoiceRowForm[];
  trueFalse: TrueFalseRowForm[];
  fill: FillRowForm[];
  reorder: ReorderRowForm[];
  translate: TranslateRowForm[];
  createdAt?: string;
};

export type GrammarMode = 'choice' | 'trueFalse' | 'fill' | 'reorder' | 'translate';

export const MAX_WRONG_ANSWERS = GRAMMAR_LIMITS.options - 1;

export const emptyGrammarTable = (): GrammarTableForm => ({ label: '', accent: 'blue', rows: '' });
export const emptyGrammarExample = (): GrammarExampleForm => ({ en: '', fr: '', correct: true });
export const emptyGrammarNote = (): GrammarNoteForm => ({ text: '', accent: 'blue', rows: '' });

export const emptyGrammarCard = (): GrammarCardForm => ({
  eyebrow: '',
  paragraph: '',
  tip: '',
  tables: [],
  examples: [],
  notes: [],
});

export const emptyChoiceRow = (): ChoiceRowForm => ({ question: '', answer: '', wrong: ['', ''] });
export const emptyTrueFalseRow = (): TrueFalseRowForm => ({ statement: '', isTrue: true });
export const emptyFillRow = (): FillRowForm => ({ sentence: '', answer: '' });
export const emptyReorderRow = (): ReorderRowForm => ({ blocks: '' });
export const emptyTranslateRow = (): TranslateRowForm => ({ prompt: '', answer: '', extras: '' });

export const emptyGrammarForm = (level: string, id = ''): GrammarForm => ({
  id,
  title: '',
  description: '',
  imageUrl: '',
  level,
  topic: '',
  reorderFromTranslate: false,
  hideFill: false,
  cards: [],
  choice: [],
  trueFalse: [],
  fill: [],
  reorder: [],
  translate: [],
});

export const makeGrammarLessonId = (now = Date.now()) => `gram-${now}`;

const lines = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const parts = (line: string) => line.split('|').map((part) => part.trim());
const list = (value: string | undefined) => (value ?? '').split(';').map((item) => item.trim()).filter(Boolean);
const split = (value: string, separator: string) => value.split(separator).map((item) => item.trim()).filter(Boolean);

const TRUE_WORDS = ['true', 'vrai'];
const FALSE_WORDS = ['false', 'faux'];

// ---- Several at once: one exercise per line ----------------------------------------------------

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

export const parseReorderText = (value: string): { rows: ReorderRowForm[]; bad: number[] } => {
  const rows: ReorderRowForm[] = [];
  const bad: number[] = [];

  lines(value).forEach((line, index) => {
    const blocks = split(line, '/');
    if (blocks.length < 2) bad.push(index + 1);
    else rows.push({ blocks: blocks.join(' / ') });
  });

  return { rows, bad };
};

// ---- Exercises <-> rows ------------------------------------------------------------------------

export const rowsFromQuizExercises = (exercises: CustomGrammarExercise[]) => {
  const choice: ChoiceRowForm[] = [];
  const trueFalse: TrueFalseRowForm[] = [];
  const fill: FillRowForm[] = [];

  exercises.forEach((exercise) => {
    if (typeof exercise.answer === 'boolean') {
      trueFalse.push({ statement: exercise.question, isTrue: exercise.answer });
    } else if (exercise.options && exercise.options.length >= 2) {
      const answer = String(exercise.answer);
      choice.push({
        question: exercise.question,
        answer,
        wrong: exercise.options.filter((option) => normalizeAnswer(option) !== normalizeAnswer(answer)),
      });
    } else {
      fill.push({ sentence: exercise.question, answer: String(exercise.answer) });
    }
  });

  return { choice, trueFalse, fill };
};

// The words of the answer that the exercise adds on top (what makes it harder), typed back as extra words.
const extraWords = (exercise: CustomGrammarExercise) => {
  const remaining = tokenizeTranslateAnswer(String(exercise.answer)).map(normalizeAnswer);
  return (exercise.wordBank ?? []).filter((word) => {
    const at = remaining.indexOf(normalizeAnswer(word));
    if (at < 0) return true;
    remaining.splice(at, 1);
    return false;
  });
};

export const rowsFromTranslateExercises = (exercises: CustomGrammarExercise[]): TranslateRowForm[] =>
  exercises.map((exercise) => ({
    prompt: String(exercise.prompt ?? ''),
    answer: String(exercise.answer),
    extras: extraWords(exercise).join(', '),
  }));

const rowsFromReorderExercises = (exercises: CustomGrammarExercise[]): ReorderRowForm[] =>
  exercises.map((exercise) => ({ blocks: (exercise.words ?? []).join(' / ') }));

// The blocks of a reorder row, as the student will see them.
export const reorderBlocks = (row: ReorderRowForm) => split(row.blocks, '/');

// Empty rows are skipped; a row that is only partly filled in is reported (by position) and not kept.
const readRows = <T,>(rows: T[], { blank, make }: { blank: (row: T) => boolean; make: (row: T) => CustomGrammarExercise | null }) => {
  const exercises: CustomGrammarExercise[] = [];
  const incomplete: number[] = [];

  rows.forEach((row, index) => {
    if (blank(row)) return;
    const exercise = make(row);
    if (exercise) exercises.push(exercise);
    else incomplete.push(index + 1);
  });

  return { exercises, incomplete };
};

const readChoice = (rows: ChoiceRowForm[]) =>
  readRows(rows, {
    blank: (row) => !row.question.trim() && !row.answer.trim() && !row.wrong.some((word) => word.trim()),
    make: (row) => {
      const question = row.question.trim();
      const answer = row.answer.trim();
      const wrongs = row.wrong
        .map((word) => word.trim())
        .filter((word, index, all) => word && normalizeAnswer(word) !== normalizeAnswer(answer) && all.findIndex((other) => normalizeAnswer(other) === normalizeAnswer(word)) === index);
      return question && answer && wrongs.length ? { question, answer, options: [answer, ...wrongs] } : null;
    },
  });

const readTrueFalse = (rows: TrueFalseRowForm[]) =>
  readRows(rows, {
    blank: (row) => !row.statement.trim(),
    make: (row) => ({ question: row.statement.trim(), answer: row.isTrue }),
  });

const readFill = (rows: FillRowForm[]) =>
  readRows(rows, {
    blank: (row) => !row.sentence.trim() && !row.answer.trim(),
    make: (row) => {
      const question = row.sentence.trim();
      const answer = row.answer.trim();
      return question.includes('___') && answer ? { question, answer, type: 'fill' } : null;
    },
  });

const readReorder = (rows: ReorderRowForm[]) =>
  readRows(rows, {
    blank: (row) => !row.blocks.trim(),
    make: (row) => {
      const words = reorderBlocks(row);
      return words.length >= 2 ? { type: 'reorder', question: REORDER_QUESTION, words, answer: joinReorderWords(words) } : null;
    },
  });

const readTranslate = (rows: TranslateRowForm[]) =>
  readRows(rows, {
    blank: (row) => !row.prompt.trim() && !row.answer.trim() && !row.extras.trim(),
    make: (row) => {
      const prompt = row.prompt.trim();
      const answer = row.answer.trim();
      if (!prompt || !answer) return null;
      const extra = split(row.extras, ',');
      return {
        type: 'translate',
        question: 'Translate into English.',
        prompt,
        answer,
        // Extra words make the exercise harder; without any, the app adds its own.
        ...(extra.length ? { wordBank: [...tokenizeTranslateAnswer(answer), ...extra] } : {}),
      };
    },
  });

// ---- Text version cards ------------------------------------------------------------------------

const cardFromForm = (card: GrammarCardForm): GrammarTextCard => {
  const columns = card.tables
    .map((table) => ({
      label: table.label.trim(),
      accent: table.accent,
      // A line with | in it is a row of several parts side by side.
      rows: lines(table.rows)
        .map((line) => {
          const cells = split(line, '|');
          return cells.length > 1 ? cells : cells[0] ?? '';
        })
        .filter((row) => row.length > 0),
    }))
    .filter((column) => column.rows.length > 0);
  const examples = card.examples
    .filter((example) => example.en.trim())
    .map((example) => ({ en: example.en.trim(), fr: example.fr.trim(), ...(example.correct ? {} : { correct: false }) }));
  const subsections = card.notes
    .filter((note) => note.text.trim())
    .map((note) => ({ text: note.text.trim(), accent: note.accent, rows: lines(note.rows) }));

  return {
    ...(card.eyebrow.trim() ? { eyebrow: card.eyebrow.trim() } : {}),
    ...(card.paragraph.trim() ? { paragraph: card.paragraph.trim() } : {}),
    ...(card.tip.trim() ? { tip: card.tip.trim() } : {}),
    ...(columns.length ? { columns } : {}),
    ...(examples.length ? { examples } : {}),
    ...(subsections.length ? { subsections } : {}),
  };
};

export const cardToForm = (card: GrammarTextCard): GrammarCardForm => ({
  eyebrow: card.eyebrow ?? '',
  paragraph: card.paragraph ?? '',
  tip: card.tip ?? '',
  tables: (card.columns ?? []).map((column) => ({
    label: column.label,
    accent: column.accent,
    rows: column.rows.map((row) => (Array.isArray(row) ? row.join(' | ') : row)).join('\n'),
  })),
  examples: (card.examples ?? []).map((example) => ({ en: example.en, fr: example.fr, correct: example.correct !== false })),
  notes: (card.subsections ?? []).map((note) => ({ text: note.text, accent: note.accent, rows: note.rows.join('\n') })),
});

// ---- The whole lesson --------------------------------------------------------------------------

export const lessonToForm = (lesson: CustomGrammarLesson): GrammarForm => ({
  id: lesson.id,
  title: lesson.title,
  description: lesson.description,
  imageUrl: lesson.imageUrl,
  level: lesson.level,
  topic: lesson.topic === DEFAULT_GRAMMAR_TOPIC ? '' : lesson.topic,
  reorderFromTranslate: lesson.reorder,
  hideFill: lesson.hideFill === true,
  cards: lesson.cards.map(cardToForm),
  ...rowsFromQuizExercises(lesson.exercises),
  reorder: rowsFromReorderExercises(lesson.reorderExercises ?? []),
  translate: rowsFromTranslateExercises(lesson.translateExercises),
  createdAt: lesson.createdAt,
});

export type GrammarFormResult = {
  lesson: CustomGrammarLesson;
  // 1-based positions of the rows that are only partly filled in, by kind of exercise, so the author can finish them.
  incomplete: Record<GrammarMode, number[]>;
};

export const formToLesson = (form: GrammarForm, now = new Date().toISOString()): GrammarFormResult => {
  const choice = readChoice(form.choice);
  const trueFalse = readTrueFalse(form.trueFalse);
  const fill = readFill(form.fill);
  const reorder = readReorder(form.reorder);
  const translate = readTranslate(form.translate);
  const cards = form.cards.map(cardFromForm).filter((card) => Object.keys(card).length > 0);

  return {
    incomplete: {
      choice: choice.incomplete,
      trueFalse: trueFalse.incomplete,
      fill: fill.incomplete,
      reorder: reorder.incomplete,
      translate: translate.incomplete,
    },
    lesson: {
      id: form.id || makeGrammarLessonId(),
      title: form.title.trim().slice(0, GRAMMAR_LIMITS.title),
      description: form.description.trim().slice(0, GRAMMAR_LIMITS.description),
      imageUrl: form.imageUrl.trim(),
      level: form.level,
      topic: form.topic.trim().slice(0, GRAMMAR_LIMITS.topic) || DEFAULT_GRAMMAR_TOPIC,
      reorder: form.reorderFromTranslate,
      cards,
      exercises: [...choice.exercises, ...trueFalse.exercises, ...fill.exercises],
      reorderExercises: reorder.exercises,
      translateExercises: translate.exercises,
      ...(form.hideFill ? { hideFill: true } : {}),
      isCustom: true,
      createdAt: form.createdAt ?? now,
      updatedAt: now,
    },
  };
};
