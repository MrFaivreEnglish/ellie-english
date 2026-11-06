const {
  adjustedGrammarLessons,
  adjustedVocabularyLessons,
  planGrammarPromotion,
  planPromotion,
  readPromotedFile,
  renderGrammarFile,
  renderLessonFile,
  toBundledGrammarLesson,
  toBundledVocabularyLesson,
} = require('../scripts/promoteLogic');

const live = {
  id: 'pack-1',
  title: 'Pets',
  description: 'Animals at home',
  imageUrl: 'https://example.com/pets.webp',
  thumbnailUrl: 'https://example.com/pets-thumb.webp',
  category: 'Animals',
  difficulty: 2,
  flashcards: [
    { english: 'cat', french: 'chat', group: 'Home' },
    { english: 'cow', french: 'vache', group: 'Farm' },
  ],
};

// What readExisting finds on disk for a lesson promoted before.
const onDisk = (lesson: any, module = 'PetsVocab', thumbnail = '') => ({
  id: lesson.id,
  module,
  source: renderLessonFile(toBundledVocabularyLesson(lesson), module, thumbnail),
});

describe('promoted lesson files are read back', () => {
  it('gives the lesson the file was made from, picture and groups included', () => {
    const file = readPromotedFile(onDisk(live, 'PetsVocab', 'pets.webp').source);
    expect(file).toMatchObject({ id: 'pack-1', title: 'Pets', category: 'Animals', difficulty: 2, thumbnailUrl: 'https://example.com/pets-thumb.webp' });
    expect(file.flashcards).toEqual([
      { category: 'Home', words: [{ english: 'cat', french: 'chat' }] },
      { category: 'Farm', words: [{ english: 'cow', french: 'vache' }] },
    ]);
  });

  it('gives nothing for a file that is not in the shape promote writes', () => {
    expect(readPromotedFile('export default 3;')).toBeNull();
    expect(readPromotedFile('')).toBeNull();
    expect(readPromotedFile('\nconst X = { broken: ;\n};\n\nexport default X;')).toBeNull();
  });
});

describe('adjusting a promoted vocabulary lesson in Studio', () => {
  const existing = [onDisk(live, 'PetsVocab', 'pets.webp')];

  it('writes the adjustment into the file: a new title, fixed words, a rating', () => {
    const adjusted = adjustedVocabularyLessons(existing, {
      'pack-1': { title: 'Pets and farm', difficulty: 3, flashcards: [{ english: 'dog', french: 'chien', group: 'Home' }, { english: 'hen', french: 'poule', group: 'Farm' }] },
    });
    expect(adjusted).toHaveLength(1);
    const plan = planPromotion(adjusted, existing, { 'pack-1': 'pets.webp' });
    expect(plan.updated.map((lesson: any) => lesson.title)).toEqual(['Pets and farm']);
    expect(plan.files).toHaveLength(1);
    expect(plan.files[0].module).toBe('PetsVocab');
    const written = plan.files[0].source;
    expect(written).toContain('title: "Pets and farm"');
    expect(written).toContain('difficulty: 3');
    expect(written).toContain('english: "dog"');
    expect(written).not.toContain('english: "cat"');
    // what the edit did not touch stays
    expect(written).toContain('description: "Animals at home"');
    expect(written).toContain('category: "Animals"');
  });

  it('keeps the card picture the file already holds when the picture was not adjusted', () => {
    const [lesson] = adjustedVocabularyLessons(existing, { 'pack-1': { title: 'Pets and farm' } });
    expect(lesson.thumbnailUrl).toBe('https://example.com/pets-thumb.webp');
    const plan = planPromotion([lesson], existing, { 'pack-1': 'pets.webp' });
    expect(plan.files[0].source).toContain("thumbnail: require('../../assets/thumbnails/promoted/pets.webp')");
  });

  it('changes nothing when the adjustment says what the file already says', () => {
    const adjusted = adjustedVocabularyLessons(existing, { 'pack-1': { title: 'Pets', description: 'Animals at home' } });
    const plan = planPromotion(adjusted, existing, { 'pack-1': 'pets.webp' });
    expect(plan.files).toEqual([]);
    expect(plan.unchanged).toHaveLength(1);
  });

  it('leaves out a lesson that is only hidden or kept for the owner: those stay edits', () => {
    expect(adjustedVocabularyLessons(existing, { 'pack-1': { hidden: true } })).toEqual([]);
    expect(adjustedVocabularyLessons(existing, { 'pack-1': { ownerOnly: true } })).toEqual([]);
    expect(adjustedVocabularyLessons(existing, {})).toEqual([]);
    expect(adjustedVocabularyLessons(existing, undefined)).toEqual([]);
  });

  it('ignores an edit for a lesson that was never promoted, and a file it cannot read', () => {
    expect(adjustedVocabularyLessons(existing, { 'someone-else': { title: 'X' } })).toEqual([]);
    expect(adjustedVocabularyLessons([{ id: 'pack-1', module: 'Bad', source: 'nope' }], { 'pack-1': { title: 'X' } })).toEqual([]);
  });

  it('is stable: writing the adjusted file and adjusting again changes nothing more', () => {
    const edit = { 'pack-1': { title: 'Pets and farm', flashcards: [{ english: 'dog', french: 'chien' }] } };
    const first = planPromotion(adjustedVocabularyLessons(existing, edit), existing, { 'pack-1': 'pets.webp' });
    const afterwards = [{ id: 'pack-1', module: 'PetsVocab', source: first.files[0].source }];
    const second = planPromotion(adjustedVocabularyLessons(afterwards, edit), afterwards, { 'pack-1': 'pets.webp' });
    expect(second.files).toEqual([]);
  });
});

describe('adjusting a promoted grammar lesson in Studio', () => {
  const grammar = toBundledGrammarLesson({
    id: 'g1',
    title: 'Can',
    description: 'Ability',
    imageUrl: 'https://example.com/can.webp',
    level: 'Essentials',
    topic: 'Modals',
    cards: [{ eyebrow: 'Use', paragraph: 'Use can for abilities.' }],
    exercises: [{ question: 'She can swim.', answer: true }],
    translateExercises: [],
  });
  const existing = [{ id: 'g1', module: 'CanGrammar', source: renderGrammarFile(grammar, 'CanGrammar') }];

  it('writes a new title, description or picture into the file and keeps the cards and exercises', () => {
    const adjusted = adjustedGrammarLessons(existing, { g1: { title: 'Can (ability)', description: 'What you can do' } });
    const plan = planGrammarPromotion(adjusted, existing);
    expect(plan.updated.map((lesson: any) => lesson.title)).toEqual(['Can (ability)']);
    const written = plan.files[0].source;
    expect(written).toContain('title: "Can (ability)"');
    expect(written).toContain('description: "What you can do"');
    expect(written).toContain('Use can for abilities.');
    expect(written).toContain('She can swim.');
    expect(written).toContain('imageUrl: "https://example.com/can.webp"');
  });

  it('carries a reorder list into the file, and leaves it out when there is none', () => {
    const reorderExercises = [{ type: 'reorder', question: 'Put the words in order.', words: ['Birds', 'fly.'], answer: 'Birds fly.' }];
    const withReorder = toBundledGrammarLesson({ id: 'g2', title: 'Order', reorderExercises });
    expect(withReorder.reorderExercises).toEqual(reorderExercises);
    expect(renderGrammarFile(withReorder, 'OrderGrammar')).toContain('words: [');
    // A lesson with only reorder sentences is a lesson; one promoted before reorder lists existed is unchanged.
    expect(toBundledGrammarLesson({ id: 'g3', title: 'Old', cards: [{ paragraph: 'p' }] })).not.toHaveProperty('reorderExercises');
  });

  it('changes nothing for a hide, a lock, or a title that is already the file’s', () => {
    expect(adjustedGrammarLessons(existing, { g1: { hidden: true } })).toEqual([]);
    expect(adjustedGrammarLessons(existing, { g1: { ownerOnly: true } })).toEqual([]);
    expect(planGrammarPromotion(adjustedGrammarLessons(existing, { g1: { title: 'Can' } }), existing).files).toEqual([]);
  });
});
