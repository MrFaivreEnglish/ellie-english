// A grammar lesson and a chapter promoted from Studio, as the files hold them.
jest.mock('../content/lessons/promotedGrammar', () => ({
  promotedGrammarLessons: [
    {
      id: 'gram-promoted',
      title: 'Promoted modal',
      description: '',
      level: '🌿 Developing',
      topic: 'Brand new topic',
      reorder: false,
      cards: [{ paragraph: 'Use it.' }],
      exercises: [{ question: 'It is true.', answer: true }],
      translateExercises: [],
    },
    {
      id: 'gram-promoted-2',
      title: 'Second promoted',
      level: '🌿 Developing',
      topic: 'Brand new topic',
      cards: [{ paragraph: 'More.' }],
      exercises: [{ question: 'It is false.', answer: false }],
      translateExercises: [],
    },
  ],
}));
jest.mock('../content/lessons/promotedChapters.json', () => [
  { id: 'c-1', categoryTitle: '6e', title: 'Promoted chapter', url: 'https://digipad.app/p/1', position: 900 },
  { id: 'c-2', categoryTitle: '6e', title: 'Second', url: 'https://digipad.app/p/2', position: 901 },
  { id: '', title: 'Broken' },
]);

import { buildGrammarCatalog } from '../features/grammar/customGrammarStorage';
import { emptyBuiltInEdits } from '../features/lessons/builtInEditsSchema';
import { combineChapters, promotedChapters } from '../features/lessons/promotedChapters';
import { normalizeCustomGrammarLesson, toPlayableGrammarLesson } from '../features/grammar/customGrammar';

const find = (catalog: ReturnType<typeof buildGrammarCatalog>, id: string) => catalog.lessons.find((lesson: any) => lesson.id === id);

describe('grammar lessons promoted into the app', () => {
  it('are listed under their level and topic, which is created when it does not exist', () => {
    const catalog = buildGrammarCatalog([], emptyBuiltInEdits());
    const level = catalog.categories.find((entry) => entry.group === '🌿 Developing')!;
    const topic = level.subcategories.find((sub) => sub.title === 'Brand new topic')!;
    expect(topic.lessons.map((lesson: any) => lesson.id)).toEqual(['gram-promoted', 'gram-promoted-2']);
    // Two lessons in a topic make a mixed practice, like the built-in topics.
    expect(topic.mixedLesson).toBeTruthy();
    expect(find(catalog, 'gram-promoted')).toMatchObject({ isCustom: true, availableModes: { quiz: true } });
  });

  it('can be hidden or renamed with the owner’s edits', () => {
    const edits = { ...emptyBuiltInEdits(), grammar: { 'gram-promoted': { hidden: true }, 'gram-promoted-2': { title: 'Renamed' } } };
    const catalog = buildGrammarCatalog([], edits);
    expect(find(catalog, 'gram-promoted')).toBeUndefined();
    expect(find(catalog, 'gram-promoted-2')).toMatchObject({ title: 'Renamed' });
  });

  it('are replaced by a Studio lesson with the same id (a correction before the next promote)', () => {
    const live = toPlayableGrammarLesson(
      normalizeCustomGrammarLesson({
        id: 'gram-promoted',
        title: 'Corrected title',
        level: '🌿 Developing',
        topic: 'Brand new topic',
        cards: [{ paragraph: 'Fixed.' }],
        exercises: [],
        translateExercises: [],
      })!
    );
    const catalog = buildGrammarCatalog([live], emptyBuiltInEdits());
    expect(find(catalog, 'gram-promoted')).toMatchObject({ title: 'Corrected title' });
    expect(catalog.lessons.filter((lesson: any) => lesson.id === 'gram-promoted')).toHaveLength(1);
  });

  it('keep a reorder-only lesson reorder-only, with no Quiz tab', () => {
    const lesson = toPlayableGrammarLesson(
      normalizeCustomGrammarLesson({ id: 'gram-order', title: 'Order', topic: 'Brand new topic', level: '🌿 Developing', reorderExercises: [{ words: ['Birds', 'fly.'] }] })!
    );
    const catalog = buildGrammarCatalog([lesson], emptyBuiltInEdits());
    expect(find(catalog, 'gram-order')).toMatchObject({ availableModes: { quiz: false, reorder: true, fill: false, translate: false } });
  });

  it('leave the built-in lessons where they were', () => {
    const catalog = buildGrammarCatalog([], emptyBuiltInEdits());
    expect(catalog.lessons.length).toBeGreaterThan(40);
    expect(find(catalog, '21')).toMatchObject({ title: 'Can' });
  });
});

describe('chapters promoted into the app', () => {
  it('are read like chapters from Studio, and a broken entry is dropped', () => {
    expect(promotedChapters.map((chapter) => chapter.id)).toEqual(['c-1', 'c-2']);
    expect(promotedChapters[0]).toMatchObject({ isCustom: true, categoryTitle: '6e', position: 900, url: 'https://digipad.app/p/1' });
  });

  it('are replaced by a chapter from Studio with the same id, and stay in the owner’s order', () => {
    const live = { ...promotedChapters[0], title: 'Corrected', position: 902 };
    const combined = combineChapters(promotedChapters, [live]);
    expect(combined.map((chapter) => chapter.title)).toEqual(['Second', 'Corrected']);
    expect(combineChapters(promotedChapters, []).map((chapter) => chapter.id)).toEqual(['c-1', 'c-2']);
  });
});
