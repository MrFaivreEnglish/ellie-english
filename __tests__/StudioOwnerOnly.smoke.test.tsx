import { render, waitFor } from '@testing-library/react-native';

// The owner-only Studio (npm run build:studio:owner): the flag is on for this whole file.
jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  studioOwnerOnly: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.github.io/ellie/',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
  signInWithSupabase: jest.fn(),
  createSupabaseAccount: jest.fn(),
}));
jest.mock('../features/packs/teacherPackApi', () => ({
  ...jest.requireActual('../features/packs/teacherPackApi'),
  fetchTeacherSpace: jest.fn(),
  fetchLiveContent: jest.fn(),
}));

import StudioLogin from '../studio/StudioLogin';
import TeacherSpaceScreen from '../features/packs/TeacherSpaceScreen';
import { StudioTextProvider } from '../features/packs/studioText';
import { fetchLiveContent, fetchTeacherSpace } from '../features/packs/teacherPackApi';

const space = (patch: object) => ({ isTeacher: false, isAdmin: false, suspended: false, packs: [], stats: [], ...patch });

const open = () =>
  render(
    <StudioTextProvider>
      <TeacherSpaceScreen username="someone" onSignOut={jest.fn()} />
    </StudioTextProvider>
  );

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});

describe('the owner-only Studio', () => {
  it('has no way to create an account on the sign-in page', () => {
    const { queryByText, getByText } = render(
      <StudioTextProvider>
        <StudioLogin onSignedIn={jest.fn()} />
      </StudioTextProvider>
    );
    expect(getByText('Sign in')).toBeTruthy();
    expect(queryByText(/create/i)).toBeNull();
    expect(queryByText(/no account/i)).toBeNull();
  });

  it('turns away anyone who is not the owner, without offering to become a teacher', async () => {
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({}) as any);
    const { findByText, queryByText } = open();
    expect(await findByText('Owner only')).toBeTruthy();
    expect(queryByText(/start building/i)).toBeNull();
    expect(fetchLiveContent).not.toHaveBeenCalled();
  });

  it('turns away a teacher too', async () => {
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isTeacher: true }) as any);
    const { findByText } = open();
    expect(await findByText('Owner only')).toBeTruthy();
  });

  it('opens the owner straight into the original Ellie, with no teacher workspace to switch to', async () => {
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isTeacher: true, isAdmin: true }) as any);
    jest.mocked(fetchLiveContent).mockResolvedValue({
      version: 1,
      publishedAt: '',
      lessons: [],
      chapters: [],
      grammarLessons: [],
      edits: { chapters: {}, vocabulary: {}, grammar: {} },
      stats: [],
    });
    const { findAllByText, queryByText } = open();
    expect((await findAllByText('Existing lessons')).length).toBeGreaterThan(0);
    await waitFor(() => expect(fetchLiveContent).toHaveBeenCalled());
    expect(queryByText('My teacher version')).toBeNull();
  });
});
