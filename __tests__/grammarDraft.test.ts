import {
  emptyGrammarForm,
  examplesToText,
  formToLesson,
  lessonToForm,
  parseExamplesText,
  parseQuizText,
  parseTranslateText,
  quizToText,
  translateToText,
} from '../features/grammar/grammarDraft';
import { GRAMMAR_LEVELS } from '../content/lessons/grammarRegistry';
import { normalizeCustomGrammarLesson, toPlayableGrammarLesson, validateCustomGrammarLesson } from '../features/grammar/customGrammar';

describe('quiz and fill-in lines', () => {
  const text = [
    'She can swim. | true',
    'Fish can walk. | faux',
    'Pick the right word. | can | cans ; canned',
    'She ___ swim. | can',
    'She ___ run. | can | cans',
  ].join('\n');

  it('reads true/false, multiple choice (answer first), and fill-in lines', () => {
    const { exercises, bad } = parseQuizText(text);
    expect(bad).toEqual([]);
    expect(exercises).toEqual([
      { question: 'She can swim.', answer: true },
      { question: 'Fish can walk.', answer: false },
      { question: 'Pick the right word.', answer: 'can', options: ['can', 'cans', 'canned'] },
      { question: 'She ___ swim.', answer: 'can', type: 'fill' },
      { question: 'She ___ run.', answer: 'can', options: ['can', 'cans'] },
    ]);
  });

  it('reports the lines it cannot understand and keeps the rest', () => {
    const { exercises, bad } = parseQuizText('No answer here\nA question | an answer\nGood ___ line | ok\n | nothing');
    expect(exercises).toHaveLength(1);
    expect(bad).toEqual([1, 2, 4]);
  });

  it('writes the lines back the way they were typed', () => {
    expect(quizToText(parseQuizText(text).exercises)).toBe(
      [
        'She can swim. | true',
        'Fish can walk. | false',
        'Pick the right word. | can | cans ; canned',
        'She ___ swim. | can',
        'She ___ run. | can | cans',
      ].join('\n')
    );
  });

  it('does not repeat the answer among the wrong choices', () => {
    expect(parseQuizText('Pick | can | Can ; cans').exercises[0].options).toEqual(['can', 'cans']);
    expect(parseQuizText('Pick | can | Can').bad).toEqual([1]);
  });
});

describe('translate lines', () => {
  it('reads a French sentence and its English answer, with optional extra words', () => {
    const { exercises, bad } = parseTranslateText('Je peux nager. | I can swim.\nJe peux. | I can. | cat ; dog');
    expect(bad).toEqual([]);
    expect(exercises[0]).toEqual({ type: 'translate', question: 'Translate into English.', prompt: 'Je peux nager.', answer: 'I can swim.' });
    expect(exercises[1].wordBank).toEqual(['I', 'can.', 'cat', 'dog']);
  });

  it('writes the extra words back, and only them', () => {
    const text = 'Je peux. | I can. | cat ; dog';
    expect(translateToText(parseTranslateText(text).exercises)).toBe(text);
    expect(translateToText(parseTranslateText('Je peux. | I can.').exercises)).toBe('Je peux. | I can.');
  });

  it('refuses a line with no answer', () => {
    expect(parseTranslateText('Seulement du français').bad).toEqual([1]);
  });
});

describe('examples', () => {
  it('reads English and French, and a leading ! for a wrong example', () => {
    const examples = parseExamplesText('I can swim. | Je sais nager.\n!I can swimming. | Faux');
    expect(examples).toEqual([
      { en: 'I can swim.', fr: 'Je sais nager.' },
      { en: 'I can swimming.', fr: 'Faux', correct: false },
    ]);
    expect(parseExamplesText(examplesToText(examples))).toEqual(examples);
  });
});

describe('a whole lesson', () => {
  const form = {
    ...emptyGrammarForm(GRAMMAR_LEVELS[1], 'gram-1'),
    title: ' Can ',
    description: 'What I can do',
    level: GRAMMAR_LEVELS[1],
    topic: 'Modals',
    reorder: true,
    cards: [
      {
        eyebrow: 'What I can do',
        paragraph: 'Use can for abilities.',
        tip: 'No -s with he/she.',
        tableLabel: 'Subject + CAN',
        tableAccent: 'teal' as const,
        tableRows: 'I\nYou\nHe / She / It',
        examples: 'I **can** swim. | Je sais nager.',
      },
      { eyebrow: '', paragraph: '', tip: '', tableLabel: '', tableAccent: 'blue' as const, tableRows: '', examples: '' },
    ],
    quiz: 'She can swim. | true\nShe ___ swim. | can',
    translate: 'Je peux nager. | I can swim.',
  };

  it('builds a lesson the app accepts, dropping empty cards', () => {
    const { lesson, badQuizLines, badTranslateLines } = formToLesson(form, '2026-10-08T00:00:00Z');
    expect([badQuizLines, badTranslateLines]).toEqual([[], []]);
    expect(lesson).toMatchObject({ id: 'gram-1', title: 'Can', topic: 'Modals', reorder: true, isCustom: true });
    expect(lesson.cards).toHaveLength(1);
    expect(lesson.cards[0].columns![0]).toEqual({ label: 'Subject + CAN', accent: 'teal', rows: ['I', 'You', 'He / She / It'] });
    expect(validateCustomGrammarLesson(lesson)).toEqual([]);

    const playable = toPlayableGrammarLesson(normalizeCustomGrammarLesson(lesson)!);
    expect(playable.availableModes).toMatchObject({ quiz: true, fill: true, reorder: true, translate: true });
    expect(playable.exercises.length).toBeGreaterThan(3);
  });

  it('comes back as the same form when it is opened again', () => {
    const { lesson } = formToLesson(form, '2026-10-08T00:00:00Z');
    const again = lessonToForm(normalizeCustomGrammarLesson(lesson)!);
    expect(again).toMatchObject({ id: 'gram-1', title: 'Can', topic: 'Modals', reorder: true, quiz: form.quiz, translate: form.translate });
    expect(again.cards[0]).toMatchObject({ eyebrow: 'What I can do', tableRows: form.cards[0].tableRows, examples: form.cards[0].examples });
  });

  it('keeps the topic empty in the form when it was the default, and gives a new lesson an id', () => {
    const { lesson } = formToLesson({ ...emptyGrammarForm(GRAMMAR_LEVELS[0]), title: 'X', quiz: 'A ___ b. | c' });
    expect(lesson.id).toMatch(/^gram-\d+$/);
    expect(lessonToForm(normalizeCustomGrammarLesson(lesson)!).topic).toBe('');
  });
});
