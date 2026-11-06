import {
  emptyGrammarForm,
  formToLesson,
  lessonToForm,
  parseQuizText,
  parseReorderText,
  parseTranslateText,
  reorderBlocks,
  rowsFromQuizExercises,
  rowsFromTranslateExercises,
} from '../features/grammar/grammarDraft';
import { GRAMMAR_LEVELS } from '../content/lessons/grammarRegistry';
import { normalizeCustomGrammarLesson, toPlayableGrammarLesson, validateCustomGrammarLesson } from '../features/grammar/customGrammar';

describe('several quiz and fill-in lines at once', () => {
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

  it('does not repeat the answer among the wrong choices', () => {
    expect(parseQuizText('Pick | can | Can ; cans').exercises[0].options).toEqual(['can', 'cans']);
    expect(parseQuizText('Pick | can | Can').bad).toEqual([1]);
  });

  it('turns them into rows: true or false, multiple choice, and fill the gap', () => {
    const rows = rowsFromQuizExercises(parseQuizText(text).exercises);
    expect(rows.trueFalse).toEqual([
      { statement: 'She can swim.', isTrue: true },
      { statement: 'Fish can walk.', isTrue: false },
    ]);
    expect(rows.choice).toEqual([
      { question: 'Pick the right word.', answer: 'can', wrong: ['cans', 'canned'] },
      { question: 'She ___ run.', answer: 'can', wrong: ['cans'] },
    ]);
    expect(rows.fill).toEqual([{ sentence: 'She ___ swim.', answer: 'can' }]);
  });
});

describe('several translate lines at once', () => {
  it('reads a French sentence and its English answer, with optional extra words', () => {
    const { exercises, bad } = parseTranslateText('Je peux nager. | I can swim.\nJe peux. | I can. | cat ; dog');
    expect(bad).toEqual([]);
    expect(exercises[0]).toEqual({ type: 'translate', question: 'Translate into English.', prompt: 'Je peux nager.', answer: 'I can swim.' });
    expect(exercises[1].wordBank).toEqual(['I', 'can.', 'cat', 'dog']);
  });

  it('hands back only the extra words as the row’s extra words', () => {
    const rows = rowsFromTranslateExercises(parseTranslateText('Je peux. | I can. | cat ; dog\nJe peux nager. | I can swim.').exercises);
    expect(rows).toEqual([
      { prompt: 'Je peux.', answer: 'I can.', extras: 'cat, dog' },
      { prompt: 'Je peux nager.', answer: 'I can swim.', extras: '' },
    ]);
  });

  it('refuses a line with no answer', () => {
    expect(parseTranslateText('Seulement du français').bad).toEqual([1]);
  });
});

describe('several reorder sentences at once', () => {
  it('reads the blocks of each line, separated by /', () => {
    const { rows, bad } = parseReorderText('We/play / football /in the park / on Tuesdays.\nBirds / fly.');
    expect(bad).toEqual([]);
    expect(rows).toEqual([{ blocks: 'We / play / football / in the park / on Tuesdays.' }, { blocks: 'Birds / fly.' }]);
    expect(reorderBlocks(rows[0])).toEqual(['We', 'play', 'football', 'in the park', 'on Tuesdays.']);
  });

  it('needs at least two blocks, and reports the other lines', () => {
    expect(parseReorderText('One block only\nBirds / fly.\n   ').bad).toEqual([1]);
  });
});

describe('a whole lesson', () => {
  const base = emptyGrammarForm(GRAMMAR_LEVELS[1], 'gram-1');
  const form = {
    ...base,
    title: ' Can ',
    description: 'What I can do',
    level: GRAMMAR_LEVELS[1],
    topic: 'Modals',
    reorderFromTranslate: true,
    cards: [
      {
        eyebrow: 'What I can do',
        paragraph: 'Use can for abilities.',
        tip: 'No -s with he/she.',
        tables: [
          { label: 'Subject + CAN', accent: 'teal' as const, rows: 'I\nYou\nHe / She / It' },
          { label: 'Never', accent: 'coral' as const, rows: 'cans' },
        ],
        examples: [
          { en: 'I **can** swim.', fr: 'Je sais nager.', correct: true },
          { en: 'I can swimming.', fr: 'Faux', correct: false },
        ],
        notes: [{ text: '**Be** is special:', accent: 'amber' as const, rows: 'I **am**\nYou **are**' }],
      },
      { eyebrow: '', paragraph: '', tip: '', tables: [], examples: [], notes: [] },
    ],
    choice: [{ question: 'Pick the right word.', answer: 'can', wrong: ['cans', ' ', 'Can', 'canned'] }],
    trueFalse: [{ statement: 'She can swim.', isTrue: false }],
    fill: [{ sentence: 'She ___ swim.', answer: 'can' }],
    reorder: [{ blocks: 'She / can swim / well.' }],
    translate: [{ prompt: 'Je peux nager.', answer: 'I can swim.', extras: 'cat, dog' }],
  };

  it('builds a lesson the app accepts, dropping empty sections', () => {
    const { lesson, incomplete } = formToLesson(form, '2026-10-08T00:00:00Z');
    expect(Object.values(incomplete).flat()).toEqual([]);
    expect(lesson).toMatchObject({ id: 'gram-1', title: 'Can', topic: 'Modals', reorder: true, isCustom: true });
    expect(lesson.cards).toHaveLength(1);
    expect(lesson.cards[0].columns).toEqual([
      { label: 'Subject + CAN', accent: 'teal', rows: ['I', 'You', 'He / She / It'] },
      { label: 'Never', accent: 'coral', rows: ['cans'] },
    ]);
    expect(lesson.cards[0].examples).toEqual([{ en: 'I **can** swim.', fr: 'Je sais nager.' }, { en: 'I can swimming.', fr: 'Faux', correct: false }]);
    expect(lesson.cards[0].subsections).toEqual([{ text: '**Be** is special:', accent: 'amber', rows: ['I **am**', 'You **are**'] }]);
    expect(lesson.exercises).toEqual([
      { question: 'Pick the right word.', answer: 'can', options: ['can', 'cans', 'canned'] },
      { question: 'She can swim.', answer: false },
      { question: 'She ___ swim.', answer: 'can', type: 'fill' },
    ]);
    expect(lesson.reorderExercises).toEqual([{ type: 'reorder', question: 'Put the words in order.', words: ['She', 'can swim', 'well.'], answer: 'She can swim well.' }]);
    expect(lesson.translateExercises[0].wordBank).toEqual(['I', 'can', 'swim.', 'cat', 'dog']);
    expect(validateCustomGrammarLesson(lesson)).toEqual([]);

    const playable = toPlayableGrammarLesson(normalizeCustomGrammarLesson(lesson)!);
    expect(playable.availableModes).toMatchObject({ quiz: true, fill: true, reorder: true, translate: true });
    const reorders = playable.exercises.filter((exercise: any) => exercise.type === 'reorder');
    // The one written as blocks, and one made from the translation answer.
    expect(reorders.map((exercise: any) => exercise.answer)).toEqual(['She can swim well.', 'I can swim.']);
    expect(reorders[0].reorderWordBank.map((item: any) => item.word)).toEqual(['She', 'can swim', 'well.']);
  });

  it('comes back as the same rows when it is opened again, and keeps every table', () => {
    const { lesson } = formToLesson(form, '2026-10-08T00:00:00Z');
    const again = lessonToForm(normalizeCustomGrammarLesson(lesson)!);
    expect(again).toMatchObject({
      id: 'gram-1',
      title: 'Can',
      topic: 'Modals',
      reorderFromTranslate: true,
      choice: [{ question: 'Pick the right word.', answer: 'can', wrong: ['cans', 'canned'] }],
      trueFalse: [{ statement: 'She can swim.', isTrue: false }],
      fill: form.fill,
      reorder: [{ blocks: 'She / can swim / well.' }],
      translate: [{ prompt: 'Je peux nager.', answer: 'I can swim.', extras: 'cat, dog' }],
    });
    expect(again.cards).toHaveLength(1);
    expect(again.cards[0].tables).toEqual(form.cards[0].tables);
    expect(again.cards[0].examples).toEqual(form.cards[0].examples);
    expect(again.cards[0].notes).toEqual(form.cards[0].notes);
  });

  it('keeps a table row made of several parts, written with | between them', () => {
    const lesson = normalizeCustomGrammarLesson({
      id: 'gram-3',
      title: 'Pairs',
      cards: [{ columns: [{ label: 'Like', accent: 'teal', rows: [['Like', 'Do'], ['**Likes**', '**Does**'], 'Plain'] }] }],
    })!;
    expect(lesson.cards[0].columns![0].rows).toEqual([['Like', 'Do'], ['**Likes**', '**Does**'], 'Plain']);
    const form = lessonToForm(lesson);
    expect(form.cards[0].tables[0].rows).toBe('Like | Do\n**Likes** | **Does**\nPlain');
    expect(formToLesson(form).lesson.cards[0].columns![0].rows).toEqual([['Like', 'Do'], ['**Likes**', '**Does**'], 'Plain']);
  });

  it('writes a sentence made of blocks with the genitive s attached to the word before it', () => {
    const { lesson } = formToLesson({ ...emptyGrammarForm(GRAMMAR_LEVELS[0]), title: 'X', reorder: [{ blocks: "Anna / 's / pen / is black." }] });
    expect(lesson.reorderExercises[0]).toMatchObject({ words: ['Anna', "'s", 'pen', 'is black.'], answer: "Anna's pen is black." });
  });

  it('can hide Fill on a lesson that has gap sentences, and remembers it', () => {
    const form = { ...emptyGrammarForm(GRAMMAR_LEVELS[0]), title: 'X', choice: [{ question: 'She ___ swim.', answer: 'can', wrong: ['cans'] }] };
    const shown = toPlayableGrammarLesson(normalizeCustomGrammarLesson(formToLesson(form).lesson)!);
    expect(shown.availableModes).toMatchObject({ quiz: true, fill: true });

    const { lesson } = formToLesson({ ...form, hideFill: true });
    expect(lesson.hideFill).toBe(true);
    const hidden = normalizeCustomGrammarLesson(lesson)!;
    expect(toPlayableGrammarLesson(hidden).availableModes).toMatchObject({ quiz: true, fill: false });
    expect(lessonToForm(hidden).hideFill).toBe(true);
    expect(formToLesson(form).lesson).not.toHaveProperty('hideFill');
  });
});

describe('rows that are not finished', () => {
  it('skips empty rows without a word, and says which rows are half written', () => {
    const { lesson, incomplete } = formToLesson({
      ...emptyGrammarForm(GRAMMAR_LEVELS[0]),
      title: 'X',
      choice: [
        { question: '', answer: '', wrong: ['', ''] },
        { question: 'Q', answer: 'a', wrong: ['', ''] },
        { question: 'Q', answer: 'a', wrong: ['a', 'b'] },
      ],
      trueFalse: [{ statement: '  ', isTrue: true }],
      fill: [{ sentence: 'No gap here', answer: 'x' }],
      reorder: [{ blocks: '' }, { blocks: 'Alone' }, { blocks: 'Birds / fly.' }],
      translate: [{ prompt: 'Salut', answer: '', extras: '' }],
    });
    expect(incomplete).toEqual({ choice: [2], trueFalse: [], fill: [1], reorder: [2], translate: [1] });
    expect(lesson.exercises).toEqual([{ question: 'Q', answer: 'a', options: ['a', 'b'] }]);
    expect(lesson.reorderExercises).toHaveLength(1);
    expect(lesson.translateExercises).toEqual([]);
  });

  it('keeps the topic empty in the form when it was the default, and gives a new lesson an id', () => {
    const { lesson } = formToLesson({ ...emptyGrammarForm(GRAMMAR_LEVELS[0]), title: 'X', fill: [{ sentence: 'A ___ b.', answer: 'c' }] });
    expect(lesson.id).toMatch(/^gram-\d+$/);
    expect(lessonToForm(normalizeCustomGrammarLesson(lesson)!).topic).toBe('');
  });
});

describe('a lesson that only has reorder sentences', () => {
  const lesson = normalizeCustomGrammarLesson({
    id: 'gram-order',
    title: 'Building a sentence',
    reorderExercises: [
      { words: ['Birds', 'fly.'] },
      { words: ['We', 'play', 'football', 'in the park', 'on Tuesdays.'], answer: 'ignored' },
      { words: ['Only one'] },
    ],
  })!;

  it('is accepted, and the answer is always the blocks in order', () => {
    expect(lesson.reorderExercises.map((exercise) => exercise.answer)).toEqual(['Birds fly.', 'We play football in the park on Tuesdays.']);
    expect(lesson.exercises).toEqual([]);
  });

  it('offers Reorder and nothing else: no Quiz tab, no fill, no translate', () => {
    const playable = toPlayableGrammarLesson(lesson);
    expect(playable.availableModes).toEqual({ quiz: false, fill: false, reorder: true, translate: false });
    expect(playable.exercises).toHaveLength(2);
    expect(playable.exercises.every((exercise: any) => exercise.type === 'reorder' && exercise.reorderWordBank.length === exercise.words.length)).toBe(true);
  });

  it('does not make reorder sentences from translation answers unless it is asked to', () => {
    const withTranslate = normalizeCustomGrammarLesson({
      ...lesson,
      translateExercises: [{ prompt: 'Je peux nager.', answer: 'I can swim.' }],
    })!;
    const without = toPlayableGrammarLesson(withTranslate);
    expect(without.exercises.filter((exercise: any) => exercise.type === 'reorder')).toHaveLength(2);
    expect(toPlayableGrammarLesson({ ...withTranslate, reorder: true }).exercises.filter((exercise: any) => exercise.type === 'reorder')).toHaveLength(3);
  });

  it('keeps a lesson that has nothing to practise on the Quiz tab it always had', () => {
    const textOnly = normalizeCustomGrammarLesson({ id: 'gram-text', title: 'Text', cards: [{ paragraph: 'Only reading.' }] })!;
    expect(toPlayableGrammarLesson(textOnly).availableModes).toMatchObject({ quiz: true, fill: false, reorder: false, translate: false });
  });
});
