import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../features/progress/xpStorage', () => ({
  getXP: jest.fn(() => Promise.resolve(30)),
}));
jest.mock('../features/shared/soundEffects', () => ({
  SOUND_EFFECT_OPTIONS: {},
  replaySoundEffect: jest.fn(),
}));
jest.mock('../features/shared/useReducedMotion', () => ({
  __esModule: true,
  default: () => true,
}));
jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({ updateAccountAvatar: jest.fn(), updateAccountAvatarColor: jest.fn(), session: null }),
}));

import VocabRushGameOverCard from '../features/vocabulary/vocabRush/VocabRushGameOverCard';

const themeColors = {
  background: '#fff', surface: '#fff', surfaceAlt: '#eee', card: '#fff', border: '#ddd', borderStrong: '#ccc',
  text: '#000', secondaryText: '#666', primary: '#3B82F6', primarySoft: '#DBEAFE', progressTrack: '#eee',
  buttonBackground: '#3B82F6', buttonText: '#fff',
} as any;

const renderCard = (overrides: Record<string, unknown> = {}) => {
  const props = {
    visible: true,
    score: 120,
    sessionXp: 12,
    bestCombo: 4,
    matchedCount: 6,
    totalWords: 10,
    isDarkMode: false,
    themeColors,
    onClaimXP: jest.fn(),
    onPlayAgain: jest.fn(),
    onBack: jest.fn(),
    ...overrides,
  };
  return { props, screen: render(<VocabRushGameOverCard {...(props as any)} />) };
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('Vocab Rush "Time\'s up!" card', () => {
  it('claims first and stays, then offers the next round', async () => {
    const { props, screen } = renderCard();
    await flush();

    expect(screen.getByText('Your XP is saved when you claim it.')).toBeTruthy();
    fireEvent.press(screen.getByText('Claim 12 XP'));
    expect(props.onClaimXP).toHaveBeenCalledTimes(1);
    expect(props.onPlayAgain).not.toHaveBeenCalled();
    expect(screen.queryByText('Your XP is saved when you claim it.')).toBeNull();

    fireEvent.press(screen.getByText('Play again'));
    expect(props.onPlayAgain).toHaveBeenCalledTimes(1);
  });

  it('saves the XP when the student goes back without claiming', async () => {
    const { props, screen } = renderCard();
    await flush();

    fireEvent.press(screen.getByLabelText('Back to Vocabulary'));
    expect(props.onClaimXP).toHaveBeenCalledTimes(1);
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });
});
