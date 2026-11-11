import { useState } from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.github.io/ellie/',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
}));

import { GRAMMAR_LEVELS, grammarCategories } from '../content/lessons/grammarRegistry';
import { emptyBuiltInEdits } from '../features/lessons/builtInEditsSchema';
import { buildGrammarCatalog } from '../features/grammar/customGrammarStorage';
import { lessonCategories } from '../content/lessons/chapterData';
import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../content/lessons/promotedVocabulary';
import { makeChapterEditId } from '../features/lessons/builtInEditsSchema';
import { builtInWordsOf } from '../features/packs/builtInEditHelpers';
import { ChaptersPage } from '../features/packs/StudioChapters';
import { LibraryPicker } from '../features/packs/StudioSections';
import { KeptForOwnerProvider } from '../features/packs/studioOwnerOnly';
import { GrammarPage } from '../features/packs/StudioGrammar';
import { OverviewPage } from '../features/packs/StudioOverview';
import { VocabularyPage } from '../features/packs/StudioVocabulary';
import { StudioTextProvider } from '../features/packs/studioText';
import type { EditorHandle } from '../features/packs/studioEditor';
import type { PackDraft, TeacherChapter, TeacherLesson } from '../features/packs/teacherPackLogic';

jest.setTimeout(30000);

const baseDraft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: '',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  grammarLessons: [],
  builtInEdits: { chapters: {}, vocabulary: {}, grammar: {} },
  ...patch,
});

const lesson = (id: string, title: string, extra: Partial<TeacherLesson> = {}): TeacherLesson => ({ id, title, category: 'Class lessons', flashcards: [{ english: 'a', french: 'b' }], ...extra });
const chapter = (id: string, title: string, extra: Partial<TeacherChapter> = {}): TeacherChapter => ({ id, categoryTitle: '6e', title, url: 'https://digipad.app/x', ...extra });

// A page with its draft kept the way the screen keeps it, and the open editor's handle (what the bottom bar reads).
let latest: PackDraft = baseDraft();
let handle: EditorHandle | null = null;
let apply: (patch: Partial<PackDraft>) => void = () => {};

function Harness({ page: Page, initial, extra }: { page: any; initial: PackDraft; extra?: object }) {
  const [draft, setDraft] = useState<PackDraft>(initial);
  const [query, setQuery] = useState('');
  latest = draft;
  apply = (patch) => setDraft((current) => ({ ...current, ...patch }));
  return (
    <Page
      draft={draft}
      onChange={apply}
      accent="#0B6BCB"
      ownerMode
      onEditStart={() => {}}
      register={(next: EditorHandle | null) => {
        handle = next;
      }}
      newRequest={false}
      onNewHandled={() => {}}
      query={query}
      onQueryChange={setQuery}
      showNewButton
      {...extra}
    />
  );
}

const show = (page: any, initial: PackDraft = baseDraft(), extra?: object) =>
  render(
    <StudioTextProvider>
      <Harness page={page} initial={initial} extra={extra} />
    </StudioTextProvider>
  );

// What the bar's "Save draft" does: the editor hands back what changed, and the screen applies it.
const saveDraft = () => {
  const patch = handle?.save();
  expect(patch).toBeTruthy();
  act(() => apply(patch as Partial<PackDraft>));
};

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});
beforeEach(() => {
  handle = null;
  // Confirmations (restore the original, discard a draft): the owner says yes.
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === 'Continue')?.onPress?.();
  });
});
afterEach(() => jest.restoreAllMocks());

const plural = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

// Ellie's grammar as the Grammar page lists it: the built-in lessons and the ones promoted from Studio.
// Counts taken from here stay right as more lessons are promoted.
const ellieGrammar = buildGrammarCatalog([], emptyBuiltInEdits()).categories as typeof grammarCategories;

// ---- Grammar -------------------------------------------------------------------------------------

describe('Grammar page', () => {
  const topic = ellieGrammar.flatMap((level) => level.subcategories).find((sub) => sub.lessons.filter((item: any) => item.id != null).length >= 2)!;
  const items = topic.lessons.filter((item: any) => item.id != null);
  const target: any = items[0];

  it('says there is nothing written yet, and the button opens an empty editor with the way back', () => {
    const { getByText, getAllByText } = show(GrammarPage);
    expect(getByText("You haven't written a grammar lesson yet")).toBeTruthy();
    fireEvent.press(getByText('Write your first lesson'));
    expect(getAllByText('New grammar lesson').length).toBeGreaterThan(0);
    expect(getByText('All grammar lessons')).toBeTruthy();
  });

  it('tells the bar there is a draft only once something is typed, and why it cannot be saved yet', () => {
    const { getByText, getByLabelText } = show(GrammarPage);
    fireEvent.press(getByText('Write your first lesson'));
    expect(handle?.meta).toMatchObject({ dirty: false, context: 'grammar' });
    fireEvent.press(getByText('Add a multiple-choice question'));
    fireEvent.changeText(getByLabelText('Question, Exercise 1'), 'A question with no answer');
    expect(handle?.meta.dirty).toBe(true);
    expect(handle?.meta.canSave).toBe(false);
    expect(handle?.meta.blockedReason).toBe('Give the lesson a title.');
    expect(handle?.save()).toBeNull();
  });

  it('says which exercise is half written, and saves once it is finished', () => {
    const { getByText, getByLabelText } = show(GrammarPage);
    fireEvent.press(getByText('Write your first lesson'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Half');
    fireEvent.press(getByText('Add a sentence to reorder'));
    fireEvent.changeText(getByLabelText('Blocks, separated by /, Reorder 1'), 'Birds');
    expect(handle?.meta.canSave).toBe(false);
    expect(handle?.meta.blockedReason).toBe('Reorder, exercise 1: fill in every field.');

    fireEvent.changeText(getByLabelText('Blocks, separated by /, Reorder 1'), 'Birds / fly.');
    expect(handle?.meta.canSave).toBe(true);
    saveDraft();
    expect(latest.grammarLessons![0].reorderExercises).toEqual([{ type: 'reorder', question: 'Put the words in order.', words: ['Birds', 'fly.'], answer: 'Birds fly.' }]);
  });

  it('writes a lesson from sections and one row per exercise, stored the way the app reads it', () => {
    const { getByText, getByLabelText } = show(GrammarPage);
    fireEvent.press(getByText('Write your first lesson'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Can');
    fireEvent.press(getByText(GRAMMAR_LEVELS[1]));
    fireEvent.changeText(getByLabelText('Topic'), 'Modals');

    fireEvent.press(getByText('Add a section'));
    fireEvent.changeText(getByLabelText('Section title, Section 1'), 'What I can do');
    fireEvent.changeText(getByLabelText('Explanation, Section 1'), 'Use can for abilities.');
    fireEvent.press(getByLabelText('Add a table, Section 1'));
    fireEvent.changeText(getByLabelText('Table lines (one per line, | between the parts of a line), Section 1, Table 1'), 'I\nYou');
    fireEvent.press(getByLabelText('Add an example, Section 1'));
    fireEvent.changeText(getByLabelText('English, Section 1, Examples 1'), 'I can swim.');
    fireEvent.changeText(getByLabelText('French, Section 1, Examples 1'), 'Je sais nager.');

    fireEvent.press(getByText('Add a true or false statement'));
    fireEvent.changeText(getByLabelText('Statement, True or false 1'), 'She can swim.');
    fireEvent.press(getByText('Add a sentence with a gap'));
    fireEvent.changeText(getByLabelText('Sentence, with ___ where the word is missing, Fill the gap 1'), 'She ___ swim.');
    fireEvent.changeText(getByLabelText('Missing word, Fill the gap 1'), 'can');
    fireEvent.press(getByText('Add a sentence to reorder'));
    fireEvent.changeText(getByLabelText('Blocks, separated by /, Reorder 1'), 'She / can swim / well.');
    fireEvent.press(getByText('Add an exercise'));
    fireEvent.changeText(getByLabelText('French sentence, Translate 1'), 'Je peux nager.');
    fireEvent.changeText(getByLabelText('English answer, Translate 1'), 'I can swim.');
    fireEvent.press(getByLabelText('Also practise reordering the words of my translations'));
    expect(handle?.meta).toMatchObject({ dirty: true, canSave: true });

    saveDraft();
    expect(latest.grammarLessons).toHaveLength(1);
    expect(latest.grammarLessons![0]).toMatchObject({ title: 'Can', level: GRAMMAR_LEVELS[1], topic: 'Modals', reorder: true });
    expect(latest.grammarLessons![0].exercises).toEqual([
      { question: 'She can swim.', answer: true },
      { question: 'She ___ swim.', answer: 'can', type: 'fill' },
    ]);
    expect(latest.grammarLessons![0].reorderExercises).toHaveLength(1);
    expect(latest.grammarLessons![0].reorderExercises[0]).toMatchObject({ words: ['She', 'can swim', 'well.'], answer: 'She can swim well.' });
    expect(latest.grammarLessons![0].translateExercises).toHaveLength(1);
    expect(latest.grammarLessons![0].cards[0].examples).toEqual([{ en: 'I can swim.', fr: 'Je sais nager.' }]);
    expect(latest.grammarLessons![0].cards[0].columns![0].rows).toEqual(['I', 'You']);
    // The editor closed: the list is back, with the lesson in it.
    expect(show(GrammarPage, latest).getByText('Can')).toBeTruthy();
  });

  it('adds several reorder sentences at once, or none at all when a line is wrong', () => {
    const { getByText, getAllByText, getByLabelText, queryByLabelText } = show(GrammarPage);
    fireEvent.press(getByText('Write your first lesson'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Order');
    // The third "Add several at once" belongs to the Reorder mode (Quiz, Fill the gap, Reorder, Translate).
    fireEvent.press(getAllByText('Add several at once')[2]);
    const box = () => getByLabelText(/^Add several at once: One sentence per line/);
    fireEvent.changeText(box(), 'Birds / fly.\nOnly one block');
    fireEvent.press(getByText('Add them'));
    expect(getByText('Not understood, line 2')).toBeTruthy();
    expect(queryByLabelText('Blocks, separated by /, Reorder 1')).toBeNull();

    fireEvent.changeText(box(), 'Birds / fly.\nWe / play / football / in the park.');
    fireEvent.press(getByText('Add them'));
    expect(getByLabelText('Blocks, separated by /, Reorder 2').props.value).toBe('We / play / football / in the park.');
    saveDraft();
    expect(latest.grammarLessons![0].reorderExercises).toHaveLength(2);
  });

  it('edits a lesson in place, reorders and removes it', () => {
    const { getByText, getByLabelText, queryByText } = show(GrammarPage);
    fireEvent.press(getByText('Write your first lesson'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'First');
    fireEvent.press(getByText('Add a true or false statement'));
    fireEvent.changeText(getByLabelText('Statement, True or false 1'), 'It is true.');
    saveDraft();
    const id = latest.grammarLessons![0].id;

    fireEvent.press(getByLabelText('Edit: First'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Renamed');
    saveDraft();
    expect(latest.grammarLessons).toHaveLength(1);
    expect(latest.grammarLessons![0]).toMatchObject({ id, title: 'Renamed' });

    fireEvent.press(getByLabelText('Remove: Renamed'));
    expect(latest.grammarLessons).toEqual([]);
    expect(queryByText('Renamed')).toBeNull();
  });

  it('lists Ellie’s lessons by topic, folded, with a count, and opens one to adjust it', () => {
    const { getByLabelText, getByText, queryByLabelText } = show(GrammarPage);
    const header = `${topic.title}, ${plural(items.length, 'lesson', 'lessons')}`;
    expect(queryByLabelText(`Adjust: ${target.title}`)).toBeNull();
    fireEvent.press(getByLabelText(header));
    fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
    expect(getByText(`Adjust: ${target.title}`)).toBeTruthy();
    fireEvent.changeText(getByLabelText('Lesson name'), 'A better name');
    expect(handle?.meta).toMatchObject({ dirty: true, canSave: true, context: 'grammar' });
    saveDraft();
    // Saved as a Studio lesson with the same id: the app shows it in place of Ellie's own.
    expect(latest.grammarLessons).toHaveLength(1);
    expect(latest.grammarLessons![0]).toMatchObject({ id: String(target.id), title: 'A better name' });
    expect(latest.builtInEdits!.grammar).toEqual({});
  });

  it('opens one of Ellie’s lessons as the students get it, and offers nothing to save until something changes', () => {
    const { getByLabelText, getByText } = show(GrammarPage);
    fireEvent.press(getByLabelText(`${topic.title}, ${plural(items.length, 'lesson', 'lessons')}`));
    fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
    expect(getByLabelText('Lesson name').props.value).toBe(String(target.title));
    expect(handle?.meta).toMatchObject({ dirty: false, canSave: true, context: 'grammar' });
    // It stays where it is: no level or topic to pick, and the way back to the list.
    expect(() => getByLabelText('Level')).toThrow();
    expect(getByText('All grammar lessons')).toBeTruthy();
  });

  it('lists an edited lesson of Ellie’s under Ellie’s lessons, not under the owner’s, and brings the original back', () => {
    const { getByLabelText, getByText, queryByLabelText } = show(GrammarPage);
    fireEvent.press(getByLabelText(`${topic.title}, ${plural(items.length, 'lesson', 'lessons')}`));
    fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Edited name');
    saveDraft();
    expect(getByText("You haven't written a grammar lesson yet")).toBeTruthy();
    expect(queryByLabelText('Edit: Edited name')).toBeNull();
    expect(getByText(/^Edited \(1\)/)).toBeTruthy();

    // Opening it again starts from the edited copy, not from the original.
    fireEvent.press(getByLabelText('Adjust: Edited name'));
    expect(getByLabelText('Lesson name').props.value).toBe('Edited name');
    fireEvent.press(getByText('All grammar lessons'));

    fireEvent.press(getByLabelText('Restore the original: Edited name'));
    expect(latest.grammarLessons).toEqual([]);
    expect(getByLabelText(`Adjust: ${target.title}`)).toBeTruthy();
  });

  it('hides a lesson from students, offers the original back after an edit, and only then shows the Edited filter', () => {
    const { getByLabelText, queryByText, getByText } = show(GrammarPage);
    expect(queryByText(/^Edited \(/)).toBeNull();
    fireEvent.press(getByLabelText(`${topic.title}, ${plural(items.length, 'lesson', 'lessons')}`));
    fireEvent.press(getByLabelText(`Hide from students: ${target.title}`));
    expect(latest.builtInEdits!.grammar[String(target.id)]).toEqual({ hidden: true });
    expect(getByText('Hidden (1)')).toBeTruthy();
    expect(queryByText(/^Edited \(/)).toBeNull();

    fireEvent.press(getByLabelText(`Show to students: ${target.title}`));
    expect(latest.builtInEdits!.grammar).toEqual({});

    fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Renamed');
    saveDraft();
    fireEvent.press(getByLabelText(`Restore the original: Renamed`));
    expect(latest.builtInEdits!.grammar).toEqual({});
  });

  it('chooses several to hide in one go, only among what the filter shows', () => {
    const { getByText, getByLabelText, getAllByRole } = show(GrammarPage);
    fireEvent.changeText(getByLabelText('Filter these lessons'), String(target.title));
    fireEvent.press(getByText('Select'));
    fireEvent.press(getByText('Select all'));
    const hide = getByText(/^Hide [0-9]+$/);
    fireEvent.press(hide);
    const hidden = Object.keys(latest.builtInEdits!.grammar);
    expect(hidden).toContain(String(target.id));
    expect(hidden.length).toBeLessThan(12);
    expect(getAllByRole('checkbox').length).toBeGreaterThan(0);
  });
});

// ---- Vocabulary ----------------------------------------------------------------------------------

describe('Vocabulary page', () => {
  it('says there is nothing yet, and offers the first word list', () => {
    const { getByText } = show(VocabularyPage);
    expect(getByText("You haven't added a word list yet")).toBeTruthy();
    fireEvent.press(getByText('Add your first word list'));
    expect(getByText('All vocabulary lessons')).toBeTruthy();
  });

  it('shows the words as the students will see them: groups, a live count, and a warning for each line that will not show', () => {
    const { getByText, getByLabelText, queryByText } = show(VocabularyPage);
    fireEvent.press(getByText('Add your first word list'));
    expect(getByText('0 words')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Words'), '# Vegetables\npea, pois\ncarrot, carotte\n# Fruit\napple, pomme\ncourgette,\nleek');
    expect(getByText('3 words · 2 groups')).toBeTruthy();
    expect(getByText('Vegetables')).toBeTruthy();
    expect(getByText('Fruit')).toBeTruthy();
    expect(getByText('pois')).toBeTruthy();
    expect(getByText('Line 6: "courgette" has no French word yet. It won\'t be shown to students.')).toBeTruthy();
    expect(getByText('Line 7: "leek" has no French word yet. It won\'t be shown to students.')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Words'), 'pea, pois');
    expect(queryByText(/has no French word yet/)).toBeNull();
    expect(getByText('1 word')).toBeTruthy();
  });

  it('keeps a comma inside the French side of a word', () => {
    const { getByText, getByLabelText } = show(VocabularyPage);
    fireEvent.press(getByText('Add your first word list'));
    fireEvent.changeText(getByLabelText('Words'), 'peas, pois, petits pois');
    expect(getByText('pois, petits pois')).toBeTruthy();
  });

  it('asks for a name, then words, before the draft can be saved, and stores the groups and the rating', () => {
    const { getByText, getByLabelText } = show(VocabularyPage);
    fireEvent.press(getByText('Add your first word list'));
    fireEvent.changeText(getByLabelText('Words'), '# Home\ncat, chat\n# Farm\ncow, vache');
    expect(handle?.meta).toMatchObject({ dirty: true, canSave: false, blockedReason: 'Add a title to continue.', context: 'lesson' });
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.press(getByText('★★'));
    expect(handle?.meta.canSave).toBe(true);
    saveDraft();
    expect(latest.lessons).toHaveLength(1);
    expect(latest.lessons[0]).toMatchObject({ title: 'Pets', difficulty: 2, category: 'Custom' });
    expect(latest.lessons[0].flashcards).toEqual([
      { english: 'cat', french: 'chat', group: 'Home' },
      { english: 'cow', french: 'vache', group: 'Farm' },
    ]);
  });

  it('leaves the rating out when none is chosen, and gives only the owner a category', () => {
    const owner = show(VocabularyPage);
    fireEvent.press(owner.getByText('Add your first word list'));
    expect(owner.getByLabelText('Category')).toBeTruthy();
    fireEvent.changeText(owner.getByLabelText('Lesson name'), 'Pets');
    fireEvent.changeText(owner.getByLabelText('Words'), 'cat, chat');
    saveDraft();
    expect('difficulty' in latest.lessons[0]).toBe(false);
    owner.unmount();

    const teacher = show(VocabularyPage, baseDraft(), { ownerMode: false });
    fireEvent.press(teacher.getByText('Add your first word list'));
    expect(teacher.queryByLabelText('Category')).toBeNull();
    fireEvent.changeText(teacher.getByLabelText('Lesson name'), 'Pets');
    fireEvent.changeText(teacher.getByLabelText('Words'), 'cat, chat');
    saveDraft();
    expect(latest.lessons[0].category).toBe('Class lessons');
  });

  it('puts the lesson in a chosen chapter, and takes it out again when the chapter is changed', () => {
    const initial = baseDraft({ chapters: [chapter('c1', 'Unit 1'), chapter('c2', 'Unit 2', { categoryTitle: '5e' })] });
    const { getByText, getByLabelText } = show(VocabularyPage, initial);
    fireEvent.press(getByText('Add your first word list'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.changeText(getByLabelText('Words'), 'cat, chat');
    fireEvent.press(getByLabelText('Chapter (optional)'));
    fireEvent.press(getByLabelText('6e · Unit 1'));
    saveDraft();
    const id = latest.lessons[0].id;
    expect(latest.chapters.find((item) => item.id === 'c1')!.appLinks).toEqual([{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: id }]);
    expect(latest.chapters.find((item) => item.id === 'c2')!.appLinks).toBeUndefined();

    fireEvent.press(getByLabelText('Edit: Pets'));
    fireEvent.press(getByLabelText('Chapter (optional)'));
    fireEvent.press(getByLabelText('5e · Unit 2'));
    saveDraft();
    expect(latest.chapters.find((item) => item.id === 'c1')!.appLinks).toBeUndefined();
    expect(latest.chapters.find((item) => item.id === 'c2')!.appLinks).toEqual([{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: id }]);
  });

  it('keeps the link title in step when a linked lesson is renamed', () => {
    const initial = baseDraft({
      lessons: [lesson('l1', 'Pets')],
      chapters: [chapter('c1', 'Unit 1', { appLinks: [{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: 'l1' }, { target: 'grammar', lessonTitle: 'Can', lessonId: '9' }] })],
    });
    const { getByLabelText } = show(VocabularyPage, initial);
    fireEvent.press(getByLabelText('Edit: Pets'));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets and farm');
    saveDraft();
    expect(latest.chapters[0].appLinks).toEqual([
      { target: 'vocabulary', lessonTitle: 'Pets and farm', lessonId: 'l1' },
      { target: 'grammar', lessonTitle: 'Can', lessonId: '9' },
    ]);
  });

  it('will not take a lesson out of a chapter that would be left with nothing', () => {
    const initial = baseDraft({
      lessons: [lesson('l1', 'Pets')],
      chapters: [chapter('c1', 'Unit 1', { url: '', appLinks: [{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: 'l1' }] }), chapter('c2', 'Unit 2')],
    });
    const { getByLabelText } = show(VocabularyPage, initial);
    fireEvent.press(getByLabelText('Edit: Pets'));
    fireEvent.press(getByLabelText('Chapter (optional)'));
    fireEvent.press(getByLabelText('6e · Unit 2'));
    expect(handle?.meta.canSave).toBe(false);
    expect(handle?.meta.blockedReason).toMatch(/no other lesson or link/);
    expect(handle?.save()).toBeNull();
  });

  it('marks a chapter that already links twelve lessons as full', () => {
    const links = Array.from({ length: 12 }, (_, index) => ({ target: 'vocabulary' as const, lessonTitle: `L${index}`, lessonId: `x${index}` }));
    const { getByText, getByLabelText } = show(VocabularyPage, baseDraft({ chapters: [chapter('c1', 'Unit 1', { appLinks: links })] }));
    fireEvent.press(getByText('Add your first word list'));
    fireEvent.press(getByLabelText('Chapter (optional)'));
    expect(getByLabelText('6e · Unit 1 (full)')).toBeTruthy();
  });

  it('lists the lessons with their words, and duplicates, moves and removes them', () => {
    const { getByLabelText, getByText } = show(VocabularyPage, baseDraft({ lessons: [lesson('l1', 'One'), lesson('l2', 'Two', { difficulty: 3 })] }), { ownerMode: false });
    expect(getByText('1 word')).toBeTruthy();
    fireEvent.press(getByLabelText('Move down: One'));
    expect(latest.lessons.map((item) => item.title)).toEqual(['Two', 'One']);
    fireEvent.press(getByLabelText('Duplicate: One'));
    expect(latest.lessons.map((item) => item.title)).toEqual(['Two', 'One', 'One (copy)']);
    fireEvent.press(getByLabelText('Remove: Two'));
    expect(latest.lessons.map((item) => item.title)).toEqual(['One', 'One (copy)']);
  });

  describe('a promoted lesson is a standard lesson', () => {
    const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
    const standard: any = vocabularyCategories.flatMap((entry) => entry.lessons).find((item: any) => !promotedIds.has(String(item.id)));
    // The Studio copy of a lesson that the app now holds word for word.
    const copy = (): TeacherLesson => ({
      id: String(standard.id),
      title: String(standard.title),
      category: String(standard.category ?? ''),
      description: String(standard.description ?? ''),
      imageUrl: String(standard.imageUrl ?? ''),
      thumbnailUrl: String(standard.thumbnailUrl ?? ''),
      flashcards: builtInWordsOf(standard),
    });
    const categoryHeader = () => {
      const category = vocabularyCategories.find((entry) => entry.lessons.includes(standard))!;
      return `${category.title}, ${plural(category.lessons.length, 'lesson', 'lessons')}`;
    };

    it('leaves your list once the app holds it word for word, and says where it went', () => {
      const { getByText, queryByLabelText } = show(VocabularyPage, baseDraft({ lessons: [copy()] }), { promoted: [standard] });
      expect(getByText("You haven't added a word list yet")).toBeTruthy();
      expect(getByText(/1 of your lessons is now part of the app/)).toBeTruthy();
      expect(queryByLabelText(`Edit: ${standard.title}`)).toBeNull();
    });

    it('stays among your lessons when it was changed after it was promoted', () => {
      const changed = { ...copy(), flashcards: [...copy().flashcards, { english: 'zqxv', french: 'zqxv-fr' }] };
      const { getByLabelText, queryByText } = show(VocabularyPage, baseDraft({ lessons: [changed] }), { promoted: [standard] });
      expect(getByLabelText(`Edit: ${standard.title}`)).toBeTruthy();
      expect(queryByText(/is now part of the app/)).toBeNull();
    });

    it('is hidden for everyone by dropping its live copy too, or the copy would still show', () => {
      const { getByLabelText } = show(VocabularyPage, baseDraft({ lessons: [copy()] }), { promoted: [standard] });
      fireEvent.press(getByLabelText(categoryHeader()));
      fireEvent.press(getByLabelText(`Hide from students: ${standard.title}`));
      expect(latest.builtInEdits!.vocabulary[String(standard.id)]).toEqual({ hidden: true });
      expect(latest.lessons).toEqual([]);
    });

    it('is adjusted the same way, and the copy goes with the adjustment', () => {
      const { getByLabelText } = show(VocabularyPage, baseDraft({ lessons: [copy()] }), { promoted: [standard] });
      fireEvent.press(getByLabelText(categoryHeader()));
      fireEvent.press(getByLabelText(`Adjust: ${standard.title}`));
      fireEvent.changeText(getByLabelText('Lesson name'), 'A better name');
      saveDraft();
      expect(latest.builtInEdits!.vocabulary[String(standard.id)]).toEqual({ title: 'A better name' });
      expect(latest.lessons).toEqual([]);
    });

    it('keeps your other lessons when one is hidden, and clears all the copies on request', () => {
      const other = lesson('mine-1', 'Mine');
      const { getByLabelText, getByText } = show(VocabularyPage, baseDraft({ lessons: [copy(), other] }), { promoted: [standard] });
      fireEvent.press(getByText(/^Clear the 1 lessons already in the app$/));
      expect(latest.lessons.map((item) => item.id)).toEqual(['mine-1']);
      expect(getByLabelText('Edit: Mine')).toBeTruthy();
    });
  });

  describe('keeping lessons for the original Ellie', () => {
    const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
    const category = vocabularyCategories.find((entry) => entry.lessons.filter((item: any) => !promotedIds.has(String(item.id))).length >= 2)!;
    const available = category.lessons.filter((item: any) => !promotedIds.has(String(item.id)));
    const target: any = available[0];
    const header = `${category.title}, ${plural(category.lessons.length, 'lesson', 'lessons')}`;

    it('marks a lesson as not for teachers with one press, shows it, and releases it again', () => {
      const { getByLabelText, getByText, queryByText } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      expect(queryByText('Not for teachers')).toBeNull();
      fireEvent.press(getByLabelText(`Keep for my students only: ${target.title}`));
      expect(latest.builtInEdits!.vocabulary[String(target.id)]).toEqual({ ownerOnly: true });
      expect(getByText('Not for teachers')).toBeTruthy();
      // A lock alone is not an adjustment.
      expect(queryByText(/^Edited \(/)).toBeNull();

      fireEvent.press(getByLabelText(`Let teachers use it: ${target.title}`));
      expect(latest.builtInEdits!.vocabulary).toEqual({});
    });

    it('keeps the mark when the lesson is adjusted, and when it is hidden', () => {
      const { getByLabelText } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Keep for my students only: ${target.title}`));
      fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
      fireEvent.changeText(getByLabelText('Lesson name'), 'A better name');
      saveDraft();
      expect(latest.builtInEdits!.vocabulary[String(target.id)]).toEqual({ ownerOnly: true, title: 'A better name' });
      fireEvent.press(getByLabelText(`Hide from students: A better name`));
      expect(latest.builtInEdits!.vocabulary[String(target.id)]).toEqual({ ownerOnly: true, title: 'A better name', hidden: true });
    });

    it('marks several at once, and releases them together', () => {
      const { getByLabelText, getByText, getAllByRole } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByText('Select'));
      const boxes = getAllByRole('checkbox');
      fireEvent.press(boxes[0]);
      fireEvent.press(boxes[1]);
      fireEvent.press(getByText('Keep 2 for me'));
      expect(Object.values(latest.builtInEdits!.vocabulary)).toEqual([{ ownerOnly: true }, { ownerOnly: true }]);
      fireEvent.press(getByText('Share 2'));
      expect(latest.builtInEdits!.vocabulary).toEqual({});
    });

    it('shows a promoted lesson as kept for you, with nothing to switch: it always is', () => {
      const { getByLabelText, queryByLabelText, getAllByText } = show(VocabularyPage, baseDraft(), { promoted: [target] });
      fireEvent.press(getByLabelText(header));
      expect(getAllByText('Not for teachers').length).toBe(1);
      expect(queryByLabelText(`Keep for my students only: ${target.title}`)).toBeNull();
      expect(queryByLabelText(`Let teachers use it: ${target.title}`)).toBeNull();
    });

    it('does the same for grammar lessons, and says what the mark means', () => {
      const topic = ellieGrammar.flatMap((level) => level.subcategories).find((sub) => sub.lessons.filter((item: any) => item.id != null).length >= 1)!;
      const lessons = topic.lessons.filter((item: any) => item.id != null);
      const grammarLesson: any = lessons[0];
      const { getByLabelText, getByText } = show(GrammarPage);
      expect(getByText(/cannot be picked by other teachers/)).toBeTruthy();
      fireEvent.press(getByLabelText(`${topic.title}, ${plural(lessons.length, 'lesson', 'lessons')}`));
      fireEvent.press(getByLabelText(`Keep for my students only: ${grammarLesson.title}`));
      expect(latest.builtInEdits!.grammar[String(grammarLesson.id)]).toEqual({ ownerOnly: true });
    });

    it('is not offered for chapters, which every teacher builds for themselves', () => {
      const { queryByLabelText, queryByText } = show(ChaptersPage);
      expect(queryByLabelText(/^Keep for my students only/)).toBeNull();
      expect(queryByText(/cannot be picked by other teachers/)).toBeNull();
    });
  });

  describe('what a teacher can pick', () => {
    const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
    const lessons = vocabularyCategories.flatMap((entry) => entry.lessons).filter((item: any) => !promotedIds.has(String(item.id)));
    const kept: any = lessons[0];
    const other: any = lessons.find((item: any) => String(item.title) !== String(kept.title) && !String(item.title).includes(String(kept.title)) && !String(kept.title).includes(String(item.title)))!;

    const library = (marked: { vocabulary: string[]; grammar: string[] }) =>
      render(
        <StudioTextProvider>
          <KeptForOwnerProvider marked={marked}>
            <LibraryPicker draft={baseDraft()} onChange={() => {}} accent="#0B6BCB" />
          </KeptForOwnerProvider>
        </StudioTextProvider>
      );

    it('leaves out a lesson the owner marked, and still offers the others', () => {
      const { getByPlaceholderText, queryByText, getAllByText } = library({ vocabulary: [String(kept.id)], grammar: [] });
      fireEvent.changeText(getByPlaceholderText('Search lessons'), String(kept.title));
      expect(queryByText(String(kept.title), { exact: true })).toBeNull();
      fireEvent.changeText(getByPlaceholderText('Search lessons'), String(other.title));
      expect(getAllByText(String(other.title), { exact: true }).length).toBeGreaterThan(0);
    });

    it('offers it when nothing is marked', () => {
      const { getByPlaceholderText, getAllByText } = library({ vocabulary: [], grammar: [] });
      fireEvent.changeText(getByPlaceholderText('Search lessons'), String(kept.title));
      expect(getAllByText(String(kept.title), { exact: true }).length).toBeGreaterThan(0);
    });
  });

  describe("Ellie's own lessons", () => {
    const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
    const category = vocabularyCategories.find((entry) => entry.lessons.filter((item: any) => !promotedIds.has(String(item.id))).length >= 2)!;
    const available = category.lessons.filter((item: any) => !promotedIds.has(String(item.id)));
    const target: any = available[0];
    const header = `${category.title}, ${plural(available.length, 'lesson', 'lessons')}`;

    it('adjusts a word of a lesson and stores it as the only change', () => {
      const { getByLabelText, getByText } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
      const box = getByLabelText('Words');
      const words: string = box.props.value;
      expect(words.length).toBeGreaterThan(0);
      fireEvent.changeText(box, `${words}\nzqxv\tzqxv-fr`);
      expect(getByText('zqxv-fr')).toBeTruthy();
      saveDraft();
      const edit = latest.builtInEdits!.vocabulary[String(target.id)];
      expect(Object.keys(edit)).toEqual(['flashcards']);
      expect(edit.flashcards![edit.flashcards!.length - 1]).toEqual({ english: 'zqxv', french: 'zqxv-fr' });
    });

    it('rates a lesson, hides it, and brings the original back', () => {
      const { getByLabelText, getByText } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Adjust: ${target.title}`));
      fireEvent.press(getByText('★★★'));
      saveDraft();
      expect(latest.builtInEdits!.vocabulary[String(target.id)]).toEqual({ difficulty: 3 });
      fireEvent.press(getByLabelText(`Hide from students: ${target.title}`));
      expect(latest.builtInEdits!.vocabulary[String(target.id)]).toEqual({ difficulty: 3, hidden: true });
      fireEvent.press(getByLabelText(`Restore the original: ${target.title}`));
      expect(latest.builtInEdits!.vocabulary).toEqual({});
    });

    it('chooses several to hide and show again in one change', () => {
      const { getByLabelText, getByText, getAllByRole } = show(VocabularyPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByText('Select'));
      const boxes = getAllByRole('checkbox');
      fireEvent.press(boxes[0]);
      fireEvent.press(boxes[1]);
      expect(getByText('2 selected')).toBeTruthy();
      fireEvent.press(getByText('Hide 2'));
      expect(Object.values(latest.builtInEdits!.vocabulary)).toEqual([{ hidden: true }, { hidden: true }]);
      fireEvent.press(getByText('Show 2'));
      expect(latest.builtInEdits!.vocabulary).toEqual({});
    });

    it('filters the list as you type, sorts A–Z, and says so when nothing matches', () => {
      const { getByLabelText, getByText, queryByLabelText } = show(VocabularyPage);
      fireEvent.changeText(getByLabelText('Find a vocabulary lesson'), 'zzzz-nothing');
      expect(getByText('Nothing found.')).toBeTruthy();
      fireEvent.changeText(getByLabelText('Find a vocabulary lesson'), String(target.title));
      // A search opens the categories it finds.
      expect(getByLabelText(`Adjust: ${target.title}`)).toBeTruthy();
      fireEvent.changeText(getByLabelText('Find a vocabulary lesson'), '');
      fireEvent.press(getByLabelText('A–Z'));
      expect(getByLabelText(`Adjust: ${target.title}`)).toBeTruthy();
      expect(queryByLabelText(header)).toBeNull();
    });
  });
});

// ---- Chapters ------------------------------------------------------------------------------------

describe('Chapters page', () => {
  const draftWithLessons = () => baseDraft({ lessons: [lesson('l1', 'Pets', { category: 'Animals' }), lesson('l2', 'Farm')] });

  it('says there is nothing yet, and offers the first chapter', () => {
    const { getByText } = show(ChaptersPage);
    expect(getByText("You haven't built a chapter yet")).toBeTruthy();
    fireEvent.press(getByText('Build your first chapter'));
    expect(getByText('All chapters')).toBeTruthy();
  });

  it('asks the class as a real choice: levels and groups, with a dashed new-group chip that reveals the field', () => {
    const { getByText, getByLabelText, getAllByRole, queryByLabelText } = show(ChaptersPage);
    fireEvent.press(getByText('Build your first chapter'));
    expect(getByText('Levels')).toBeTruthy();
    expect(getByText('Groups')).toBeTruthy();
    expect(getAllByRole('radio').length).toBeGreaterThan(5);
    expect(queryByLabelText('New group')).toBeTruthy();
    // No always-visible free-text field for the level.
    expect(queryByLabelText('Name of the group, for example 6B')).toBeNull();
    fireEvent.press(getByLabelText('New group'));
    fireEvent.changeText(getByLabelText('Name of the group, for example 6B'), '6B');
    expect(handle?.meta.level).toBe('6B');
  });

  it('says what is missing, one thing at a time', () => {
    const { getByText, getByLabelText } = show(ChaptersPage);
    fireEvent.press(getByText('Build your first chapter'));
    fireEvent.changeText(getByLabelText('Chapter title'), 'Unit 1');
    expect(handle?.meta.blockedReason).toBe('Choose or type a level to continue.');
    fireEvent.press(getByLabelText('6e'));
    expect(handle?.meta.blockedReason).toBe('Add a web link or at least one lesson.');
    fireEvent.changeText(getByLabelText('Digipad or sheet link (optional)'), 'not a link');
    expect(handle?.meta.canSave).toBe(false);
    expect(getByText('The link must start with http:// or https://')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Digipad or sheet link (optional)'), 'https://digipad.app/p/1');
    expect(handle?.meta).toMatchObject({ canSave: true, context: 'chapter', level: '6e' });
  });

  it('builds a chapter from one picker: a lesson shows as added, the panel lists it in order, and the order can change', () => {
    const { getByText, getByLabelText, queryByLabelText, getAllByText } = show(ChaptersPage, draftWithLessons());
    fireEvent.press(getByText('Build your first chapter'));
    fireEvent.press(getByLabelText('6e'));
    fireEvent.changeText(getByLabelText('Chapter title'), 'Unit 1');
    expect(getByText('No lesson yet. Add one from the list.')).toBeTruthy();

    fireEvent.press(getByLabelText('Add: Pets'));
    expect(queryByLabelText('Add: Pets')).toBeNull();
    expect(getAllByText('Added').length).toBe(1);
    fireEvent.press(getByLabelText('Add: Farm'));
    expect(getByText('2 lessons')).toBeTruthy();
    expect(getByText('2 vocabulary')).toBeTruthy();

    fireEvent.press(getByLabelText('Move down: Pets'));
    fireEvent.press(getByLabelText('Remove from the chapter: Farm'));
    expect(getByText('1 lesson')).toBeTruthy();

    saveDraft();
    expect(latest.chapters).toHaveLength(1);
    expect(latest.chapters[0]).toMatchObject({ categoryTitle: '6e', title: 'Unit 1', url: '' });
    expect(latest.chapters[0].appLinks).toEqual([{ target: 'vocabulary', lessonTitle: 'Pets', lessonId: 'l1' }]);
  });

  it('switches the picker to grammar lessons, with one search for both', () => {
    const { getByText, getByLabelText, queryByLabelText } = show(ChaptersPage, draftWithLessons());
    fireEvent.press(getByText('Build your first chapter'));
    const firstGrammar = grammarCategories.flatMap((level) => level.subcategories).flatMap((sub) => sub.lessons).find((item: any) => item.id != null && item.practiceType !== 'vocabulary') as any;
    expect(queryByLabelText(`Add: ${firstGrammar.title}`)).toBeNull();
    fireEvent.press(getByLabelText('Grammar'));
    fireEvent.changeText(getByLabelText('Find a grammar lesson'), String(firstGrammar.title));
    fireEvent.press(getByLabelText(`Add: ${firstGrammar.title}`));
    expect(getByText('1 grammar lesson')).toBeTruthy();
  });

  it('stops offering lessons once the chapter holds twelve', () => {
    const lessons = Array.from({ length: 13 }, (_, index) => lesson(`m${index}`, `Lesson ${String(index).padStart(2, '0')}`));
    const { getByText, getByLabelText } = show(ChaptersPage, baseDraft({ lessons }));
    fireEvent.press(getByText('Build your first chapter'));
    // Without a search the picker shows a first few; a search finds all of them.
    fireEvent.changeText(getByLabelText('Find a vocabulary lesson'), 'Lesson');
    for (let index = 0; index < 12; index += 1) fireEvent.press(getByLabelText(`Add: Lesson ${String(index).padStart(2, '0')}`));
    expect(getByText('A chapter links to at most 12 lessons.')).toBeTruthy();
    expect(getByText('12 lessons')).toBeTruthy();
    // The thirteenth cannot be added: its button is off.
    fireEvent.press(getByLabelText('Add: Lesson 12'));
    expect(getByText('12 lessons')).toBeTruthy();
  });

  it('lists a teacher’s chapters by level, renames a level, reorders and removes', () => {
    const initial = baseDraft({ chapters: [chapter('c1', 'First'), chapter('c2', 'Second')] });
    const { getByLabelText, getByText } = show(ChaptersPage, initial, { ownerMode: false });
    expect(getByText('6e')).toBeTruthy();
    fireEvent.press(getByLabelText('Move down: First'));
    expect(latest.chapters.map((item) => item.title)).toEqual(['Second', 'First']);
    fireEvent.press(getByLabelText('Rename group: 6e'));
    fireEvent.changeText(getByLabelText('Rename group'), '6B');
    fireEvent.press(getByText('Save'));
    expect(latest.chapters.every((item) => item.categoryTitle === '6B')).toBe(true);
    fireEvent.press(getByLabelText('Remove: Second'));
    expect(latest.chapters.map((item) => item.title)).toEqual(['First']);
  });

  describe("Ellie's own chapters", () => {
    const level = lessonCategories.find((entry) => entry.lessons.some((item) => !item.isCustom))!;
    const first = level.lessons.find((item) => !item.isCustom)!;
    const id = makeChapterEditId(level.title, first.title);
    const count = level.lessons.filter((item) => !item.isCustom).length;
    const header = `${`${level.icon ?? ''} ${level.title}`.trim()}, ${plural(count, 'chapter', 'chapters')}`;

    it('renames a chapter and offers the original back', () => {
      const { getByLabelText, getByText } = show(ChaptersPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Adjust: ${first.title}`));
      fireEvent.changeText(getByLabelText('Chapter title'), 'A better title');
      saveDraft();
      expect(latest.builtInEdits!.chapters[id]).toEqual({ title: 'A better title' });
      fireEvent.press(getByLabelText('Restore the original: A better title'));
      expect(latest.builtInEdits!.chapters).toEqual({});
      expect(getByText(`Ellie's chapters`)).toBeTruthy();
    });

    it('renames a level for students under its real name, and puts the original name back', () => {
      const { getByLabelText, getByText } = show(ChaptersPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.changeText(getByLabelText(`Name students see: ${level.title}`), 'Sixième');
      fireEvent.press(getByText('Save'));
      expect(latest.builtInEdits!.chapters).toEqual({ [`${level.title}::`]: { title: 'Sixième' } });
      // The list shows the new name, and its chapters are still found under the real one.
      expect(getByText(`${level.icon ?? ''} Sixième`.trim())).toBeTruthy();
      fireEvent.press(getByLabelText(`Adjust: ${first.title}`));
      fireEvent.changeText(getByLabelText('Chapter title'), 'A better title');
      saveDraft();
      expect(Object.keys(latest.builtInEdits!.chapters).sort()).toEqual([id, `${level.title}::`].sort());
      fireEvent.press(getByText('Restore the original'));
      expect(latest.builtInEdits!.chapters[`${level.title}::`]).toBeUndefined();
      expect(latest.builtInEdits!.chapters[id]).toEqual({ title: 'A better title' });
    });

    it('stores only what changed and refuses a link that is not a web address', () => {
      const { getByLabelText, getByText } = show(ChaptersPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Adjust: ${first.title}`));
      fireEvent.changeText(getByLabelText('Digipad or sheet link (optional)'), 'not a link');
      expect(handle?.meta.canSave).toBe(false);
      expect(getByText('The link must start with http:// or https://')).toBeTruthy();
      expect(handle?.save()).toBeNull();
      fireEvent.changeText(getByLabelText('Digipad or sheet link (optional)'), 'https://example.com/new');
      saveDraft();
      expect(latest.builtInEdits!.chapters[id]).toEqual({ url: 'https://example.com/new' });
    });

    it('hides a chapter and shows it again, leaving no edit behind', () => {
      const { getByLabelText } = show(ChaptersPage);
      fireEvent.press(getByLabelText(header));
      fireEvent.press(getByLabelText(`Hide from students: ${first.title}`));
      expect(latest.builtInEdits!.chapters[id]).toEqual({ hidden: true });
      fireEvent.press(getByLabelText(`Show to students: ${first.title}`));
      expect(latest.builtInEdits!.chapters).toEqual({});
    });
  });
});

// ---- Overview ------------------------------------------------------------------------------------

describe('Overview page', () => {
  const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);

  const renderOverview = (draft: PackDraft, stats: Array<{ day: string; opens: number; accounts?: number }>) => {
    const onGo = jest.fn();
    const onStart = jest.fn();
    const view = render(
      <StudioTextProvider>
        <OverviewPage draft={draft} stats={stats} accent="#0B6BCB" onGo={onGo} onStart={onStart} />
      </StudioTextProvider>
    );
    return { onGo, onStart, ...view };
  };

  it('shows the total with the split in words, and a chart that names every day', () => {
    const { getByText, getByLabelText } = renderOverview(baseDraft(), [
      { day: day(2), opens: 6, accounts: 4 },
      { day: day(1), opens: 33, accounts: 16 },
    ]);
    expect(getByText('Overview')).toBeTruthy();
    expect(getByText('Times Ellie was opened · last 7 days')).toBeTruthy();
    expect(getByText('39')).toBeTruthy();
    expect(getByText('20 signed in')).toBeTruthy();
    expect(getByText('19 without an account')).toBeTruthy();
    expect(getByText('(4)')).toBeTruthy();
    expect(getByText('(16)')).toBeTruthy();
    const chart = getByLabelText(/^Times Ellie was opened, day by day:/);
    expect(chart.props.accessibilityRole).toBe('image');
    expect(chart.props.accessibilityLabel).toContain(' 6');
    expect(chart.props.accessibilityLabel).toContain(' 33');
    expect(getByText('Counts how often Ellie was opened on a device each day. No student is identified.')).toBeTruthy();
  });

  it('says so when Ellie has not been opened this week', () => {
    const { getByText, queryByText } = renderOverview(baseDraft(), []);
    expect(getByText(/No openings yet/)).toBeTruthy();
    expect(queryByText('Today (so far)')).toBeNull();
  });

  it('offers three ways in: to the empty editor with nothing yet, to the list once there is something', () => {
    const empty = renderOverview(baseDraft(), []);
    fireEvent.press(empty.getByLabelText(/^Add a word list/));
    fireEvent.press(empty.getByLabelText(/^Write a grammar lesson/));
    fireEvent.press(empty.getByLabelText(/^Build a chapter/));
    expect(empty.onStart.mock.calls.map((call) => call[0])).toEqual(['mine', 'ownerGrammar', 'chapters']);
    expect(empty.onGo).not.toHaveBeenCalled();
    empty.unmount();

    const full = renderOverview(baseDraft({ lessons: [lesson('l1', 'A')], chapters: [chapter('c1', 'B')] }), []);
    expect(full.getAllByText('1 so far').length).toBe(2);
    expect(full.getByText('0 so far')).toBeTruthy();
    fireEvent.press(full.getByLabelText(/^Add a word list/));
    fireEvent.press(full.getByLabelText(/^Build a chapter/));
    expect(full.onGo.mock.calls.map((call) => call[0])).toEqual(['mine', 'chapters']);
    expect(full.onStart).not.toHaveBeenCalled();
  });

  it('explains how it works in three numbered steps and keeps the connection history to one line and a button', () => {
    const { getByText, getAllByText } = renderOverview(baseDraft(), []);
    expect(getByText('How it works')).toBeTruthy();
    expect(getAllByText(/^[123]$/).length).toBe(3);
    expect(getByText('Connection history')).toBeTruthy();
    expect(getByText('View')).toBeTruthy();
  });
});
