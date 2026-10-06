import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.netlify.app/',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
}));

import { PhonePreview } from '../features/packs/StudioParts';
import { StudioTextProvider } from '../features/packs/studioText';
import type { PackDraft } from '../features/packs/teacherPackLogic';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'Mr Dupont',
  welcome: 'Revise a little every day!',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  ...patch,
});

const renderPreview = (value: PackDraft) =>
  render(
    <StudioTextProvider>
      <PhonePreview draft={value} accent="#1671B6" />
    </StudioTextProvider>
  );

describe('Studio phone preview', () => {
  // Studio picks its language from the browser; the checks below read the English texts.
  beforeAll(() => {
    Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
  });

  it('shows the Home screen like the real Ellie, with the teacher card', () => {
    const { getByText, getAllByText, queryByText } = renderPreview(draft());
    expect(getByText('Welcome! 😊')).toBeTruthy();
    // Only the welcome message is on Home: the teacher's name is on the splash and in Settings.
    expect(queryByText('Your teacher')).toBeNull();
    expect(queryByText('Mr Dupont')).toBeNull();
    expect(getByText('Revise a little every day!')).toBeTruthy();
    ['Grammar', 'Vocabulary', 'Chapters', 'Settings'].forEach((tile) => expect(getAllByText(tile).length).toBeGreaterThan(0));
    expect(getByText('Build your word bank')).toBeTruthy();
  });

  it('leaves the welcome card out when there is no message, even with a name', () => {
    const { queryByText } = renderPreview(draft({ name: 'Mr Dupont', welcome: '  ' }));
    expect(queryByText('Mr Dupont')).toBeNull();
    expect(queryByText('Revise a little every day!')).toBeNull();
  });

  it('lists the chosen and added lessons with their word counts on the Vocabulary screen', () => {
    const { getByText, getByTestId, queryByText } = renderPreview(
      draft({
        libraryIds: ['47'],
        lessons: [
          { id: 'a', title: 'Vegetables', category: 'x', description: 'Garden words', flashcards: [{ english: 'pea', french: 'pois' }, { english: 'leek', french: 'poireau' }] },
        ],
      })
    );
    fireEvent.press(getByTestId('preview-tab-vocab'));
    expect(getByText('Search lessons...')).toBeTruthy();
    expect(getByText('Colours')).toBeTruthy();
    expect(getByText('Vegetables')).toBeTruthy();
    expect(getByText('2 words')).toBeTruthy();
    expect(getByText('Garden words')).toBeTruthy();
    expect(queryByText('Pick lessons to see them here.')).toBeNull();
  });

  it('says so when nothing is chosen yet', () => {
    const { getByText, getByTestId } = renderPreview(draft());
    fireEvent.press(getByTestId('preview-tab-vocab'));
    expect(getByText('Pick lessons to see them here.')).toBeTruthy();
  });

  it('groups chapters by level on the Chapters screen', () => {
    const { getByText, getByTestId } = renderPreview(
      draft({
        chapters: [
          { id: 'c1', categoryTitle: '6B', title: 'Unit 1', url: 'https://x.y' },
          { id: 'c2', categoryTitle: '6B', title: 'Unit 2', url: 'https://x.y' },
          { id: 'c3', categoryTitle: '5A', title: 'Unit 1', url: 'https://x.y', categoryColor: '#A894E8' },
        ],
      })
    );
    fireEvent.press(getByTestId('preview-tab-chapters'));
    expect(getByText('Chapters & Links')).toBeTruthy();
    expect(getByText('6B')).toBeTruthy();
    expect(getByText('2 chapters')).toBeTruthy();
    expect(getByText('5A')).toBeTruthy();
    expect(getByText('1 chapter')).toBeTruthy();
  });
});
