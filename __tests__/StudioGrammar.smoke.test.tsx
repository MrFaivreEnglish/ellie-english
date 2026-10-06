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

import { GrammarTopics } from '../features/packs/StudioSections';
import { StudioTextProvider } from '../features/packs/studioText';
import type { PackDraft } from '../features/packs/teacherPackLogic';
import { grammarCategories } from '../content/lessons/grammarRegistry';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'Mr Dupont',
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

// A topic with at least two lessons, taken from the real registry.
const topic = grammarCategories.flatMap((level) => level.subcategories).find((sub) => sub.lessons.length >= 2)!;
const lessonA = topic.lessons[0];
const lessonB = topic.lessons[1];

const renderTopics = (value: PackDraft, onChange = jest.fn()) => ({
  onChange,
  ...render(
    <StudioTextProvider>
      <GrammarTopics draft={value} onChange={onChange} accent="#1671B6" />
    </StudioTextProvider>
  ),
});

describe('Studio grammar page', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
  });

  it('starts with every topic on and its lessons folded away', () => {
    const { getByLabelText, queryByLabelText, getAllByText } = renderTopics(draft());
    expect(getByLabelText(topic.title)).toBeTruthy();
    expect(queryByLabelText(String(lessonA.title))).toBeNull();
    expect(getAllByText(`${topic.lessons.length} of ${topic.lessons.length} lessons on`).length).toBeGreaterThan(0);
  });

  it('opens a topic with its arrow and switches a single lesson off', () => {
    const { getAllByText, getByLabelText, onChange } = renderTopics(draft());
    fireEvent.press(getAllByText(topic.title)[0]);
    fireEvent.press(getByLabelText(String(lessonA.title)));
    expect(onChange).toHaveBeenCalledWith({ hiddenGrammarLessons: [String(lessonA.id)] });
  });

  it('shows a partly-on topic open, with the count, and puts everything back with one tap', () => {
    const value = draft({ hiddenGrammarLessons: [String(lessonA.id)] });
    const { getByLabelText, getAllByText, onChange } = renderTopics(value);
    expect(getAllByText(`${topic.lessons.length - 1} of ${topic.lessons.length} lessons on`).length).toBeGreaterThan(0);
    // The topic opened by itself because one of its lessons is off.
    expect(getByLabelText(String(lessonB.title))).toBeTruthy();
    fireEvent.press(getByLabelText(topic.title));
    expect(onChange).toHaveBeenCalledWith({ hiddenGrammarLessons: [] });
  });

  it('switches a whole topic off and on again', () => {
    const off = renderTopics(draft());
    fireEvent.press(off.getByLabelText(topic.title));
    expect(off.onChange).toHaveBeenCalledWith({ hiddenGrammarTopics: [topic.title] });

    const back = renderTopics(draft({ hiddenGrammarTopics: [topic.title] }));
    expect(back.getAllByText('Off').length).toBeGreaterThan(0);
    fireEvent.press(back.getByLabelText(topic.title));
    expect(back.onChange).toHaveBeenCalledWith({ hiddenGrammarTopics: [] });
  });
});
