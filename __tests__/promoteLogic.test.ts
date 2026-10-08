const { toBundledVocabularyLesson, pascalCase, planPromotion, renderLessonFile, MARKER } = require('../scripts/promoteLogic');

const live = (id: string, title: string, pairs: Array<[string, string]> = [['cat', 'chat']]) => ({
  id,
  title,
  description: ' about animals ',
  imageUrl: 'https://example.com/a.webp',
  thumbnailUrl: 'https://example.com/t.webp',
  category: 'Animals',
  flashcards: pairs.map(([english, french]) => ({ english, french })),
  isCustom: true,
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-07T00:00:00Z',
  creditName: 'Someone',
});

// What the script finds on disk for a lesson it promoted before.
const onDisk = (lesson: any, module: string) => {
  const bundled = toBundledVocabularyLesson(lesson);
  return { module, id: bundled.id, source: renderLessonFile(bundled, module) };
};

describe('toBundledVocabularyLesson', () => {
  it('keeps only what a lesson file holds', () => {
    expect(toBundledVocabularyLesson(live('pack-1', ' Pets '))).toEqual({
      id: 'pack-1',
      title: 'Pets',
      description: 'about animals',
      imageUrl: 'https://example.com/a.webp',
      thumbnailUrl: 'https://example.com/t.webp',
      category: 'Animals',
      flashcards: [{ english: 'cat', french: 'chat' }],
    });
  });

  it('drops incomplete word pairs and refuses a lesson with nothing left', () => {
    const lesson = live('pack-2', 'Half', [['dog', 'chien'], ['bird', '']]);
    expect(toBundledVocabularyLesson(lesson).flashcards).toEqual([{ english: 'dog', french: 'chien' }]);
    expect(toBundledVocabularyLesson(live('pack-3', 'Empty', [['x', '']]))).toBeNull();
    expect(toBundledVocabularyLesson(live('', 'No id'))).toBeNull();
    expect(toBundledVocabularyLesson(null)).toBeNull();
  });

  it('files a lesson with no category under Custom and omits an empty thumbnail', () => {
    const bundled = toBundledVocabularyLesson({ ...live('pack-4', 'Plain'), category: '', thumbnailUrl: '' });
    expect(bundled.category).toBe('Custom');
    expect('thumbnailUrl' in bundled).toBe(false);
  });
});

describe('file names', () => {
  it('turns a title into a module name', () => {
    expect(pascalCase('Hello')).toBe('Hello');
    expect(pascalCase('hello there!')).toBe('HelloThere');
    expect(pascalCase('Été au café')).toBe('EteAuCafe');
    expect(pascalCase('3 little pigs')).toBe('Lesson3LittlePigs');
    expect(pascalCase('!!!')).toBe('Lesson');
  });
});

describe('planPromotion', () => {
  it('writes one file per new lesson, named after its title, newest first in the index', () => {
    const plan = planPromotion([live('pack-1', 'Hello'), live('pack-2', 'Test')], []);
    expect(plan.files.map((file: any) => file.module)).toEqual(['HelloVocab', 'TestVocab']);
    expect(plan.order).toEqual(['HelloVocab', 'TestVocab']);
    expect(plan.indexSource).toContain("import HelloVocab from '../vocabulary/HelloVocab';");
    expect(plan.indexSource).toContain('export const promotedVocabularyLessons');
    expect(plan.files[0].source.startsWith(MARKER)).toBe(true);
    expect(plan.files[0].source).toContain('export default HelloVocab;');
  });

  it('writes word lines the badge checker can read', () => {
    const { source } = planPromotion([live('pack-1', 'Hello', [['a "quote"', "l'été"]])], []).files[0];
    expect(source).toContain('{ english: "a \\"quote\\"", french: "l\'été" },');
  });

  it('keeps the file and the place of a lesson already promoted, and leaves it alone when unchanged', () => {
    const existing = [onDisk(live('pack-2', 'Test'), 'TestVocab'), onDisk(live('pack-1', 'Hello'), 'HelloVocab')];
    const plan = planPromotion([live('pack-1', 'Hello'), live('pack-2', 'Test')], existing);
    expect(plan.files).toEqual([]);
    expect(plan.unchanged).toHaveLength(2);
    expect(plan.order).toEqual(['TestVocab', 'HelloVocab']);
  });

  it('rewrites the same file when a lesson was corrected in Studio, even if its title changed', () => {
    const existing = [onDisk(live('pack-1', 'Hello'), 'HelloVocab')];
    const plan = planPromotion([live('pack-1', 'Hello again', [['cat', 'chat'], ['dog', 'chien']])], existing);
    expect(plan.updated).toHaveLength(1);
    expect(plan.files.map((file: any) => file.module)).toEqual(['HelloVocab']);
    expect(plan.files[0].source).toContain('Hello again');
  });

  it('never removes a promoted lesson that is no longer live', () => {
    const existing = [onDisk(live('pack-1', 'Hello'), 'HelloVocab')];
    expect(planPromotion([], existing).order).toEqual(['HelloVocab']);
  });

  it('gives two lessons with the same title different file names', () => {
    const plan = planPromotion([live('pack-1', 'Hello'), live('pack-2', 'Hello')], []);
    expect(plan.files.map((file: any) => file.module)).toEqual(['HelloVocab', 'HelloVocab2']);
  });

  it('counts the lessons it had to skip', () => {
    expect(planPromotion([live('pack-5', 'Empty', [['x', '']])], []).skipped).toBe(1);
  });
});

describe('planRemoval', () => {
  const { planRemoval } = require('../scripts/promoteLogic');
  const entries = [
    { ...onDisk(live('pack-1', 'Hello'), 'HelloVocab'), title: 'Hello' },
    { ...onDisk(live('pack-2', 'Hello again'), 'HelloAgainVocab'), title: 'Hello again' },
    { ...onDisk(live('pack-3', 'Test'), 'TestVocab'), title: 'Test' },
  ];

  it('finds a lesson by title, file name or id, ignoring case, and leaves the others in the index', () => {
    for (const query of ['test', 'TestVocab', 'pack-3']) {
      const plan = planRemoval(entries, query);
      expect(plan.match.module).toBe('TestVocab');
      expect(plan.order).toEqual(['HelloVocab', 'HelloAgainVocab']);
      expect(plan.indexSource).not.toContain('TestVocab');
    }
  });

  it('prefers an exact match over a partial one', () => {
    expect(planRemoval(entries, 'hello').match.module).toBe('HelloVocab');
  });

  it('asks for more detail when a partial match is ambiguous, and refuses an unknown or empty request', () => {
    expect(planRemoval(entries, 'ell').error).toMatch(/matches 2 lessons/);
    expect(planRemoval(entries, 'zzz').error).toMatch(/No promoted lesson/);
    expect(planRemoval(entries, '  ').error).toMatch(/Say which lesson/);
  });
});

describe('card pictures saved in the app', () => {
  const { thumbnailFileName, THUMBNAIL_DIR } = require('../scripts/promoteLogic');

  it('names the picture after the lesson file, with the right extension', () => {
    expect(thumbnailFileName('HelloVocab', 'https://x.y/a/b.webp')).toBe('HelloVocab.webp');
    expect(thumbnailFileName('HelloVocab', 'https://x.y/a/b.JPEG?x=1')).toBe('HelloVocab.jpg');
    expect(thumbnailFileName('HelloVocab', 'https://x.y/a/b', 'image/png; charset=x')).toBe('HelloVocab.png');
    expect(thumbnailFileName('HelloVocab', 'https://x.y/a/b', 'text/html')).toBeNull();
  });

  it('points the lesson file at the saved picture and keeps the hosted address as its source', () => {
    const plan = planPromotion([live('pack-1', 'Hello')], [], { 'pack-1': 'HelloVocab.webp' });
    const { source } = plan.files[0];
    expect(source).toContain(`thumbnail: require('../../${THUMBNAIL_DIR}/HelloVocab.webp'),`);
    expect(source).toContain('thumbnailUrl: "https://example.com/t.webp",');
  });

  it('writes no local picture when none was saved', () => {
    expect(planPromotion([live('pack-1', 'Hello')], []).files[0].source).not.toContain('require(');
  });

  it('rewrites a lesson promoted before pictures were saved, so it picks up its local picture', () => {
    const existing = [onDisk(live('pack-1', 'Hello'), 'HelloVocab')];
    const plan = planPromotion([live('pack-1', 'Hello')], existing, { 'pack-1': 'HelloVocab.webp' });
    expect(plan.updated).toHaveLength(1);
  });
});

describe('groups and difficulty in a promoted file', () => {
  const grouped = {
    ...live('pack-9', 'Holidays'),
    difficulty: 2,
    flashcards: [
      { english: 'to sing', french: 'chanter', group: 'Hobbies' },
      { english: 'to swim', french: 'nager', group: 'On holidays' },
      { english: 'to dance', french: 'danser', group: 'Hobbies' },
    ],
  };

  it('writes titled groups, in first-appearance order, and the rating', () => {
    const { source } = planPromotion([grouped], []).files[0];
    expect(source).toContain('difficulty: 2,');
    expect(source.indexOf('category: "Hobbies"')).toBeLessThan(source.indexOf('category: "On holidays"'));
    expect(source).toContain('{ english: "to dance", french: "danser" },');
    expect(source).not.toContain('group:');
  });

  it('keeps a flat word list flat and writes no rating when there is none', () => {
    const { source } = planPromotion([live('pack-1', 'Hello')], []).files[0];
    expect(source).not.toContain('difficulty');
    expect(source).toContain('flashcards: [\n    { english: "cat", french: "chat" },');
  });

  it('ignores a rating outside 1 to 3', () => {
    expect(toBundledVocabularyLesson({ ...live('pack-1', 'X'), difficulty: 7 }).difficulty).toBeUndefined();
  });
});

describe('never overwriting a built-in lesson file', () => {
  it('gives a lesson titled like an existing file a different file name', () => {
    const plan = planPromotion([live('pack-1', 'Weather')], [], {}, ['WeatherVocab', 'ActivityVocab']);
    expect(plan.files.map((file: any) => file.module)).toEqual(['WeatherVocab2']);
    expect(plan.files[0].source).toContain('const WeatherVocab2 = {');
    expect(plan.indexSource).toContain("import WeatherVocab2 from '../vocabulary/WeatherVocab2';");
  });

  it('keeps the file a promoted lesson already has, even if a built-in file now has its name', () => {
    const existing = [onDisk(live('pack-1', 'Hello'), 'HelloVocab')];
    const plan = planPromotion([live('pack-1', 'Hello')], existing, {}, ['HelloVocab']);
    expect(plan.files).toEqual([]);
    expect(plan.moduleById['pack-1']).toBe('HelloVocab');
  });
});
