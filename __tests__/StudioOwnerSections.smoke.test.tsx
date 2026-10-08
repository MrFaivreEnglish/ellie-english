import { useState } from 'react';
import { fireEvent, render } from '@testing-library/react-native';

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

import { lessonCategories } from '../content/lessons/chapterData';
import { GRAMMAR_LEVELS, grammarCategories } from '../content/lessons/grammarRegistry';
import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../content/lessons/promotedVocabulary';
import { BuiltInChapters, BuiltInLessons } from '../features/packs/StudioBuiltIn';
import { OwnerGrammar } from '../features/packs/StudioGrammarEditor';
import { StudioTextProvider } from '../features/packs/studioText';
import { makeChapterEditId } from '../features/lessons/builtInEditsSchema';
import type { PackDraft } from '../features/packs/teacherPackLogic';

const baseDraft = (): PackDraft => ({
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
});

// Keeps the draft the way Studio does, so a second tap sees the first one.
let latest: PackDraft = baseDraft();
function Harness({ screen: Screen }: { screen: any }) {
  const [draft, setDraft] = useState<PackDraft>(baseDraft());
  latest = draft;
  return <Screen draft={draft} onChange={(patch: Partial<PackDraft>) => setDraft((current) => ({ ...current, ...patch }))} accent="#1671B6" />;
}

const show = (screen: any) =>
  render(
    <StudioTextProvider>
      <Harness screen={screen} />
    </StudioTextProvider>
  );

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});

describe('Studio: chapters already in Ellie', () => {
  const level = lessonCategories.find((category) => category.lessons.some((lesson) => !lesson.isCustom))!;
  const chapter = level.lessons.find((lesson) => !lesson.isCustom)!;
  const id = makeChapterEditId(level.title, chapter.title);

  it('hides a chapter, shows it again, and the draft ends with no edit left', () => {
    const { getByLabelText } = show(BuiltInChapters);
    fireEvent.press(getByLabelText(level.title));
    fireEvent.press(getByLabelText(`Hide: ${chapter.title}`));
    expect(latest.builtInEdits!.chapters[id]).toEqual({ hidden: true });
    fireEvent.press(getByLabelText(`Show: ${chapter.title}`));
    expect(latest.builtInEdits!.chapters).toEqual({});
  });

  it('renames a chapter and offers to restore the original', () => {
    const { getByLabelText, getByText, queryByLabelText } = show(BuiltInChapters);
    fireEvent.press(getByLabelText(level.title));
    fireEvent.press(getByLabelText(`Edit: ${chapter.title}`));
    fireEvent.changeText(getByLabelText('Chapter title'), 'A better title');
    fireEvent.press(getByText('Save changes'));
    expect(latest.builtInEdits!.chapters[id]).toEqual({ title: 'A better title' });

    fireEvent.press(getByLabelText('Restore the original: A better title'));
    expect(latest.builtInEdits!.chapters).toEqual({});
    expect(queryByLabelText('Restore the original: A better title')).toBeNull();
  });

  it('stores only what changed, and refuses a link that is not a web address', () => {
    const { getByLabelText, getByText } = show(BuiltInChapters);
    fireEvent.press(getByLabelText(level.title));
    fireEvent.press(getByLabelText(`Edit: ${chapter.title}`));
    fireEvent.changeText(getByLabelText('Digipad or sheet link'), 'not a link');
    fireEvent.press(getByText('Save changes'));
    expect(latest.builtInEdits!.chapters).toEqual({});
    fireEvent.changeText(getByLabelText('Digipad or sheet link'), 'https://digipad.app/p/new');
    fireEvent.press(getByText('Save changes'));
    expect(latest.builtInEdits!.chapters[id]).toEqual({ url: 'https://digipad.app/p/new' });
  });
});

describe('Studio: lessons already in Ellie', () => {
  // A built-in lesson, never one promoted from Studio (those sit first in the list and are edited elsewhere).
  const promotedIds = new Set(promotedVocabularyLessons.map((item: any) => String(item.id)));
  const lesson = vocabularyCategories.flatMap((category) => category.lessons).find((item: any) => !promotedIds.has(String(item.id)))!;
  const grammarLesson = grammarCategories.flatMap((entry) => entry.subcategories).flatMap((sub) => sub.lessons).find((item: any) => item.id != null)!;

  it('fixes a word of a vocabulary lesson and keeps it as the only change', () => {
    const { getByLabelText, getByText } = show(BuiltInLessons);
    fireEvent.press(getByLabelText(`Edit: ${lesson.title}`));
    const box = getByLabelText('Your words are counted here as you type.');
    const words: string = box.props.value;
    expect(words.length).toBeGreaterThan(0);
    fireEvent.changeText(box, `${words}\nzqxv, zqxv-fr`);
    fireEvent.press(getByText('Save changes'));

    const edit = latest.builtInEdits!.vocabulary[String(lesson.id)];
    expect(Object.keys(edit)).toEqual(['flashcards']);
    expect(edit.flashcards![edit.flashcards!.length - 1]).toEqual({ english: 'zqxv', french: 'zqxv-fr' });
  });

  it('gives a lesson a rating, hides it and brings the original back', () => {
    const { getByLabelText, getByText } = show(BuiltInLessons);
    fireEvent.press(getByLabelText(`Edit: ${lesson.title}`));
    fireEvent.press(getByText('★★★'));
    fireEvent.press(getByText('Save changes'));
    expect(latest.builtInEdits!.vocabulary[String(lesson.id)]).toEqual({ difficulty: 3 });

    fireEvent.press(getByLabelText(`Hide: ${lesson.title}`));
    expect(latest.builtInEdits!.vocabulary[String(lesson.id)]).toEqual({ difficulty: 3, hidden: true });
    fireEvent.press(getByLabelText(`Restore the original: ${lesson.title}`));
    expect(latest.builtInEdits!.vocabulary).toEqual({});
  });

  it('hides and renames a grammar lesson from the Grammar tab', () => {
    const { getByLabelText, getByText } = show(BuiltInLessons);
    fireEvent.press(getByText('Grammar'));
    fireEvent.press(getByLabelText(`Hide: ${grammarLesson.title}`));
    expect(latest.builtInEdits!.grammar[String(grammarLesson.id)]).toEqual({ hidden: true });
    fireEvent.press(getByLabelText(`Show: ${grammarLesson.title}`));
    expect(latest.builtInEdits!.grammar).toEqual({});
  });

  it('searches the list', () => {
    const { getByLabelText, queryByLabelText } = show(BuiltInLessons);
    fireEvent.changeText(getByLabelText('Search lessons'), 'zzzz-nothing');
    expect(queryByLabelText(`Edit: ${lesson.title}`)).toBeNull();
  });
});

describe('Studio: grammar lessons you write', () => {
  it('writes a lesson from cards and one-line exercises, and it is stored the way the app reads it', () => {
    const { getByLabelText, getByText } = show(OwnerGrammar);
    fireEvent.press(getByText('New grammar lesson'));
    fireEvent.changeText(getByLabelText('Lesson title'), 'Can');
    fireEvent.press(getByText(GRAMMAR_LEVELS[1]));
    fireEvent.changeText(getByLabelText('Topic'), 'Modals');
    fireEvent.changeText(getByLabelText('Card title 1'), 'What I can do');
    fireEvent.changeText(getByLabelText('Explanation 1'), 'Use can for abilities.');
    fireEvent.changeText(getByLabelText('Table rows (one per line) 1'), 'I\nYou');
    fireEvent.changeText(getByLabelText('Examples: English | French (start a line with ! for a wrong example) 1'), 'I can swim. | Je sais nager.');
    fireEvent.changeText(getByLabelText('Quiz and fill-in exercises (one per line)'), 'She can swim. | true\nShe ___ swim. | can');
    fireEvent.changeText(getByLabelText('Translate exercises (one per line)'), 'Je peux nager. | I can swim.');
    fireEvent.press(getByLabelText('Also practise by putting the words in order'));
    fireEvent.press(getByText('Add to my Ellie'));

    expect(latest.grammarLessons).toHaveLength(1);
    expect(latest.grammarLessons![0]).toMatchObject({ title: 'Can', level: GRAMMAR_LEVELS[1], topic: 'Modals', reorder: true });
    expect(latest.grammarLessons![0].exercises).toHaveLength(2);
    expect(latest.grammarLessons![0].translateExercises).toHaveLength(1);
    expect(latest.grammarLessons![0].cards[0].examples).toEqual([{ en: 'I can swim.', fr: 'Je sais nager.' }]);
  });

  it('will not save a lesson with no title, or with a line it cannot understand, and says why', () => {
    const { getByLabelText, getByText, queryByText } = show(OwnerGrammar);
    fireEvent.press(getByText('New grammar lesson'));
    fireEvent.changeText(getByLabelText('Quiz and fill-in exercises (one per line)'), 'A question with no answer');
    expect(getByText('Give the lesson a title.')).toBeTruthy();
    expect(getByText('Quiz and fill-in exercises (one per line): Not understood, line 1')).toBeTruthy();
    fireEvent.press(getByText('Add to my Ellie'));
    expect(latest.grammarLessons).toHaveLength(0);

    fireEvent.changeText(getByLabelText('Lesson title'), 'Fixed');
    fireEvent.changeText(getByLabelText('Quiz and fill-in exercises (one per line)'), 'She can swim. | true');
    expect(queryByText('Give the lesson a title.')).toBeNull();
  });

  it('edits a lesson in place and removes it', () => {
    const { getByLabelText, getByText } = show(OwnerGrammar);
    fireEvent.press(getByText('New grammar lesson'));
    fireEvent.changeText(getByLabelText('Lesson title'), 'First');
    fireEvent.changeText(getByLabelText('Quiz and fill-in exercises (one per line)'), 'It is true. | true');
    fireEvent.press(getByText('Add to my Ellie'));
    const id = latest.grammarLessons![0].id;

    fireEvent.press(getByLabelText('Edit: First'));
    fireEvent.changeText(getByLabelText('Lesson title'), 'Renamed');
    fireEvent.press(getByText('Save changes'));
    expect(latest.grammarLessons).toHaveLength(1);
    expect(latest.grammarLessons![0]).toMatchObject({ id, title: 'Renamed' });

    fireEvent.press(getByLabelText('Remove: Renamed'));
    expect(latest.grammarLessons).toEqual([]);
  });
});
