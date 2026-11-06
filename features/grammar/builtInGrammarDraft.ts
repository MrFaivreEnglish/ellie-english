import type { GrammarTextCard } from '../../types/lessonTypes';
import type { GrammarEdit } from '../lessons/builtInEditsSchema';
import { isFillExercise, isReorderExercise, normalizeAnswer, tokenizeTranslateAnswer, type Exercise } from './grammarExercises/GrammarExerciseUtils';
import {
  cardToForm,
  emptyGrammarForm,
  type ChoiceRowForm,
  type FillRowForm,
  type GrammarForm,
  type ReorderRowForm,
  type TranslateRowForm,
  type TrueFalseRowForm,
} from './grammarDraft';

// Opening one of Ellie's own grammar lessons in the editor. The lesson is read as the students get it (prepared:
// which practice modes it has, the reorder sentences made from its translations), and saved as a Studio lesson with
// the same id. The app already shows a Studio lesson in place of the built-in one with its id, and "Restore the
// original" simply deletes that copy.

const words = (value: string) => value.trim().split(/\s+/).filter(Boolean);

// The words a translate exercise adds to the answer's own words (what makes it harder), one chip each.
const extraWords = (exercise: any): string[] => {
  if (!Array.isArray(exercise.wordBank)) return Array.isArray(exercise.distractors) ? exercise.distractors.map(String) : [];

  const left = new Map<string, number>();
  words(String(exercise.answer)).forEach((word) => {
    const key = normalizeAnswer(word);
    left.set(key, (left.get(key) ?? 0) + 1);
  });

  const extras: string[] = [];
  exercise.wordBank.forEach((chip: unknown) =>
    words(String(chip)).forEach((word) => {
      const key = normalizeAnswer(word);
      const remaining = left.get(key) ?? 0;
      if (remaining > 0) left.set(key, remaining - 1);
      else extras.push(word);
    })
  );
  return extras;
};

const sameWords = (a: string[], b: string[]) => a.length === b.length && a.every((word, index) => word === b[index]);

export const builtInLessonToForm = (
  lesson: any,
  place: { level: string; topic: string },
  edit?: GrammarEdit
): GrammarForm => {
  const modes = lesson.availableModes ?? {};
  const exercises: Exercise[] = Array.isArray(lesson.exercises) ? lesson.exercises : [];

  const choice: ChoiceRowForm[] = [];
  const trueFalse: TrueFalseRowForm[] = [];
  const fill: FillRowForm[] = [];
  const reorderExercises: Exercise[] = [];

  exercises.forEach((exercise) => {
    if (isReorderExercise(exercise)) {
      reorderExercises.push(exercise);
      return;
    }
    if (exercise.type === 'translate') return;

    const question = String(exercise.question ?? '');
    if (typeof exercise.answer === 'boolean') {
      trueFalse.push({ statement: question, isTrue: exercise.answer });
      return;
    }
    if (typeof exercise.answer !== 'string') return;

    const answer = exercise.answer;
    const options = [...new Set((exercise.options ?? []).map(String))];
    // A gap sentence with choices is in both Quiz and Fill, as in the app, so one row does both. A gap sentence
    // without choices (or marked as fill) is only in Fill.
    if (exercise.type !== 'fill' && options.length >= 2) {
      choice.push({ question, answer, wrong: options.filter((option) => normalizeAnswer(option) !== normalizeAnswer(answer)) });
    } else if (modes.fill === true && question.includes('___')) {
      fill.push({ sentence: question, answer });
    }
  });

  const translateSource: any[] = modes.translate === true && Array.isArray(lesson.translateExercises)
    ? lesson.translateExercises.filter((exercise: any) => typeof exercise?.prompt === 'string' && typeof exercise?.answer === 'string')
    : [];
  const translate: TranslateRowForm[] = translateSource.map((exercise) => ({
    prompt: exercise.prompt,
    answer: exercise.answer,
    extras: extraWords(exercise).join(', '),
  }));

  // Reorder sentences the app makes from each translation answer are not written out again: the lesson keeps making
  // them. Only when every translation has one, so nothing students practise is lost.
  const madeFrom = (translation: any) => (exercise: Exercise) =>
    exercise.answer === translation.answer && sameWords(exercise.words ?? [], tokenizeTranslateAnswer(translation.answer));
  const reorderFromTranslate =
    modes.reorder === true && translateSource.length > 0 && translateSource.every((translation) => reorderExercises.some(madeFrom(translation)));
  const written = reorderFromTranslate
    ? reorderExercises.filter((exercise) => !translateSource.some((translation) => madeFrom(translation)(exercise)))
    : reorderExercises;
  const reorder: ReorderRowForm[] = written.map((exercise) => ({ blocks: (exercise.words ?? []).join(' / ') }));

  const cards: GrammarTextCard[] = lesson.textContent?.cards ?? lesson.cards ?? [];

  return {
    ...emptyGrammarForm(place.level, String(lesson.id)),
    title: edit?.title ?? String(lesson.title ?? ''),
    description: edit?.description ?? String(lesson.description ?? ''),
    imageUrl: edit?.imageUrl ?? String(lesson.imageUrl ?? ''),
    level: place.level,
    topic: place.topic,
    reorderFromTranslate,
    // The lesson has gap sentences but never offered Fill (a multiple-choice question with a gap is also a fill).
    hideFill: modes.fill !== true && exercises.some(isFillExercise),
    cards: cards.map(cardToForm),
    choice,
    trueFalse,
    fill,
    reorder,
    translate,
  };
};
