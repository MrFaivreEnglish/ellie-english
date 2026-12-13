import { act, fireEvent, render } from '@testing-library/react-native';

const mockSession: { current: any } = { current: { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } } };
const mockParams: { current: any } = { current: undefined };
const mockNavigate = jest.fn();
const mockCreate = jest.fn();
const mockJoin = jest.fn();
const mockFinish = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockResults = jest.fn();

jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({ isConfigured: true, session: mockSession.current }),
}));

jest.mock('../features/battle/battleApi', () => ({
  BattleRequestError: class extends Error {
    reason: string | null;
    constructor(message: string, reason: string | null) {
      super(message);
      this.reason = reason;
    }
  },
  createBattle: (...args: unknown[]) => mockCreate(...args),
  joinBattle: (...args: unknown[]) => mockJoin(...args),
  finishBattle: (...args: unknown[]) => mockFinish(...args),
  fetchBattleResults: (...args: unknown[]) => mockResults(...args),
}));

// The board itself is tested with the lesson; here a stand-in that finishes the game when pressed.
const mockGame = { finish: null as null | (() => void) };
jest.mock('../features/vocabulary/useVocabularyGame', () => {
  const React = require('react');
  return {
    useVocabularyGame: () => {
      const [done, setDone] = React.useState(false);
      mockGame.finish = () => setDone(true);
      return {
        gameState: { hasCompletedOnce: done, timer: 41000 },
        matchingGamePairs: { english: [], french: [] },
        initializeGameSet: jest.fn(),
        handleCardPress: jest.fn(),
        matchingMistakeCount: 2,
      };
    },
  };
});
jest.mock('../features/vocabulary/VocabularyMatching', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: () => <View testID="matching-board" /> };
});

const mockGuestsOpen = { current: false };
jest.mock('../features/play/challengesAccess', () => ({
  get GUEST_BATTLES_OPEN() {
    return mockGuestsOpen.current;
  },
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams.current }),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));

import BattleScreen from '../features/battle/BattleScreen';
import { BattleRequestError } from '../features/battle/battleApi';

const results = (players: object[] = []) => ({
  code: 'K7QPZ',
  lessonTitle: 'Animals',
  pairCount: 10,
  closesAt: Date.now() + 300000,
  finishBy: Date.now() + 420000,
  clockOffsetMs: 0,
  isCreator: true,
  players,
});

const game = {
  code: 'K7QPZ',
  lessonTitle: 'Animals',
  words: [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }],
  seed: 5,
  pairsPerSet: 5,
  closesAt: Date.now() + 300000,
  finishBy: Date.now() + 300000,
  clockOffsetMs: 0,
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.current = { token: 't', user: { id: 'me-id' } };
  mockParams.current = undefined;
  mockGuestsOpen.current = false;
});

describe('BattleScreen', () => {
  it('asks a signed-out student to sign in', () => {
    mockSession.current = null;
    const screen = render(<BattleScreen />);
    fireEvent.press(screen.getByText('Sign in'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
  });

  it('joins with a typed code, plays, then sends the time and wrong matches', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 2, scoreMs: 51000 }]));
    const screen = render(<BattleScreen />);

    fireEvent.changeText(screen.getByLabelText('Battle code'), 'k7q-pz');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    expect(mockJoin).toHaveBeenCalledWith('K7QPZ', expect.objectContaining({ guest: false }));
    expect(screen.getByTestId('matching-board')).toBeTruthy();

    act(() => mockGame.finish?.());
    await flush();
    expect(mockFinish).toHaveBeenCalledWith('K7QPZ', 41000, 2, { guest: false });
    expect(screen.getByText('51.0s')).toBeTruthy();
    expect(screen.getByText('You finished!')).toBeTruthy();
  });

  it('starts a battle from a lesson and shows the code to share', async () => {
    mockParams.current = { start: { lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();

    expect(mockCreate).toHaveBeenCalledWith('Animals', game.words, 5);
    expect(screen.getByLabelText('Code K 7 Q P Z')).toBeTruthy();
    expect(screen.getByText('Nobody has joined yet.')).toBeTruthy();
  });

  it('sends the student to the Vocabulary list to pick a topic, then starts the battle on it', async () => {
    const screen = render(<BattleScreen />);
    fireEvent.press(screen.getByText('Choose a topic'));
    expect(mockNavigate).toHaveBeenCalledWith('BattleTopicPicker', { pickForBattle: true });

    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    mockParams.current = { start: { lessonTitle: 'Weather', words: game.words } };
    screen.rerender(<BattleScreen />);
    await flush();

    expect(mockCreate).toHaveBeenCalledWith('Weather', game.words, 5);
    expect(screen.getByLabelText('Code K 7 Q P Z')).toBeTruthy();
  });

  it('sends the result again when the connection drops, and offers a button when it never gets through', async () => {
    jest.useFakeTimers();
    try {
      mockJoin.mockResolvedValue(game);
      mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: false, timeMs: null, mistakes: null, scoreMs: null }]));
      mockFinish.mockRejectedValue(new BattleRequestError('Could not reach the battle. Check your connection.', null));
      const screen = render(<BattleScreen />);
      fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
      fireEvent.press(screen.getByText('Play'));
      await flush();
      act(() => mockGame.finish?.());
      await flush();
      await act(async () => { jest.advanceTimersByTime(1500); });
      await flush();
      await act(async () => { jest.advanceTimersByTime(3000); });
      await flush();
      expect(mockFinish).toHaveBeenCalledTimes(3);
      expect(screen.getByText('Could not reach the battle. Check your connection.')).toBeTruthy();

      mockFinish.mockResolvedValue(undefined);
      fireEvent.press(screen.getByText('Send my result again'));
      await flush();
      expect(mockFinish).toHaveBeenCalledTimes(4);
      expect(screen.queryByText('Send my result again')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not retry a result the server refused', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results());
    mockFinish.mockRejectedValue(new BattleRequestError('This battle is over.', 'battle_closed'));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();
    expect(mockFinish).toHaveBeenCalledTimes(1);
    expect(screen.getByText('This battle is over.')).toBeTruthy();
    expect(screen.queryByText('Send my result again')).toBeNull();
  });

  it('offers to try joining again when the server was not reached', async () => {
    mockJoin.mockRejectedValueOnce(new BattleRequestError('Could not reach the battle. Check your connection.', null));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    mockJoin.mockResolvedValue(game);
    fireEvent.press(screen.getByText('Try again'));
    await flush();
    expect(mockJoin).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('matching-board')).toBeTruthy();
  });

  it('asks a signed-out player to sign in while guests cannot join', () => {
    mockSession.current = null;
    const screen = render(<BattleScreen />);
    expect(screen.getByText('Sign in to battle')).toBeTruthy();
    expect(screen.queryByLabelText('Battle code')).toBeNull();
  });

  it('lets a guest join under a drawn name and avatar, and draws another when the name is taken', async () => {
    mockSession.current = null;
    mockGuestsOpen.current = true;
    mockJoin
      .mockRejectedValueOnce(new BattleRequestError('Someone already has this name here.', 'battle_name_taken'))
      .mockResolvedValueOnce({ ...game, guestName: 'Lucky Owl', guestAvatarId: 'avatar-cat', guestColorId: 'rose' });
    const screen = render(<BattleScreen />);

    expect(screen.getByText('You play as')).toBeTruthy();
    expect(screen.getByText('Start your own battle')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    await flush();

    expect(mockJoin).toHaveBeenCalledTimes(2);
    const [first, second] = mockJoin.mock.calls.map((call) => call[1].guestAs);
    expect(mockJoin.mock.calls[0][1].guest).toBe(true);
    expect(first.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(second.name).not.toBe(first.name);
    expect(typeof second.avatarId).toBe('string');
    expect(screen.getByTestId('matching-board')).toBeTruthy();
  });

  it('does not let a guest start a battle', () => {
    mockSession.current = null;
    mockGuestsOpen.current = true;
    mockParams.current = { start: { lessonTitle: 'Animals', words: game.words } };
    const screen = render(<BattleScreen />);
    expect(screen.getByText('Sign in to start a battle')).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('explains a refused code', async () => {
    mockJoin.mockRejectedValue(new Error('You have already played this battle: one try each.'));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    expect(screen.getByText('You have already played this battle: one try each.')).toBeTruthy();
  });
});
