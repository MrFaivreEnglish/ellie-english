import { act, fireEvent, render } from '@testing-library/react-native';

const mockSession: { current: any } = { current: { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } } };
const mockParams: { current: any } = { current: undefined };
const mockNavigate = jest.fn();
const mockCreate = jest.fn();
const mockJoin = jest.fn();
const mockFinish = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockResults = jest.fn();
const mockLeave = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockPreventRemove = jest.fn();
const mockDispatch = jest.fn();
const mockConfirm = jest.fn();
const mockStart = jest.fn();
const mockLobby = jest.fn();
const mockCancel = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockSetTournament = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockListeners: Record<string, () => void> = {};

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
  leaveBattle: (...args: unknown[]) => mockLeave(...args),
  startBattle: (...args: unknown[]) => mockStart(...args),
  fetchBattleLobby: (...args: unknown[]) => mockLobby(...args),
  cancelBattle: (...args: unknown[]) => mockCancel(...args),
  setBattleTournament: (...args: unknown[]) => mockSetTournament(...args),
}));

jest.mock('../features/lessons/admin/adminDialogs', () => ({
  confirmDestructive: (...args: unknown[]) => mockConfirm(...args),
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
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: () => mockListeners.beforeRemove?.(),
    dispatch: mockDispatch,
    addListener: (event: string, listener: () => void) => {
      mockListeners[event] = listener;
      return () => { if (mockListeners[event] === listener) delete mockListeners[event]; };
    },
  }),
  useRoute: () => ({ params: mockParams.current }),
  usePreventRemove: (...args: unknown[]) => mockPreventRemove(...args),
  useIsFocused: () => true,
}));

import BattleScreen from '../features/battle/BattleScreen';
import { BattleRequestError } from '../features/battle/battleApi';

const results = (players: object[] = [], extra: object = {}) => ({
  code: 'K7QPZ',
  roomCode: 'K7QPZ',
  round: 1,
  next: null,
  game: 'matching',
  lessonTitle: 'Animals',
  pairCount: 10,
  closesAt: Date.now() + 300000,
  finishBy: Date.now() + 420000,
  clockOffsetMs: 0,
  isCreator: true,
  players,
  ...extra,
});

const game = {
  code: 'K7QPZ',
  roomCode: 'K7QPZ',
  round: 1,
  game: 'matching',
  lessonTitle: 'Animals',
  words: [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }],
  seed: 5,
  pairsPerSet: 5,
  closesAt: Date.now() + 300000,
  startedAt: Date.now() - 1000,
  finishBy: Date.now() + 300000,
  clockOffsetMs: 0,
};

const lobby = (players: object[] = [], extra: object = {}) => ({
  code: 'K7QPZ',
  startedAt: null,
  closesAt: Date.now() + 900000,
  clockOffsetMs: 0,
  isCreator: true,
  players,
  ...extra,
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const playOwnGame = async (screen: ReturnType<typeof render>) => {
  mockJoin.mockResolvedValue({ ...game, startedAt: null, finishBy: 0 });
  mockStart.mockResolvedValue(lobby([], { startedAt: Date.now() - 1 }));
  fireEvent.press(screen.getByText('Start and play'));
  await flush();
  await flush();
  act(() => mockGame.finish?.());
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.current = { token: 't', user: { id: 'me-id' } };
  mockParams.current = undefined;
  mockGuestsOpen.current = false;
  mockLobby.mockResolvedValue(lobby());
  Object.keys(mockListeners).forEach((key) => delete mockListeners[key]);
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
    expect(await screen.findByText('You finished!', {}, { timeout: 3000 })).toBeTruthy();
  });

  it('starts a battle from a lesson and shows the code to share', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();

    expect(mockCreate).toHaveBeenCalledWith({ game: 'matching', lessonTitle: 'Animals', words: game.words }, 6);
    expect(screen.getByLabelText('Code K 7 Q P Z')).toBeTruthy();
    expect(screen.getByText('Waiting for players to join...')).toBeTruthy();
  });

  it('shows the host who has joined the waiting room', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    mockLobby.mockResolvedValue(lobby([{ name: 'Tom' }, { name: 'Lucky Owl', isGuest: true }]));
    const screen = render(<BattleScreen />);
    await flush();
    await flush();

    expect(mockLobby).toHaveBeenCalledWith('K7QPZ', { guest: false });
    expect(screen.getByText('Tom')).toBeTruthy();
    expect(screen.getByText('Lucky Owl')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('lets the host only run the board: Start without joining, then the live results with the code', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results([{ name: 'Tom', finished: false }]));
    mockStart.mockResolvedValue(lobby([], { startedAt: Date.now() + 5000 }));
    const screen = render(<BattleScreen />);
    await flush();

    fireEvent.press(screen.getByText("Start, I'm only hosting"));
    await flush();
    await flush();
    expect(mockStart).toHaveBeenCalledWith('K7QPZ');
    expect(mockJoin).not.toHaveBeenCalled();
    expect(screen.queryByTestId('matching-board')).toBeNull();
    expect(screen.getByText(/Late players can join for/)).toBeTruthy();
    expect(screen.getAllByLabelText('Code K 7 Q P Z').length).toBeGreaterThan(0);
  });

  it('puts a player in the waiting room until the host starts, then counts down to the game', async () => {
    jest.useFakeTimers();
    try {
      mockJoin.mockResolvedValue({ ...game, startedAt: null, finishBy: 0 });
      mockLobby.mockResolvedValue(lobby([{ name: 'me', isMe: true }], { isCreator: false }));
      const screen = render(<BattleScreen />);
      fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
      fireEvent.press(screen.getByText('Play'));
      await flush();
      await flush();
      expect(screen.getByText("You're in!")).toBeTruthy();
      expect(screen.getByText('Waiting for the host to start...')).toBeTruthy();
      expect(screen.queryByTestId('matching-board')).toBeNull();

      mockLobby.mockResolvedValue(lobby([], { isCreator: false, startedAt: Date.now() + 6000 }));
      await act(async () => { jest.advanceTimersByTime(3000); });
      await flush();
      expect(screen.getByText('Get ready!')).toBeTruthy();
      expect(screen.queryByTestId('matching-board')).toBeNull();

      await act(async () => { jest.advanceTimersByTime(3500); });
      await flush();
      expect(screen.getByTestId('matching-board')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('lets a player leave the waiting room freely: the server takes them off the list', async () => {
    mockJoin.mockResolvedValue({ ...game, startedAt: null, finishBy: 0 });
    mockLobby.mockResolvedValue(lobby([], { isCreator: false }));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();

    expect(mockPreventRemove.mock.calls[mockPreventRemove.mock.calls.length - 1][0]).toBe(false);
    fireEvent.press(screen.getByLabelText(/back/i));
    expect(mockLeave).toHaveBeenCalledWith('K7QPZ', { guest: false });
  });

  it('closes the battle when the host leaves the waiting room before Start', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();

    fireEvent.press(screen.getByLabelText(/back/i));
    expect(mockCancel).toHaveBeenCalledWith('K7QPZ');
  });

  it('tells players in the waiting room when the host has closed the battle', async () => {
    mockJoin.mockResolvedValue({ ...game, startedAt: null, finishBy: 0 });
    mockLobby.mockRejectedValue(new BattleRequestError('No battle with this code.', 'battle_not_found'));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    await flush();

    expect(screen.getByText('The host closed this battle.')).toBeTruthy();
  });

  it('ends the game when the time runs out: no score is sent', async () => {
    jest.useFakeTimers();
    try {
      mockJoin.mockResolvedValue({ ...game, finishBy: Date.now() + 2000 });
      mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: false }], { isCreator: false }));
      const screen = render(<BattleScreen />);
      fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
      fireEvent.press(screen.getByText('Play'));
      await flush();
      expect(screen.getByTestId('matching-board')).toBeTruthy();

      await act(async () => { jest.advanceTimersByTime(3000); });
      await flush();
      expect(screen.queryByTestId('matching-board')).toBeNull();
      expect(screen.getByText(/Time's up!/)).toBeTruthy();
      expect(mockFinish).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('tells a player who has finished to stay for the next game', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }], { isCreator: false }));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    expect(screen.getByText(/starts by itself/)).toBeTruthy();
  });

  it('asks before a player leaves the room between games, as coming back needs the code', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }], { isCreator: false, tournament: { title: '6e', games: 3 } }));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    const [preventing, onLeave] = mockPreventRemove.mock.calls[mockPreventRemove.mock.calls.length - 1];
    expect(preventing).toBe(true);
    onLeave({ data: { action: { type: 'GO_BACK' } } });
    expect(mockConfirm.mock.calls[0][0]).toBe('Leave the tournament?');
    expect(mockLeave).not.toHaveBeenCalled();
  });

  it('keeps a player between games in the room: no button that sends them to type a code', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }], { isCreator: false }));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    expect(screen.queryByText('Another battle')).toBeNull();
    expect(screen.getByText('Leave the battle')).toBeTruthy();
  });

  it('puts the next game first for the host once nobody is still playing', async () => {
    const first = { game: 'matching', lessonTitle: '6e', words: game.words };
    const second = { game: 'writing', lessonTitle: '6e', words: game.words };
    mockParams.current = { start: first, series: [second] };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results([{ name: 'Lea', finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }], { finishBy: Date.now() - 1000 }));
    const screen = render(<BattleScreen />);
    await flush();
    mockStart.mockResolvedValue(lobby([], { startedAt: Date.now() - 1 }));
    fireEvent.press(screen.getByText("Start, I'm only hosting"));
    await flush();
    await flush();

    expect(screen.getByText('Final results')).toBeTruthy();
    expect(screen.queryByText('Another battle')).toBeNull();
    expect(screen.getByText('Start the next game')).toBeTruthy();
    expect(screen.getByText('Writing')).toBeTruthy();
  });

  it('shows the results to wait for the next game when the code was already played', async () => {
    mockJoin.mockRejectedValue(new BattleRequestError('Already played.', 'battle_already_played'));
    mockResults.mockResolvedValue(results([{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }], { isCreator: false }));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    await flush();

    expect(mockResults).toHaveBeenCalledWith('K7QPZ', { guest: false });
    expect(screen.getByText(/starts by itself/)).toBeTruthy();
  });

  it('shares the game, the topic and the code, never the player\'s name', async () => {
    const { Share } = require('react-native');
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();

    fireEvent.press(screen.getByText('Share the code'));
    expect(share).toHaveBeenCalledWith({ message: 'Join my Ellie battle: Matching - Animals.\nCode:\nK7QPZ\nCopy the code, then in Ellie: Challenges > Paste the code.' });
    share.mockRestore();
  });

  it('sends the student to the right list to pick a topic for each game, then starts the battle on it', async () => {
    const screen = render(<BattleScreen />);
    fireEvent.press(screen.getByLabelText('Start a Matching battle'));
    expect(mockNavigate).toHaveBeenCalledWith('BattleTopicPicker', { pickForBattle: true, game: 'matching' });
    fireEvent.press(screen.getByLabelText('Start a Writing battle'));
    expect(mockNavigate).toHaveBeenCalledWith('BattleTopicPicker', { pickForBattle: true, game: 'writing' });
    fireEvent.press(screen.getByLabelText('Start a Grammar battle'));
    expect(mockNavigate).toHaveBeenCalledWith('BattleGrammarPicker');

    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const topic = { game: 'writing', lessonTitle: 'Weather', words: game.words };
    mockParams.current = { start: topic };
    screen.rerender(<BattleScreen />);
    await flush();

    expect(mockCreate).toHaveBeenCalledWith(topic, 6);
    expect(screen.getByLabelText('Code K 7 Q P Z')).toBeTruthy();
  });

  it('ends the try when a player confirms leaving mid-game: the server is told, then the screen closes', async () => {
    mockJoin.mockResolvedValue(game);
    mockParams.current = { code: 'K7QPZ', join: true };
    render(<BattleScreen />);
    await flush();

    const [preventing, onLeave] = mockPreventRemove.mock.calls[mockPreventRemove.mock.calls.length - 1];
    expect(preventing).toBe(true);
    const action = { type: 'GO_BACK' };
    onLeave({ data: { action } });
    const [title, message, confirm] = mockConfirm.mock.calls[0];
    expect(title).toBe('Leave the battle?');
    expect(message).toContain('not get a score');
    expect(mockLeave).not.toHaveBeenCalled();

    confirm();
    expect(mockLeave).toHaveBeenCalledWith('K7QPZ', expect.objectContaining({ guest: false }));
    expect(mockDispatch).toHaveBeenCalledWith(action);
  });

  it('joins straight away with the code typed on Challenges', async () => {
    mockJoin.mockResolvedValue(game);
    mockParams.current = { code: 'K7QPZ', join: true };
    const screen = render(<BattleScreen />);
    await flush();

    expect(mockJoin).toHaveBeenCalledWith('K7QPZ', expect.objectContaining({ guest: false }));
    expect(screen.getByTestId('matching-board')).toBeTruthy();
  });

  it('plays a Writing battle: the French word, typed answers, and a mistake for each wrong one', async () => {
    const onFinish = jest.fn();
    mockJoin.mockResolvedValue({ ...game, game: 'writing' });
    mockResults.mockResolvedValue(results());
    mockFinish.mockImplementation(async (...args: unknown[]) => onFinish(...args));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();

    jest.useFakeTimers();
    try {
      for (let round = 0; round < game.words.length; round += 1) {
        const prompt = game.words.find((word) => screen.queryByText(word.french));
        expect(prompt).toBeTruthy();
        const input = screen.getByLabelText(`English for ${prompt!.french}`);
        if (round === 0) {
          fireEvent.changeText(input, 'zebra');
          fireEvent.press(screen.getByText('Check'));
          expect(screen.getByText('1 · +5s')).toBeTruthy();
        }
        fireEvent.changeText(input, `The ${prompt!.english.toUpperCase()}`);
        fireEvent.press(screen.getByText('Check'));
        await act(async () => { jest.advanceTimersByTime(500); });
      }
    } finally {
      jest.useRealTimers();
    }
    await flush();
    expect(onFinish).toHaveBeenCalledWith('K7QPZ', expect.any(Number), 1, expect.objectContaining({ guest: false }));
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

  it('lets the player who started it start the next game on the same code', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: 'Animals', words: game.words } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();

    expect(screen.queryByText('Play another game?')).toBeNull();
    await playOwnGame(screen);
    expect(screen.getByText('Play another game?')).toBeTruthy();
    fireEvent.press(screen.getAllByLabelText('Start a Grammar battle').slice(-1)[0]);
    expect(mockNavigate).toHaveBeenCalledWith('BattleGrammarPicker', { room: 'K7QPZ' });

    mockCreate.mockResolvedValue('M8RTW');
    mockResults.mockResolvedValue(results([], { code: 'M8RTW', round: 2 }));
    const topic = { game: 'writing', lessonTitle: 'Weather', words: game.words, room: 'K7QPZ' };
    mockParams.current = { start: topic };
    screen.rerender(<BattleScreen />);
    await flush();

    expect(mockCreate).toHaveBeenLastCalledWith(topic, 6);
    expect(screen.getByLabelText('Code K 7 Q P Z')).toBeTruthy();
    expect(screen.getByText('Game 2 · same code')).toBeTruthy();
  });

  it('takes the other players to the next game\'s waiting room by themselves', async () => {
    mockJoin.mockResolvedValue(game);
    mockResults.mockResolvedValue(results(
      [{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }],
      { isCreator: false, next: { code: 'M8RTW', round: 2, game: 'grammar', lessonTitle: 'Tenses' } }
    ));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    expect(screen.queryByText('New game, same code')).toBeNull();
    expect(mockJoin).toHaveBeenLastCalledWith('M8RTW', expect.objectContaining({ guest: false }));
  });

  it('shows the overall points from the second game on the code', async () => {
    mockJoin.mockResolvedValue({ ...game, code: 'M8RTW', round: 2 });
    mockResults.mockResolvedValue(results(
      [{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }],
      {
        code: 'M8RTW', round: 2, isCreator: false,
        overall: [
          { name: 'me', isMe: true, points: 27, lastPoints: 15, games: 2, wins: 1 },
          { name: 'Tom', points: 22, lastPoints: 12, games: 2, wins: 1 },
        ],
      }
    ));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'K7QPZ');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    expect(await screen.findByText('You finished!', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('Overall')).toBeNull();
    fireEvent.press(screen.getByText('Standings'));
    expect(screen.queryByText('You finished!')).toBeNull();
    expect(screen.getByText('Overall')).toBeTruthy();
    expect(screen.getByText('after 2 games')).toBeTruthy();
    expect(screen.getByLabelText('1. me (you), 27 points, plus 15 this game')).toBeTruthy();
    expect(screen.getByText('+12')).toBeTruthy();
  });

  it('plays a themed series one game after another on the same code', async () => {
    const first = { game: 'matching', lessonTitle: '6e', words: game.words };
    const second = { game: 'writing', lessonTitle: '6e', words: game.words };
    mockParams.current = { start: first, series: [second] };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    const screen = render(<BattleScreen />);
    await flush();
    expect(mockCreate).toHaveBeenCalledWith(first, 6);
    expect(screen.queryByText('Next · 1 game left')).toBeNull();
    await playOwnGame(screen);
    expect(screen.getByText('Next · 1 game left')).toBeTruthy();

    mockCreate.mockResolvedValue('M8RTW');
    mockResults.mockResolvedValue(results([], { code: 'M8RTW', round: 2 }));
    fireEvent.press(screen.getByText('Start the next game'));
    await flush();
    expect(mockCreate).toHaveBeenLastCalledWith({ ...second, room: 'K7QPZ' }, 6);
    expect(screen.queryByText(/Next ·/)).toBeNull();
    expect(screen.queryByText('Play another game?')).toBeNull();
    await playOwnGame(screen);
    expect(screen.getByText('Play another game?')).toBeTruthy();
  });

  it('marks a tournament for everyone, and shows a player the champion after its last game', async () => {
    mockParams.current = { start: { game: 'matching', lessonTitle: '6e', words: game.words }, series: [], cup: { title: '6e', races: 3 } };
    mockCreate.mockResolvedValue('K7QPZ');
    mockResults.mockResolvedValue(results());
    render(<BattleScreen />);
    await flush();
    expect(mockSetTournament).toHaveBeenCalledWith('K7QPZ', '6e', 3);

    mockParams.current = undefined;
    mockJoin.mockResolvedValue({ ...game, code: 'P3MXD', round: 3 });
    mockResults.mockResolvedValue(results(
      [{ name: 'me', isMe: true, finished: true, timeMs: 41000, mistakes: 0, scoreMs: 41000 }],
      {
        code: 'P3MXD', round: 3, isCreator: false, finishBy: Date.now() - 1000,
        tournament: { title: '6e', games: 3 },
        overall: [
          { name: 'Tom', points: 42, lastPoints: 15, games: 3, wins: 2 },
          { name: 'me', isMe: true, points: 37, lastPoints: 12, games: 3, wins: 1 },
        ],
      }
    ));
    const screen = render(<BattleScreen />);
    fireEvent.changeText(screen.getByLabelText('Battle code'), 'P3MXD');
    fireEvent.press(screen.getByText('Play'));
    await flush();
    act(() => mockGame.finish?.());
    await flush();

    // The last game's own result first, then the champion and the final standings.
    expect(screen.getByText('6e · game 3 of 3')).toBeTruthy();
    expect(screen.queryByText(/starts by itself/)).toBeNull();
    fireEvent.press(screen.getByText('Final'));
    expect(screen.getByText('Final standings')).toBeTruthy();
    expect(screen.getByText('You finished 2nd with 37 points')).toBeTruthy();
  });

  it('shows the host only the final standings once the tournament is over', async () => {
    mockParams.current = { start: { game: 'grammar', lessonTitle: 'Grammar', words: game.words }, series: [], cup: { title: 'Grammar', races: 2 } };
    mockCreate.mockResolvedValue('NLZCK');
    mockResults.mockResolvedValue(results(
      [{ name: 'Falcon', finished: true, timeMs: 40700, mistakes: 0, scoreMs: 40700 }],
      {
        code: 'NLZCK', round: 2, closesAt: Date.now() + 120000, finishBy: Date.now() + 300000,
        tournament: { title: 'Grammar', games: 2 },
        overall: [{ name: 'Falcon', points: 30, lastPoints: 15, games: 2, wins: 2 }],
      }
    ));
    const screen = render(<BattleScreen />);
    await flush();
    mockStart.mockResolvedValue(lobby([], { startedAt: Date.now() - 1 }));
    fireEvent.press(screen.getByText("Start, I'm only hosting"));
    await flush();
    await flush();

    expect(screen.getByText('Final standings')).toBeTruthy();
    expect(screen.queryByText('Final results')).toBeNull();
    expect(screen.queryByText(/Late players can join/)).toBeNull();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('offers tournaments among the ways to start one', () => {
    const screen = render(<BattleScreen />);
    fireEvent.press(screen.getByLabelText('Start a tournament'));
    expect(mockNavigate).toHaveBeenCalledWith('BattleThemePicker');
  });
});
