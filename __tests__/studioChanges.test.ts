import { summariseChanges, type PackDraft, type TeacherLesson } from '../features/packs/teacherPackLogic';

const lesson = (id: string, title = id): TeacherLesson => ({ id, title, category: 'Mine', flashcards: [] });

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'Class',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  ...patch,
});

describe('what changed since the last publish', () => {
  it('finds nothing in an untouched draft', () => {
    const summary = summariseChanges(draft({ lessons: [lesson('a')] }), draft({ lessons: [lesson('a')] }));
    expect(summary.vocabulary).toEqual({ added: 0, edited: 0, removed: 0 });
    expect(summary.details).toBe(false);
    expect(summary.builtIn).toBe(false);
  });

  it('counts lessons added, edited and removed', () => {
    const saved = draft({ lessons: [lesson('a'), lesson('b'), lesson('c')] });
    const next = draft({ lessons: [lesson('a'), lesson('b', 'Renamed'), lesson('d')] });
    expect(summariseChanges(saved, next).vocabulary).toEqual({ added: 1, edited: 1, removed: 1 });
  });

  it('counts library lessons picked and dropped, and class details', () => {
    const summary = summariseChanges(draft({ libraryIds: ['1', '2'] }), draft({ libraryIds: ['2', '3', '4'], welcome: 'Hi' }));
    expect(summary.library).toEqual({ added: 2, edited: 0, removed: 1 });
    expect(summary.details).toBe(true);
  });
});
