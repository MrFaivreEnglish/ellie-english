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

import { OwnLessons } from '../features/packs/StudioSections';
import { StudioTextProvider } from '../features/packs/studioText';
import type { PackDraft } from '../features/packs/teacherPackLogic';

const draft = (): PackDraft => ({
  name: 'Mrs Martin',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
});

const renderForm = (ownerMode: boolean) => {
  const onChange = jest.fn();
  const view = render(
    <StudioTextProvider>
      <OwnLessons draft={draft()} onChange={onChange} accent="#1671B6" onEditStart={jest.fn()} ownerMode={ownerMode} />
    </StudioTextProvider>
  );
  return { onChange, ...view };
};

describe('Studio lesson form', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
  });

  it('lets a teacher rate a lesson from 1 to 3 stars, and publishes the rating with the lesson', () => {
    const { getByLabelText, getByText, queryByLabelText, onChange } = renderForm(false);
    expect(queryByLabelText('Category')).toBeNull();
    expect(getByText('Difficulty')).toBeTruthy();

    fireEvent.changeText(getByLabelText('Lesson title'), 'Pets');
    fireEvent.changeText(getByLabelText('Your words are counted here as you type.'), '# Home\ncat, chat\n# Farm\ncow, vache');
    fireEvent.press(getByText('★★'));
    fireEvent.press(getByText('Add to my Ellie'));

    const lessons = onChange.mock.calls[0][0].lessons;
    expect(lessons).toHaveLength(1);
    expect(lessons[0]).toMatchObject({ title: 'Pets', difficulty: 2 });
    expect(lessons[0].flashcards).toEqual([
      { english: 'cat', french: 'chat', group: 'Home' },
      { english: 'cow', french: 'vache', group: 'Farm' },
    ]);
  });

  it('leaves the rating out when none is chosen', () => {
    const { getByLabelText, getByText, onChange } = renderForm(false);
    fireEvent.changeText(getByLabelText('Lesson title'), 'Pets');
    fireEvent.changeText(getByLabelText('Your words are counted here as you type.'), 'cat, chat');
    fireEvent.press(getByText('Add to my Ellie'));
    expect('difficulty' in onChange.mock.calls[0][0].lessons[0]).toBe(false);
  });

  it('gives the owner the same rating next to the category', () => {
    const { getByLabelText, getByText } = renderForm(true);
    expect(getByLabelText('Category')).toBeTruthy();
    expect(getByText('Difficulty')).toBeTruthy();
  });
});
