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
        commitPendingMatchingXp: jest.fn(() => Promise.resolve(0)),
        matchingSessionXp: 0,
        lastMatchingXpGain: 0,
        matchingMistakeCount: 2,
      };
    },
  };
});
jest.mock('../features/vocabulary/VocabularyMatching', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: () => <View testID="matching-board" /> };
});

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams.current }),
}));

import BattleScreen from '../features/battle/BattleScreen';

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
  clockOffsetMs: 0,
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.current = { token: 't', user: { id: 'me-id' } };
  mockParams.current = undefined;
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
    expect(mockJoin).toHaveBeenCalledWith('K7QPZ');
    expect(screen.getByTestId('matching-board')).toBeTruthy();

    act(() => mockGame.finish?.());
    await flush();
    expect(mockFinish).toHaveBeenCalledWith('K7QPZ', 41000, 2);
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
    expect(screen.getByText('K7QPZ')).toBeTruthy();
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
    expect(screen.getByText('K7QPZ')).toBeTruthy();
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
