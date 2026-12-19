import { act, fireEvent, render } from '@testing-library/react-native';

const mockSession: { current: any } = { current: { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } } };
const mockNavigate = jest.fn();
const mockLibrary: { current: any } = { current: { learnedWordCount: 0, reviewWords: [] } };
const mockRushWords: { current: unknown[] } = { current: [] };
const mockClipboard: { current: string } = { current: '' };
jest.mock('../features/shared/clipboard', () => ({ readClipboardText: () => Promise.resolve(mockClipboard.current) }));

jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({ isConfigured: true, session: mockSession.current }),
}));

jest.mock('../features/progress/learningLibrary', () => ({
  getLearningLibrary: () => Promise.resolve(mockLibrary.current),
}));

jest.mock('../features/vocabulary/knownWords', () => ({
  MAX_VOCAB_RUSH_WORDS: 300,
  getKnownVocabularyWords: () => Promise.resolve(mockRushWords.current),
}));

jest.mock('../features/vocabulary/vocabRush/VocabRushGame', () => ({ MAX_XP_PER_PAIR: 1 }));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
    useFocusEffect: (effect: () => void | (() => void)) => React.useEffect(effect, [effect]),
  };
});

import PlayScreen from '../features/play/PlayScreen';

const renderPlay = async () => {
  const screen = render(<PlayScreen />);
  await act(async () => {});
  return screen;
};

describe('PlayScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockSession.current = { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } };
    mockLibrary.current = { learnedWordCount: 0, reviewWords: [] };
    mockRushWords.current = [];
  });

  it('joins a battle with a code, starts one on each game, opens Vocab Rush, and leaves My dictionary to Vocabulary', async () => {
    mockRushWords.current = new Array(12).fill({ english: 'cat', french: 'chat' });
    const { getByLabelText, getByText, queryByText } = await renderPlay();

    expect(getByText('UP TO 12 XP')).toBeTruthy();
    expect(queryByText('My dictionary')).toBeNull();

    fireEvent.changeText(getByLabelText('Code character 1 of 5'), 'k7qpz');
    expect(mockNavigate).toHaveBeenLastCalledWith('Battle', { code: 'K7QPZ', join: true });

    fireEvent.press(getByLabelText('Start a tournament'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BattleThemePicker');

    fireEvent.press(getByLabelText('Start a Writing battle'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BattleTopicPicker', { pickForBattle: true, game: 'writing' });
    fireEvent.press(getByLabelText('Start a Grammar battle'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BattleGrammarPicker');

    fireEvent.press(getByLabelText('Vocab Rush, up to 12 XP'));
    expect(mockNavigate).toHaveBeenLastCalledWith('VocabRush');
  });

  it('joins straight from a copied share message, and says when nothing was copied', async () => {
    const { getByLabelText, findByLabelText } = await renderPlay();

    mockClipboard.current = 'Hello';
    await act(async () => { fireEvent.press(getByLabelText('Paste the battle code you copied')); });
    expect(await findByLabelText('No code copied')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();

    mockClipboard.current = 'Join my Ellie battle: Grammar - Présent simple.\nCode:\nK7QPZ\nCopy the code, then in Ellie: Challenges > Paste the code.';
    await act(async () => { fireEvent.press(getByLabelText('No code copied')); });
    expect(mockNavigate).toHaveBeenLastCalledWith('Battle', { code: 'K7QPZ', join: true });
  });

  it('keeps Vocab Rush locked until some words are learnt, and sends the player to Vocabulary', async () => {
    const { getByLabelText, getByText } = await renderPlay();

    expect(getByText('Learn a few words in Vocabulary first')).toBeTruthy();
    fireEvent.press(getByLabelText('Vocab Rush'));
    expect(mockNavigate).not.toHaveBeenCalledWith('VocabRush');
    expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'Vocabulary' });
  });

  it('lets a signed-out player join with a code, and asks them to sign in to start one', async () => {
    mockSession.current = null;
    const { getByText, queryByLabelText } = await renderPlay();

    expect(queryByLabelText('Code character 1 of 5')).toBeTruthy();
    expect(getByText('Sign in to start your own battles and tournaments.')).toBeTruthy();
    fireEvent.press(getByText('Sign in'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
  });
});
