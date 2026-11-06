import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, configure, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.github.io/ellie/',
}));
// The size of the window decides whether the menu sits beside the page or above it.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
// The owner keeps one lesson back from teachers.
jest.mock('../features/packs/ownerOnlyStorage', () => ({
  getOwnerOnlyLessons: jest.fn(() => Promise.resolve({ vocabulary: ['KEPT'], grammar: [] })),
  noOwnerOnly: () => ({ vocabulary: [], grammar: [] }),
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
}));
// The share card draws a QR code after it mounts; nothing here looks at it, and a late state update only makes act() warnings.
jest.mock('../features/packs/teacherShare', () => ({
  ...jest.requireActual('../features/packs/teacherShare'),
  makeQrDataUrl: jest.fn(() => new Promise(() => {})),
}));
jest.mock('../features/packs/teacherPackApi', () => ({
  ...jest.requireActual('../features/packs/teacherPackApi'),
  fetchTeacherSpace: jest.fn(),
  fetchLiveContent: jest.fn(),
  publishLiveContent: jest.fn(),
  publishTeacherPack: jest.fn(),
}));

import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { promotedVocabularyLessons } from '../content/lessons/promotedVocabulary';
import TeacherSpaceScreen from '../features/packs/TeacherSpaceScreen';
import { StudioTextProvider } from '../features/packs/studioText';
import { fetchLiveContent, fetchTeacherSpace, publishLiveContent, publishTeacherPack } from '../features/packs/teacherPackApi';

jest.setTimeout(30000);
// The first screen of a test is slow to build; give the waits room.
configure({ asyncUtilTimeout: 10000 });

// A desktop window (the menu beside the page) unless a test says otherwise.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const useWindowDimensionsMock = require('react-native/Libraries/Utilities/useWindowDimensions').default as jest.Mock;
const useWindow = (width: number) => useWindowDimensionsMock.mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });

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
const live = { version: 1, publishedAt: '', lessons: [], chapters: [], grammarLessons: [], edits: { chapters: {}, vocabulary: {}, grammar: {} }, stats: [] };

const open = (signOut = jest.fn()) =>
  render(
    <StudioTextProvider>
      <TeacherSpaceScreen username="someone" onSignOut={signOut} />
    </StudioTextProvider>
  );

const asOwner = () => {
  jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isAdmin: true }) as any);
  jest.mocked(fetchLiveContent).mockResolvedValue(live as any);
  return open();
};

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});
beforeEach(() => {
  useWindow(1280);
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === 'Continue')?.onPress?.();
  });
  // The first-visit tour has been seen, so it does not get in the way.
  jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) => Promise.resolve(key === '@ellie_studio_tour_v1' ? '1' : null));
});
afterEach(() => jest.restoreAllMocks());

describe('the shell', () => {
  it('opens the owner on the Overview, with the five menu items, each with its one-line subtitle', async () => {
    const { findAllByText, getAllByText, getByText } = asOwner();
    expect((await findAllByText('Overview')).length).toBeGreaterThan(0);
    for (const [label, hint] of [
      ['Vocabulary', 'Word lists'],
      ['Grammar', 'Rules and exercises'],
      ['Chapters', 'Lessons for a class'],
      ['Teachers', 'Manage access'],
    ]) {
      expect(getAllByText(label).length).toBeGreaterThan(0);
      expect(getByText(hint)).toBeTruthy();
    }
    expect(getByText('What students see')).toBeTruthy();
  });

  it('marks the page you are on, and moves the mark when you go somewhere else', async () => {
    const { findAllByText, getAllByText } = asOwner();
    await findAllByText('Overview');
    const current = (label: string) => getAllByText(label).map((node) => {
      let element: any = node;
      while (element && element.props?.['aria-current'] === undefined && element.parent) element = element.parent;
      return element?.props?.['aria-current'];
    });
    expect(current('Overview')).toContain('page');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    await waitFor(() => expect(current('Vocabulary')).toContain('page'));
    expect(current('Overview')).not.toContain('page');
  });

  it('has the original-Ellie link in the menu, and none in the header', async () => {
    const { findAllByText, getAllByLabelText, queryByText } = asOwner();
    await findAllByText('Overview');
    expect(getAllByLabelText('Open Ellie as a student').length).toBe(1);
    expect(queryByText('Open the original Ellie')).toBeNull();
    expect(getAllByLabelText('Open Ellie as a student')[0].props.accessibilityRole).toBe('link');
  });

  it('keeps Sign out in the account menu, not in the header', async () => {
    const signOut = jest.fn();
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ isAdmin: true }) as any);
    jest.mocked(fetchLiveContent).mockResolvedValue(live as any);
    const { findAllByText, getByLabelText, queryByLabelText, getByText } = open(signOut);
    await findAllByText('Overview');
    expect(queryByLabelText('Sign out (someone)')).toBeNull();
    fireEvent.press(getByLabelText('Account menu: someone'));
    fireEvent.press(getByLabelText('Sign out (someone)'));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(getByText('someone')).toBeTruthy();
  });

  it('has the language and theme controls with names a screen reader can say', async () => {
    const { findAllByText, getByLabelText } = asOwner();
    await findAllByText('Overview');
    expect(getByLabelText('English').props.accessibilityRole).toBe('radio');
    expect(getByLabelText('Français')).toBeTruthy();
    expect(getByLabelText(/Switch to (dark|light)/i)).toBeTruthy();
  });

  it('shows a teacher their own Ellie only: no owner pages and no way to the original Ellie', async () => {
    jest.mocked(fetchLiveContent).mockClear();
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({}) as any);
    const { findAllByText, queryByText, getAllByText } = open();
    expect((await findAllByText('Your Ellie')).length).toBeGreaterThan(0);
    expect(getAllByText('Mrs Martin').length).toBeGreaterThan(0);
    expect(queryByText('Overview')).toBeNull();
    expect(queryByText('Teachers')).toBeNull();
    expect(fetchLiveContent).not.toHaveBeenCalled();
  });
});

describe('the bar at the bottom', () => {
  it('says published, with no button to press, when there is nothing to publish', async () => {
    const { findAllByText, getByText, queryByText } = asOwner();
    await findAllByText('Overview');
    expect(getByText('Published')).toBeTruthy();
    expect(getByText('Your students have the latest version.')).toBeTruthy();
    expect(getByText('Up to date')).toBeTruthy();
    expect(queryByText('Publish to my students')).toBeNull();
  });

  it('offers to publish once a change has been saved, and publishes it', async () => {
    jest.mocked(publishLiveContent).mockResolvedValue({ version: 2, publishedAt: '2026-10-28T00:00:00Z' } as any);
    const { findAllByText, findByText, getAllByText, getByText, getByLabelText, queryByText } = asOwner();
    await findAllByText('Overview');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    fireEvent.press(await findAllByText('Add your first word list').then((nodes) => nodes[0]));
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.changeText(getByLabelText('Words'), 'cat, chat');
    // An unsaved draft: three choices.
    expect(getByText('Draft not saved')).toBeTruthy();
    expect(getByText("Students won't see this lesson until you publish it.")).toBeTruthy();
    expect(getByText('Discard')).toBeTruthy();
    expect(getByText('Save and publish')).toBeTruthy();
    fireEvent.press(getByText('Save draft'));

    // Saved in the pack, not yet published.
    expect(await findAllByText('Not published yet')).toBeTruthy();
    expect(getByText(/Vocabulary: 1 new/)).toBeTruthy();
    fireEvent.press(getByText('Publish to my students'));
    // The lesson has no picture: a gentle check first, and the owner publishes anyway.
    fireEvent.press(await findByText('Publish anyway'));
    await waitFor(() => expect(publishLiveContent).toHaveBeenCalledTimes(1));
    expect(jest.mocked(publishLiveContent).mock.calls[0][0].lessons[0]).toMatchObject({ title: 'Pets' });
    expect(await findAllByText('Published')).toBeTruthy();
    expect(queryByText('Not published yet')).toBeNull();
  });

  it('saves and publishes in one go, publishing the lesson that was just written', async () => {
    jest.mocked(publishLiveContent).mockResolvedValue({ version: 2, publishedAt: '2026-10-28T00:00:00Z' } as any);
    const { findAllByText, findByText, getAllByText, getByText, getByLabelText } = asOwner();
    await findAllByText('Overview');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    fireEvent.press((await findAllByText('Add your first word list'))[0]);
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.changeText(getByLabelText('Words'), 'cat, chat');
    fireEvent.press(getByText('Save and publish'));
    fireEvent.press(await findByText('Publish anyway'));
    await waitFor(() => expect(publishLiveContent).toHaveBeenCalled());
    expect(jest.mocked(publishLiveContent).mock.calls.slice(-1)[0][0].lessons.map((lesson: any) => lesson.title)).toEqual(['Pets']);
    // Let the publish finish and the screen settle before the test ends, so nothing updates after it.
    await act(async () => {});
  });

  it('says what is missing in the bar, and leaves the save buttons off, until the draft can be saved', async () => {
    const { findAllByText, getAllByText, getByText, getByLabelText } = asOwner();
    await findAllByText('Overview');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    fireEvent.press((await findAllByText('Add your first word list'))[0]);
    fireEvent.changeText(getByLabelText('Words'), 'cat, chat');
    expect(getByText('Add a title to continue.')).toBeTruthy();
    fireEvent.press(getByText('Save draft'));
    expect(getByText('Draft not saved')).toBeTruthy();
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    expect(getByText("Students won't see this lesson until you publish it.")).toBeTruthy();
  });

  it('discards a draft after asking, and goes back to the list', async () => {
    const { findAllByText, getAllByText, getByText, getByLabelText, queryByText } = asOwner();
    await findAllByText('Overview');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    fireEvent.press((await findAllByText('Add your first word list'))[0]);
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.press(getByText('Discard'));
    expect(Alert.alert).toHaveBeenCalled();
    expect(queryByText('Draft not saved')).toBeNull();
    expect(getByText("You haven't added a word list yet")).toBeTruthy();
    expect(getByText('Published')).toBeTruthy();
  });

  it('asks before leaving a page that holds a draft', async () => {
    const { findAllByText, getAllByText, getByLabelText, getByText } = asOwner();
    await findAllByText('Overview');
    fireEvent.press(getAllByText('Vocabulary')[0]);
    fireEvent.press((await findAllByText('Add your first word list'))[0]);
    fireEvent.changeText(getByLabelText('Lesson name'), 'Pets');
    fireEvent.press(getAllByText('Chapters')[0]);
    expect(Alert.alert).toHaveBeenCalled();
    expect(await findAllByText(/chapter/i)).toBeTruthy();
    expect(getByText("You haven't built a chapter yet")).toBeTruthy();
  });

  it('publishes a teacher’s class without a lesson the owner keeps back, even if it was picked earlier', async () => {
    jest.mocked(publishTeacherPack).mockResolvedValue({ version: 3, publishedAt: '2026-10-28T00:00:00Z' } as any);
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({ packs: [{ ...pack, libraryIds: ['KEPT', 'OK'] }] }) as any);
    const { findAllByText, getByLabelText, getByText } = open();
    await findAllByText('Your Ellie');
    fireEvent.changeText(getByLabelText(/^Welcome message/), 'Hello class');
    fireEvent.press(getByText('Publish to my students'));
    await waitFor(() => expect(publishTeacherPack).toHaveBeenCalled());
    expect(jest.mocked(publishTeacherPack).mock.calls.slice(-1)[0][0].libraryIds).toEqual(['OK']);
    await act(async () => {});
  });

  it('shows the teacher’s version of the same bar', async () => {
    jest.mocked(publishTeacherPack).mockResolvedValue({ version: 3, publishedAt: '2026-10-28T00:00:00Z' } as any);
    jest.mocked(fetchTeacherSpace).mockResolvedValue(space({}) as any);
    const { findAllByText, getByText } = open();
    await findAllByText('Your Ellie');
    expect(getByText('Published')).toBeTruthy();
    expect(getByText('Up to date')).toBeTruthy();
  });
});

describe('the search field in the header', () => {
  const lesson = vocabularyCategories.flatMap((entry) => entry.lessons).find((item: any) => !promotedVocabularyLessons.some((promoted: any) => String(promoted.id) === String(item.id))) as any;
  const placeholder = 'Search words, lessons and chapters';

  it('is one field, and says what it needs before it finds anything', async () => {
    const { findAllByText, getAllByPlaceholderText, getByText, getByLabelText } = asOwner();
    await findAllByText('Overview');
    expect(getAllByPlaceholderText(placeholder)).toHaveLength(1);
    fireEvent(getByLabelText(placeholder), 'focus');
    fireEvent.changeText(getByLabelText(placeholder), 'a');
    expect(getByText('Type at least 2 letters.')).toBeTruthy();
    fireEvent.changeText(getByLabelText(placeholder), 'zzzzqqqq');
    expect(getByText('Nothing found.')).toBeTruthy();
  });

  it('finds a lesson and opens its page with the list filtered to it', async () => {
    const { findAllByText, getByLabelText, findByLabelText, findByDisplayValue } = asOwner();
    await findAllByText('Overview');
    fireEvent(getByLabelText(placeholder), 'focus');
    fireEvent.changeText(getByLabelText(placeholder), String(lesson.title));
    fireEvent.press(await findByLabelText(String(lesson.title)));
    expect(await findByDisplayValue(String(lesson.title))).toBeTruthy();
  });

  it('finds a word and takes you to the lesson it is in', async () => {
    const word = (lesson.flashcards ?? []).flatMap((card: any) => (Array.isArray(card.words) ? card.words : [card]))[0];
    const { findAllByText, getByLabelText, findByText, findByDisplayValue } = asOwner();
    await findAllByText('Overview');
    fireEvent(getByLabelText(placeholder), 'focus');
    fireEvent.changeText(getByLabelText(placeholder), String(word.english));
    expect(await findByText('Words')).toBeTruthy();
    const results = await findAllByText(/ · /);
    fireEvent.press(results[0]);
    expect(await findByDisplayValue(/.+/)).toBeTruthy();
  });
});

describe('the first visit', () => {
  it('shows three tips once, and not again once “Got it” was pressed', async () => {
    jest.mocked(AsyncStorage.getItem).mockImplementation(() => Promise.resolve(null));
    const first = asOwner();
    fireEvent.press(await first.findByText('Got it'));
    expect(first.queryByText('Welcome to Studio')).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('@ellie_studio_tour_v1', '1');
  });
});
