import { grammarCategories } from '../content/lessons/grammarRegistry';
import { builtInLessonToForm } from '../features/grammar/builtInGrammarDraft';
import { formToLesson } from '../features/grammar/grammarDraft';
import { GRAMMAR_LIMITS, normalizeCustomGrammarLesson, toPlayableGrammarLesson } from '../features/grammar/customGrammar';
import { getQuestionsForMode, normalizeAnswer, type ExerciseMode } from '../features/grammar/grammarExercises/GrammarExerciseUtils';

const MODES: ExerciseMode[] = ['quiz', 'fill', 'reorder', 'translate'];

const lessons = grammarCategories.flatMap((level) =>
  level.subcategories.flatMap((sub) =>
    sub.lessons
      .filter((lesson: any) => lesson.practiceType !== 'vocabulary' && lesson.id != null)
      .map((lesson: any) => ({ lesson, level: level.group, topic: sub.title }))
  )
);

const all = (lesson: any, mode: ExerciseMode) => (lesson.availableModes?.[mode] ? getQuestionsForMode(lesson.exercises, mode, 10000) : []);

// What a student is asked in a mode, and what the right answer is: enough to tell two lessons apart.
const asked = (mode: ExerciseMode, exercise: any) =>
  mode === 'translate' ? `${exercise.prompt} => ${exercise.answer}` : mode === 'reorder' ? String(exercise.answer) : `${exercise.question} => ${exercise.answer}`;

// The words offered in a translate exercise, whatever way they are cut into chips.
const bankWords = (exercise: any) =>
  (exercise.wordBank ?? [])
    .flatMap((chip: string) => chip.split(/\s+/))
    .map(normalizeAnswer)
    .sort();

describe('opening one of Ellie’s own grammar lessons in the editor', () => {
  it('finds the built-in lessons to check', () => {
    expect(lessons.length).toBeGreaterThan(30);
  });

  describe.each(lessons.map((entry) => [String(entry.lesson.id), entry] as const))('lesson %s', (_id, { lesson, level, topic }) => {
    const form = builtInLessonToForm(lesson, { level, topic });
    const { lesson: written, incomplete } = formToLesson(form);
    const saved = normalizeCustomGrammarLesson(written);
    const again = saved && toPlayableGrammarLesson(saved);

    it('keeps its id, place, title, description and picture', () => {
      expect(saved).toBeTruthy();
      expect(saved).toMatchObject({
        id: String(lesson.id),
        level,
        topic,
        title: lesson.title,
        description: lesson.description ?? '',
        imageUrl: lesson.imageUrl ?? '',
      });
    });

    it('has no half-written row, and nothing is cut off by the limits', () => {
      expect(Object.values(incomplete).flat()).toEqual([]);
      expect(written.exercises.length).toBeLessThanOrEqual(GRAMMAR_LIMITS.exercises);
      expect(written.reorderExercises.length).toBeLessThanOrEqual(GRAMMAR_LIMITS.exercises);
      expect(written.translateExercises.length).toBeLessThanOrEqual(GRAMMAR_LIMITS.exercises);
      expect(saved!.exercises).toHaveLength(written.exercises.length);
      expect(saved!.reorderExercises).toHaveLength(written.reorderExercises.length);
      expect(saved!.translateExercises).toHaveLength(written.translateExercises.length);
    });

    it('keeps the text version exactly', () => {
      expect(saved!.cards).toEqual(lesson.textContent?.cards ?? lesson.cards ?? []);
    });

    it.each(MODES)('gives students the same %s exercises', (mode) => {
      const before = all(lesson, mode).map((exercise) => asked(mode, exercise)).sort();
      const after = all(again, mode).map((exercise) => asked(mode, exercise)).sort();
      expect(after).toEqual(before);
    });

    it('offers the same practice modes, except a Quiz tab with nothing in it', () => {
      MODES.forEach((mode) => {
        const hadSome = all(lesson, mode).length > 0;
        expect(!!again!.availableModes[mode] && all(again, mode).length > 0).toBe(hadSome);
      });
    });

    it('offers the same words in each translation', () => {
      const before = new Map(all(lesson, 'translate').map((exercise: any) => [exercise.prompt, bankWords(exercise)]));
      all(again, 'translate').forEach((exercise: any) => expect(bankWords(exercise)).toEqual(before.get(exercise.prompt)));
    });
  });
});
