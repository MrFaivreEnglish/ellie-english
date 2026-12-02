import fs from 'fs';
import path from 'path';

import { GRAMMAR_LEVELS } from '../content/lessons/grammarRegistry';
import { GRAMMAR_LIMITS, normalizeCustomGrammarLesson } from '../features/grammar/customGrammar';
import { EDIT_LIMITS, parseChapterEdits, parseLessonEdits } from '../features/lessons/builtInEditsSchema';

// The class-packs function is one file pasted into Supabase, so it keeps its own copy of the rules for the
// owner's edits and for grammar lessons. This runs that copy and checks it gives the same answers as the app.
const loadServerRules = () => {
  const ts = require('typescript');
  const source = fs.readFileSync(path.join(__dirname, '../supabase/functions/class-packs/index.ts'), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf('const EDIT_LIMITS');
  const end = source.indexOf('Deno.serve(');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);

  const names = [
    'EDIT_LIMITS',
    'GRAMMAR_LEVELS',
    'GRAMMAR_LIMITS',
    'parseChapterEdits',
    'parseLessonEdits',
    'normalizeGrammarLesson',
  ];
  const code = ts.transpileModule(source.slice(start, end) + `\nreturn { ${names.join(', ')} };`, {
    compilerOptions: { target: 'ES2020', module: 'None' },
  }).outputText;
  // eslint-disable-next-line no-new-func
  return new Function(code)() as Record<string, any>;
};

const server = loadServerRules();

describe('the server and the app read the owner’s edits the same way', () => {
  it('use the same limits and levels', () => {
    expect(server.EDIT_LIMITS).toEqual(EDIT_LIMITS);
    expect(server.GRAMMAR_LEVELS).toEqual(GRAMMAR_LEVELS);
    const { lessons, ...shared } = GRAMMAR_LIMITS as Record<string, number>;
    expect(lessons).toBe(server.GRAMMAR_LIMITS.lessons);
    expect(server.GRAMMAR_LIMITS).toEqual({ ...shared, lessons });
  });

  const chapterInputs: unknown[] = [
    { a: { title: ' New ', url: 'javascript:alert(1)', hidden: true, junk: 1 }, b: { url: 'https://digipad.app/x' }, d: {}, e: 'x' },
    { c: { appLinks: [{ target: 'vocabulary', lessonTitle: 'Weather' }, { target: 'vocabulary', lessonTitle: 'Weather' }, { target: 'nonsense', lessonTitle: 'x' }, {}] } },
    { f: { appLinks: [] }, g: { appLinks: Array.from({ length: 30 }, (_, i) => ({ target: 'grammar', lessonTitle: `L${i}`, lessonId: String(i) })) } },
    [],
    null,
    'text',
  ];

  it.each(chapterInputs.map((input, index) => [index, input]))('chapter edits, input %i', (_index, input) => {
    expect(server.parseChapterEdits(input)).toEqual(parseChapterEdits(input));
  });

  const lessonInputs: any[] = [
    {
      vocabulary: {
        '31': { difficulty: 7, imageUrl: 'http://x/y.png', thumbnailUrl: 'https://x/t.webp', flashcards: [{ english: 'a', french: '' }] },
        '32': { hidden: true },
        '33': { title: ' Fixed ', description: 'd', difficulty: 2, flashcards: [{ english: ' cat ', french: 'chat', group: ' Home ' }, { english: 'dog', french: 'chien' }] },
      },
      grammar: { '1': { title: 'Present simple, fixed', imageUrl: 'https://x/g.webp', flashcards: [1] }, '2': { hidden: true }, '3': {} },
    },
    // Lessons kept for the original Ellie: only a true flag counts, alone or with other changes.
    {
      vocabulary: { '40': { ownerOnly: true }, '41': { ownerOnly: 'yes' }, '42': { ownerOnly: true, hidden: true, title: 'X' }, '43': { ownerOnly: false } },
      grammar: { '1': { ownerOnly: true }, '2': { ownerOnly: 1 } },
    },
    // Moved and ordered lessons: a level needs its topic, a place is a whole number from 1 to 999.
    {
      vocabulary: { '50': { category: ' Food ', position: 2 }, '51': { position: 0 }, '52': { position: 1.5, category: '' }, '53': { position: '3' } },
      grammar: { '1': { level: 'L', topic: 'T', position: 1 }, '2': { topic: 'T only' }, '3': { position: 1000 } },
    },
    { vocabulary: 'nope', grammar: [] },
    null,
  ];

  it.each(lessonInputs.map((input, index) => [index, input]))('lesson edits, input %i', (_index, input) => {
    expect(server.parseLessonEdits(input)).toEqual(parseLessonEdits(input));
  });
});

describe('the server and the app read a grammar lesson the same way', () => {
  const strip = (lesson: any) => {
    if (!lesson) return lesson;
    const { createdAt, updatedAt, ...rest } = lesson;
    return rest;
  };

  const lessons: any[] = [
    {
      id: 'gram-1',
      title: ' Can ',
      level: GRAMMAR_LEVELS[1],
      topic: 'Modals',
      reorder: true,
      imageUrl: 'https://x/can.webp',
      cards: [
        { eyebrow: 'What I can do', paragraph: 'p', tip: 't', columns: [{ label: 'Subject + CAN', accent: 'teal', rows: ['I', 'You', ''] }], examples: [{ en: '**I can** swim', fr: 'Je sais nager' }, { en: 'I can fly', fr: 'x', correct: false }] },
        { subsections: [{ text: 'Rule', accent: 'purple', rows: ['a'] }] },
        {},
      ],
      exercises: [
        { question: 'She can swim.', answer: true },
        { question: 'Pick', answer: 'can', options: ['can', 'cans', 'can'] },
        { question: 'Pick', answer: 'can', options: ['cans', 'canned'] },
        { question: 'She ___ swim.', answer: 'can' },
        { question: 'No blank', answer: 'can' },
        { question: '', answer: 'x' },
      ],
      translateExercises: [
        { prompt: 'Je peux nager.', answer: 'I can swim.' },
        { prompt: 'Je peux.', answer: 'I can.', wordBank: ['I', 'can.', 'cat'] },
        { prompt: 'Je peux.', answer: 'I can.', wordBank: ['I'] },
        { prompt: '', answer: 'x' },
      ],
    },
    // Reorder sentences written as blocks: the answer is always the blocks in order, and one block is not a sentence.
    {
      id: 'gram-order',
      title: 'Building a sentence',
      reorderExercises: [
        { words: ['Birds', 'fly.'] },
        { words: [' We ', 'play', '', 'football', 'in the park', 'on Tuesdays.'], answer: 'ignored', question: 'ignored' },
        { words: ['Only one'] },
        { words: 'not a list' },
        { words: Array.from({ length: 45 }, (_, i) => `w${i}`) },
        null,
      ],
    },
    { id: 'gram-order-only', title: 'No title card, nothing else', reorderExercises: [{ words: ['x'] }] },
    // A genitive written as its own block belongs to the word before it.
    { id: 'gram-genitive', title: 'Genitive', reorderExercises: [{ words: ['Anna', "'s", 'pen', 'is black.'] }, { words: ['The', "'s", 'x'] }, { words: ['It', 'is', "Anna's."] }] },
    // Table rows made of several parts, side by side; a row with one part is just that text.
    {
      id: 'gram-pairs',
      title: 'Pairs',
      hideFill: true,
      cards: [
        {
          columns: [
            { label: 'Like', accent: 'teal', rows: [['Like', 'Do'], ['**Likes**', '', '**Does**'], ['Alone'], [''], [], 'Plain', ['a', 'b', 'c', 'd', 'e', 'f']] },
            { label: 'Nothing', rows: [[], ['']] },
          ],
        },
      ],
    },
    { id: 'gram-not-hidden', title: 'Not hidden', hideFill: 'yes', exercises: [{ question: 'She ___ swim.', answer: 'can' }] },
    { id: 'gram-2', title: 'Only a picture', imageUrl: 'http://not-https', level: 'nonsense' },
    { id: '', title: 'No id', cards: [{ paragraph: 'x' }] },
    null,
  ];

  it.each(lessons.map((lesson, index) => [index, lesson]))('lesson %i', (_index, lesson) => {
    const fromServer = strip(server.normalizeGrammarLesson(lesson, '2026-10-08T00:00:00Z'));
    const fromApp = strip(normalizeCustomGrammarLesson(lesson));
    expect(fromServer ?? null).toEqual(fromApp ?? null);
  });
});
