import { fireEvent, render, waitFor } from '@testing-library/react-native';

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
jest.mock('../features/packs/teacherPackApi', () => ({
  ...jest.requireActual('../features/packs/teacherPackApi'),
  fetchTeacherSpace: jest.fn(),
  fetchLiveContent: jest.fn(),
}));

import TeacherSpaceScreen from '../features/packs/TeacherSpaceScreen';
import { StudioTextProvider } from '../features/packs/studioText';
import { fetchLiveContent, fetchTeacherSpace } from '../features/packs/teacherPackApi';

// One Studio for everyone: what each account sees depends on who signed in.
const pack = {
  code: 'ABCD-23',
  name: 'Mrs Martin',
  version: 2,
  publishedAt: '2026-10-08T00:00:00Z',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
};
const space = (patch: object) => ({ isTeacher: true, isAdmin: false, suspended: false, packs: [pack], stats: [], ...patch });

const open = () =>
  render(
    <StudioTextProvider>
      <TeacherSpaceScreen username="someone" onSignOut={jest.fn()} />
    </StudioTextProvider>
  );

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});

describe('the one Ellie Studio', () => {
  it('opens the owner straight into the original Ellie, with the owner screens and the switch to a teacher version', async () => {
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isAdmin: true }) as any);
    jest.mocked(fetchLiveContent).mockResolvedValue({
      version: 1,
      publishedAt: '',
      lessons: [],
      chapters: [],
      grammarLessons: [],
      edits: { chapters: {}, vocabulary: {}, grammar: {} },
      stats: [],
    });
    const { findAllByText, getAllByText } = open();
    // One page each for vocabulary, grammar and chapters, instead of a separate screen for what is already in the app.
    expect((await findAllByText('Vocabulary')).length).toBeGreaterThan(0);
    expect(getAllByText('Grammar').length).toBeGreaterThan(0);
    expect(getAllByText('Chapters').length).toBeGreaterThan(0);
    expect(getAllByText('My teacher version').length).toBeGreaterThan(0);
    await waitFor(() => expect(fetchLiveContent).toHaveBeenCalled());
  });

  it('shows what is already in the app on the same page, in a second tab, and can sort it A to Z', async () => {
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isAdmin: true }) as any);
    jest.mocked(fetchLiveContent).mockResolvedValue({
      version: 1,
      publishedAt: '',
      lessons: [],
      chapters: [],
      grammarLessons: [],
      edits: { chapters: {}, vocabulary: {}, grammar: {} },
      stats: [],
    });
    const { findAllByText, getAllByText, getByText, queryByText } = open();
    fireEvent.press((await findAllByText('Vocabulary'))[0]);
    expect(queryByText('Lessons already in Ellie')).toBeNull();
    fireEvent.press(getByText('Already in Ellie'));
    expect(getByText('Lessons already in Ellie')).toBeTruthy();
    fireEvent.press(getByText('A to Z'));
    expect(getAllByText('A to Z').length).toBeGreaterThan(1);
  });

  it('shows a teacher their own Ellie only: no owner screens, no way to the original Ellie', async () => {
    jest.mocked(fetchLiveContent).mockClear();
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({}) as any);
    const { findAllByText, queryByText } = open();
    expect((await findAllByText('Your lessons')).length).toBeGreaterThan(0);
    expect(queryByText('Existing lessons')).toBeNull();
    expect(queryByText('Existing chapters')).toBeNull();
    expect(queryByText('Original Ellie')).toBeNull();
    expect(fetchLiveContent).not.toHaveBeenCalled();
  });
});
