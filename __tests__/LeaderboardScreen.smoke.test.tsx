import { AccessibilityInfo } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockSession: { current: any } = { current: { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } } };
const mockConfigured = { current: true };
const mockMyAvatar: { current: { avatarId?: string; colorId?: string } } = { current: {} };
const mockUpdateName = jest.fn((_name: string) => Promise.resolve());
const mockReducedMotion = { current: true };
const mockNavigate = jest.fn();
const mockFetchLeaderboard = jest.fn();
const mockSetHidden = jest.fn((_hidden: boolean) => Promise.resolve());
const mockFetchWeekResults = jest.fn((): Promise<unknown> => Promise.resolve(null));

jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({
    isConfigured: mockConfigured.current,
    session: mockSession.current,
    accountAvatarId: mockMyAvatar.current.avatarId,
    accountAvatarColorId: mockMyAvatar.current.colorId,
    updateAccountDisplayName: (name: string) => mockUpdateName(name),
  }),
}));

jest.mock('../features/account/accountStorage', () => ({
  fetchLeaderboard: (scope: string) => mockFetchLeaderboard(scope),
  setLeaderboardHidden: (hidden: boolean) => mockSetHidden(hidden),
  fetchWeekResults: () => mockFetchWeekResults(),
  flushQueuedCloudUploads: jest.fn(() => Promise.resolve()),
  isLeaderboardUnavailable: (error: any) => error?.code === 'leaderboard-unavailable',
}));

jest.mock('../features/progress/dailyXpStorage', () => ({
  syncDailyXpToCloud: jest.fn(() => Promise.resolve()),
  getWeekXp: jest.fn(() =>
    Promise.resolve({ weekStart: '2026-10-26', xp: 240, sources: { grammar: 140, vocabulary: 60, bonus: 0, other: 0 } })
  ),
}));

jest.mock('../features/shared/useReducedMotion', () => ({
  __esModule: true,
  default: () => mockReducedMotion.current,
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: undefined }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));

// The real avatar draws pictures from the app's assets; a stand-in that names the picture is enough here.
jest.mock('../features/account/AccountAvatar', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ avatarId, colorId }: any) => <View testID={`avatar:${avatarId}:${colorId}`} />,
  };
});

import LeaderboardScreen from '../features/leaderboard/LeaderboardScreen';
import { forgetWeekResultsCache } from '../features/leaderboard/weekResultsStorage';

const row = (place: number, name: string, xp: number, me = false, avatarId: string | null = null, colorId: string | null = null) => ({
  place,
  name,
  xp,
  me,
  key: `k${place}`,
  avatarId,
  colorId,
});

const sixth = {
  scope: 'week',
  weekStart: '2026-10-26',
  total: 30,
  hidden: false,
  mePlace: 6,
  rows: [
    row(1, 'Alice', 500, false, 'avatar-open-book', 'forest'), row(2, 'Bob', 400), row(3, 'Cleo', 300),
    row(4, 'Dan', 250), row(5, 'Eve', 220), row(6, 'me', 200, true, 'avatar-thumbsup', 'ocean'), row(7, 'Finn', 190, false, 'avatar-open-book', 'rose'), row(8, 'Gus', 150),
  ],
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  mockSession.current = { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } };
  mockConfigured.current = true;
  mockMyAvatar.current = {};
  mockReducedMotion.current = true;
  mockNavigate.mockClear();
  mockSetHidden.mockClear();
  mockUpdateName.mockClear();
  mockFetchLeaderboard.mockReset();
  mockFetchLeaderboard.mockResolvedValue(sixth);
  mockFetchWeekResults.mockReset();
  mockFetchWeekResults.mockResolvedValue(null);
  forgetWeekResultsCache();
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
});

describe('LeaderboardScreen', () => {
  it('shows the podium, the places around the student and a nudge to the next one up', async () => {
    const { findByText, getByText, getAllByText } = render(<LeaderboardScreen />);

    expect(await findByText('Alice')).toBeTruthy();
    expect(getByText('Bob')).toBeTruthy();
    expect(getByText('Cleo')).toBeTruthy();
    expect(getByText('YOUR SPOT')).toBeTruthy();
    // Student's own row reads "You"; the places around them are named.
    expect(getByText('You')).toBeTruthy();
    expect(getByText('Dan')).toBeTruthy();
    expect(getByText('Gus')).toBeTruthy();
    expect(getByText('Only 20 XP behind Eve')).toBeTruthy();
    expect(getByText('XP this week')).toBeTruthy();
    // The winner is on the podium only, not repeated in the list.
    expect(getAllByText('Alice')).toHaveLength(1);
  });

  it('shows the picture each student chose, and an initial for one who has not chosen yet', async () => {
    const { findByText, getByTestId, getByText, queryByTestId } = render(<LeaderboardScreen />);
    await findByText('Alice');

    expect(getByTestId('avatar:avatar-open-book:forest')).toBeTruthy();
    expect(getByTestId('avatar:avatar-thumbsup:ocean')).toBeTruthy();
    expect(getByTestId('avatar:avatar-open-book:rose')).toBeTruthy();
    // Bob and Dan have no picture on the server yet: their initial stands in, and no avatar is drawn for them.
    expect(getByText('B')).toBeTruthy();
    expect(getByText('D')).toBeTruthy();
    expect(queryByTestId('avatar:null:null')).toBeNull();
  });

  it('shows the student their own picture from their device, even if the server has none', async () => {
    mockFetchLeaderboard.mockResolvedValue({
      ...sixth,
      rows: sixth.rows.map((r) => (r.me ? { ...r, avatarId: null, colorId: null } : r)),
    });
    mockMyAvatar.current = { avatarId: 'avatar-saturn', colorId: 'violet' };
    const { findByText, getByTestId } = render(<LeaderboardScreen />);
    await findByText('Alice');

    expect(getByTestId('avatar:avatar-saturn:violet')).toBeTruthy();
  });

  it('shows only an initial for a student whose name is an e-mail address', async () => {
    mockFetchLeaderboard.mockResolvedValue({
      ...sixth,
      rows: sixth.rows.map((r) => (r.place === 4 ? { ...r, name: 'elenajeanney26gmail.com' } : r)),
    });
    const { findByText, queryByText } = render(<LeaderboardScreen />);
    await findByText('Alice');

    expect(queryByText(/gmail/)).toBeNull();
    expect(await findByText('E•••')).toBeTruthy();
  });

  describe('asking a student with an e-mail name for a nickname', () => {
    const emailSession = () => ({ token: 't', user: { id: 'me-id', username: 'elena', displayName: 'elenajeanney26gmail.com', xp: 0 } });

    it('explains in French, and shows what the others will see', async () => {
      mockSession.current = emailSession();
      const { findByText, getByText, getByLabelText } = render(<LeaderboardScreen />);

      expect(await findByText('Choose your name')).toBeTruthy();
      expect(getByText(/ressemble à une adresse e-mail/)).toBeTruthy();
      expect(getByText(/« E••• »/)).toBeTruthy();
      expect(getByLabelText('Save name')).toBeTruthy();
    });

    it('saves the nickname the student writes', async () => {
      mockSession.current = emailSession();
      const { findByLabelText } = render(<LeaderboardScreen />);

      fireEvent.changeText(await findByLabelText('Your nickname'), '  Biscotte  ');
      await act(async () => {
        fireEvent.press(await findByLabelText('Save name'));
      });

      expect(mockUpdateName).toHaveBeenCalledWith('Biscotte');
    });

    it('refuses another e-mail address, and an empty name, without asking the server', async () => {
      mockSession.current = emailSession();
      const { findByLabelText, findByText } = render(<LeaderboardScreen />);
      const input = await findByLabelText('Your nickname');

      await act(async () => {
        fireEvent.press(await findByLabelText('Save name'));
      });
      expect(await findByText('Écris un pseudo.')).toBeTruthy();

      fireEvent.changeText(input, 'moi@gmail.com');
      await act(async () => {
        fireEvent.press(await findByLabelText('Save name'));
      });
      expect(await findByText(/ressemble encore à une adresse e-mail/)).toBeTruthy();
      expect(mockUpdateName).not.toHaveBeenCalled();
    });

    it('shows the reason when saving fails', async () => {
      mockSession.current = emailSession();
      mockUpdateName.mockRejectedValueOnce(new Error('Ce nom n’est pas autorisé.'));
      const { findByLabelText, findByText } = render(<LeaderboardScreen />);

      fireEvent.changeText(await findByLabelText('Your nickname'), 'Biscotte');
      await act(async () => {
        fireEvent.press(await findByLabelText('Save name'));
      });

      expect(await findByText('Ce nom n’est pas autorisé.')).toBeTruthy();
    });

    it('can be put off, and is not shown to a student with a normal name', async () => {
      mockSession.current = emailSession();
      const first = render(<LeaderboardScreen />);
      fireEvent.press(await first.findByLabelText('Not now'));
      expect(first.queryByText('Choose your name')).toBeNull();
      first.unmount();

      mockSession.current = { token: 't', user: { id: 'me-id', username: 'me', displayName: 'Biscotte', xp: 0 } };
      const second = render(<LeaderboardScreen />);
      await second.findByText('Alice');
      expect(second.queryByText('Choose your name')).toBeNull();
    });
  });

  describe('the top 20 list', () => {
    const studentRows = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1, `Student ${i + 1}`, 2000 - i * 10));

    it('opens under the card, and closes again', async () => {
      const { findByLabelText, queryByText, getByText, getByLabelText, getAllByLabelText } = render(<LeaderboardScreen />);
      const open = await findByLabelText('See the top 20');
      expect(queryByText('Top 20')).toBeNull();

      fireEvent.press(open);
      expect(getByText('Top 20')).toBeTruthy();
      // Everyone on the board is in the list, the podium included (Gus is also in the student's spot above it).
      expect(getAllByLabelText('8th place, Gus, 150 XP')).toHaveLength(2);

      fireEvent.press(getByLabelText('Hide the top 20'));
      expect(queryByText('Top 20')).toBeNull();
    });

    it('shows a student outside the top 20 under it, and never the bottom of the class', async () => {
      mockFetchLeaderboard.mockResolvedValue({
        ...sixth,
        total: 90,
        mePlace: 40,
        rows: [...studentRows(20), row(38, 'Near A', 50), row(39, 'Near B', 45), row(40, 'me', 40, true), row(41, 'Near C', 35), row(42, 'Near D', 30)],
      });
      const { findByLabelText, getByLabelText, queryByLabelText, getAllByLabelText } = render(<LeaderboardScreen />);
      fireEvent.press(await findByLabelText('See the top 20'));

      expect(getByLabelText('20th place, Student 20, 1810 XP')).toBeTruthy();
      // The student is in the list's footer and in their spot above it.
      expect(getAllByLabelText('40th place, You, 40 XP')).toHaveLength(2);
      expect(queryByLabelText(/21st place/)).toBeNull();
    });

    it('is not offered when there is nothing more than the podium to list', async () => {
      mockFetchLeaderboard.mockResolvedValue({
        ...sixth,
        mePlace: 2,
        rows: [row(1, 'Alice', 500), row(2, 'me', 400, true), row(3, 'Cleo', 300)],
      });
      const { findByText, queryByLabelText } = render(<LeaderboardScreen />);
      await findByText('Alice');
      expect(queryByLabelText('See the top 20')).toBeNull();
    });
  });

  it('gives every row a spoken description', async () => {
    const { findByLabelText } = render(<LeaderboardScreen />);

    expect(await findByLabelText('6th place, You, 200 XP')).toBeTruthy();
    expect(await findByLabelText('7th place, Finn, 190 XP')).toBeTruthy();
    expect(await findByLabelText('1st place, Alice, 500 XP')).toBeTruthy();
  });

  it('highlights the podium and hides the list and the nudge for the leader', async () => {
    mockFetchLeaderboard.mockResolvedValue({
      ...sixth,
      mePlace: 1,
      rows: [row(1, 'me', 500, true), row(2, 'Bob', 400), row(3, 'Cleo', 300), row(4, 'Dan', 250)],
    });
    const { findByText, queryByText } = render(<LeaderboardScreen />);

    expect(await findByText('You')).toBeTruthy();
    expect(queryByText('YOUR SPOT')).toBeNull();
    expect(queryByText(/behind/)).toBeNull();
    // Nobody below the podium is shown to someone who is on it.
    expect(queryByText('Dan')).toBeNull();
  });

  it('asks for the school year board when the student switches', async () => {
    const { findByText, getByText, getByLabelText } = render(<LeaderboardScreen />);
    await findByText('Alice');
    expect(mockFetchLeaderboard).toHaveBeenLastCalledWith('week');

    await act(async () => {
      fireEvent.press(getByLabelText('School year'));
    });
    await flush();

    expect(mockFetchLeaderboard).toHaveBeenLastCalledWith('year');
    expect(getByText('XP this school year')).toBeTruthy();
  });

  it('asks for the all time board when the student switches', async () => {
    const { findByText, getByText, getByLabelText } = render(<LeaderboardScreen />);
    await findByText('Alice');

    await act(async () => {
      fireEvent.press(getByLabelText('All time'));
    });
    await flush();

    expect(mockFetchLeaderboard).toHaveBeenLastCalledWith('all');
    expect(getByText('XP all time')).toBeTruthy();
  });

  it('shows the level of each student from their total XP', async () => {
    // 392 XP is exactly level 5.
    mockFetchLeaderboard.mockResolvedValue({
      ...sixth,
      rows: sixth.rows.map((r) => (r.name === 'Alice' ? { ...r, totalXp: 392 } : r)),
    });
    const { findByText, getByLabelText, getAllByText } = render(<LeaderboardScreen />);
    await findByText('Alice');
    expect(getAllByText('Lv 5')).toHaveLength(1);
    expect(getByLabelText('1st place, Alice, Level 5, 500 XP')).toBeTruthy();
  });

  it('lets a student hide themselves', async () => {
    const { findByLabelText } = render(<LeaderboardScreen />);
    const hide = await findByLabelText('Hide me from the leaderboard');

    await act(async () => {
      fireEvent.press(hide);
    });
    await flush();

    expect(mockSetHidden).toHaveBeenCalledWith(true);
  });

  it('offers a way back when a student is hidden', async () => {
    mockFetchLeaderboard.mockResolvedValue({ ...sixth, hidden: true, mePlace: null });
    const { findByLabelText, findByText } = render(<LeaderboardScreen />);

    expect(await findByText(/You are hidden/)).toBeTruthy();
    await act(async () => {
      fireEvent.press(await findByLabelText('Show me on the leaderboard again'));
    });
    await flush();

    expect(mockSetHidden).toHaveBeenCalledWith(false);
  });

  it('asks a signed-out student to sign in', async () => {
    mockSession.current = null;
    const { findByText, getByLabelText } = render(<LeaderboardScreen />);

    expect(await findByText('Join the leaderboard')).toBeTruthy();
    fireEvent.press(getByLabelText('Sign in'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
    expect(mockFetchLeaderboard).not.toHaveBeenCalled();
  });

  it('says it is not open yet when the database part has not been set up', async () => {
    mockFetchLeaderboard.mockRejectedValue(Object.assign(new Error('setup'), { code: 'leaderboard-unavailable' }));
    const { findByText } = render(<LeaderboardScreen />);

    expect(await findByText('Not open yet')).toBeTruthy();
  });

  it('shows a readable error with a retry', async () => {
    mockFetchLeaderboard.mockRejectedValueOnce(new Error('Network request failed'));
    const { findByText, getByLabelText } = render(<LeaderboardScreen />);

    expect(await findByText('Check your internet connection, then try again.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(getByLabelText('Try again'));
    });
    expect(await findByText('Alice')).toBeTruthy();
  });

  it('shows a friendly line instead of a podium when nobody is on the board', async () => {
    mockFetchLeaderboard.mockResolvedValue({ ...sixth, mePlace: null, rows: [], total: 0 });
    const { findByText } = render(<LeaderboardScreen />);

    expect(await findByText('Nobody is on the board yet. Be the first!')).toBeTruthy();
  });

  it('announces a change of place and new XP since the last visit', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) =>
      Promise.resolve(
        key === '@ellie_leaderboard_seen_v1_me-id'
          ? JSON.stringify({ weekStart: '2026-10-26', xp: 200, sources: { grammar: 100, vocabulary: 60, bonus: 0, other: 0 }, place: 7 })
          : null
      )
    );

    const { findByText } = render(<LeaderboardScreen />);
    await findByText('Alice');

    expect(announce).toHaveBeenCalledWith('You earned 40 XP from Grammar. You moved up to 6th');
    announce.mockRestore();
  });

  it('plays its opening animation without breaking when motion is allowed', async () => {
    mockReducedMotion.current = false;
    jest.mocked(AsyncStorage.getItem).mockImplementation((key: string) =>
      Promise.resolve(
        key === '@ellie_leaderboard_seen_v1_me-id'
          ? JSON.stringify({ weekStart: '2026-10-26', xp: 200, sources: { grammar: 100, vocabulary: 60, bonus: 0, other: 0 }, place: 7 })
          : null
      )
    );

    const { findByText, getByText, unmount } = render(<LeaderboardScreen />);
    expect(await findByText('Alice')).toBeTruthy();
    expect(getByText('YOUR SPOT')).toBeTruthy();
    // The chip is hidden from screen readers on purpose (the announcement says the same thing).
    expect(getByText('+40 XP · Grammar', { includeHiddenElements: true })).toBeTruthy();
    unmount();
  });
});

describe('Last week row', () => {
  const lastWeek = {
    weekStart: '2026-11-09', hidden: false, place: 1204, xp: 1200, total: 2480, previousPlace: 1300, top: [],
  };

  it('reopens the week results in their final state', async () => {
    mockFetchWeekResults.mockResolvedValue(lastWeek);
    const { findByText, getByLabelText } = render(<LeaderboardScreen />);

    expect(await findByText('Last week: 1,204th')).toBeTruthy();
    fireEvent.press(getByLabelText('Last week: 1,204th. See results'));
    expect(mockNavigate).toHaveBeenCalledWith('WeekResults', {
      results: expect.objectContaining({ place: 1204 }),
      replay: true,
      from: 'leaderboard',
    });
  });

  it('is not there without a place last week', async () => {
    mockFetchWeekResults.mockResolvedValue({ ...lastWeek, place: null, xp: 0 });
    const { findByText, queryByText } = render(<LeaderboardScreen />);
    await findByText('Alice');
    expect(queryByText(/Last week/)).toBeNull();
  });
});
