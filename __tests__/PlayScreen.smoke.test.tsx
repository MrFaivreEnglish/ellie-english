import { act, fireEvent, render } from '@testing-library/react-native';

const mockSession: { current: any } = { current: { token: 't', user: { id: 'me-id', username: 'me', displayName: 'me', xp: 0 } } };
const mockNavigate = jest.fn();
const mockLibrary: { current: any } = { current: { learnedWordCount: 0, reviewWords: [] } };
const mockRushWords: { current: unknown[] } = { current: [] };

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

  it('opens a battle, Vocab Rush and My words', async () => {
    mockLibrary.current = { learnedWordCount: 12, reviewWords: [{ english: 'cat', french: 'chat', dueOn: '2000-01-01' }] };
    mockRushWords.current = new Array(12).fill({ english: 'cat', french: 'chat' });
    const { getByLabelText, getByText } = await renderPlay();

    expect(getByText('12 XP')).toBeTruthy();
    expect(getByText('1 to review')).toBeTruthy();

    fireEvent.press(getByLabelText('Battle'));
    fireEvent.press(getByLabelText('Vocab Rush, 12 XP'));
    fireEvent.press(getByLabelText('My words, 1 to review'));
    expect(mockNavigate.mock.calls.map((call) => call[0])).toEqual(['Battle', 'VocabRush', 'MyWords']);
  });

  it('keeps Vocab Rush closed until some words are learnt', async () => {
    const { getByLabelText } = await renderPlay();

    fireEvent.press(getByLabelText('Vocab Rush'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('asks a signed-out student to sign in before a battle', async () => {
    mockSession.current = null;
    const { getByLabelText, getByText } = await renderPlay();

    expect(getByText('Sign in to race your classmates')).toBeTruthy();
    fireEvent.press(getByLabelText('Battle'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
  });
});
