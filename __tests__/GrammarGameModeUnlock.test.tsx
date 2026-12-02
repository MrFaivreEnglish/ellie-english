import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('../features/grammar/grammarProgressStorage', () => ({
  getGrammarLessonProgressKey: jest.fn(() => 'unlock-test-key'),
  recordGrammarCorrectAnswer: jest.fn(() => Promise.resolve('saved')),
  getGrammarProgressSummary: jest.fn(() => Promise.resolve({ totalCorrectAnswers: 0, lessonCount: 0, correctToday: 0 })),
}));
jest.mock('../features/progress/xpStorage', () => ({
  addXP: jest.fn(() => Promise.resolve()),
  getXP: jest.fn(() => Promise.resolve(0)),
  markPracticeActivityToday: jest.fn(() => Promise.resolve()),
  hasActivityXpAwardedToday: jest.fn(() => Promise.resolve(false)),
  previewActivityXPBatch: jest.fn(() => Promise.resolve(8)),
  awardActivityXPBatch: jest.fn(() => Promise.resolve(8)),
}));
jest.mock('../features/progress/lastLessonStorage', () => ({ saveLastLesson: jest.fn(() => Promise.resolve()) }));
jest.mock('../features/shared/soundEffects', () => ({
  BEST_SUCCESS_SOUND: null,
  BIG_SUCCESS_SOUND: null,
  SOUND_EFFECT_OPTIONS: {},
  SUCCESS_SOUND: null,
  preloadSoundEffects: jest.fn(),
  warmUpSoundEffect: jest.fn(),
  replayPooledSoundEffect: jest.fn(),
  replaySoundEffect: jest.fn(),
}));
jest.mock('../features/shared/useEnglishSpeech', () => ({
  useEnglishSpeech: () => ({ speak: jest.fn(), stop: jest.fn() }),
}));
jest.mock('../features/account/accountStorage', () => ({
  syncProgressItemToCloudIfSignedIn: jest.fn(() => Promise.resolve(null)),
}));

import GrammarQuiz from '../features/grammar/GrammarQuiz';

const lesson = {
  id: 'unlock-test',
  title: 'Unlock Test Lesson',
  exercises: [
    { type: 'choice' as const, question: 'Choose: ___ apple.', answer: 'an', options: ['a', 'an', 'the', 'none'] },
  ],
  availableModes: {},
};

describe('finishing a grammar lesson for the first time', () => {
  it('announces Game Mode on the end screen', async () => {
    const screen = render(<GrammarQuiz lesson={lesson} onBack={jest.fn()} backLabel="Back" />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByLabelText('Open Quiz'));
    fireEvent.press(await screen.findByLabelText('an'));

    await waitFor(() => {
      expect(screen.getByText('Game Mode Unlocked!')).toBeTruthy();
    }, { timeout: 8000 });
  }, 15000);
});

describe('a lesson finished on an earlier day', () => {
  it('still offers Game Mode on the end screen, without announcing it again', async () => {
    const { unlockMode } = require('../features/progress/modeUnlockStorage');
    await unlockMode('grammarGame', 'unlock-test-key');

    const screen = render(<GrammarQuiz lesson={lesson} onBack={jest.fn()} backLabel="Back" />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByLabelText('Open Quiz'));
    fireEvent.press(await screen.findByLabelText('an'));

    await waitFor(() => {
      expect(screen.getByText('Claim 8 XP')).toBeTruthy();
    }, { timeout: 8000 });
    expect(screen.queryByText('Game Mode Unlocked!')).toBeNull();

    fireEvent.press(screen.getByText('Claim 8 XP'));
    await waitFor(() => {
      expect(screen.getByText('Try Game Mode!')).toBeTruthy();
    }, { timeout: 8000 });
  }, 20000);
});

describe('inside a lesson where Game Mode is unlocked', () => {
  it('offers a button to start Game Mode, and to leave it again', async () => {
    const { unlockMode } = require('../features/progress/modeUnlockStorage');
    await unlockMode('grammarGame', 'unlock-test-key');

    const screen = render(<GrammarQuiz lesson={lesson} onBack={jest.fn()} backLabel="Back" />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByLabelText('Open Quiz'));

    const button = await screen.findByLabelText('Game Mode');
    expect(button.props['aria-pressed']).toBe(false);

    fireEvent.press(button);
    await waitFor(() => expect(screen.getByLabelText('Game Mode').props['aria-pressed']).toBe(true));

    fireEvent.press(screen.getByLabelText('Game Mode'));
    await waitFor(() => expect(screen.getByLabelText('Game Mode').props['aria-pressed']).toBe(false));
  });
});

describe('inside a lesson that has never been finished', () => {
  it('shows no Game Mode button', async () => {
    const { clearModeUnlocks } = require('../features/progress/modeUnlockStorage');
    await clearModeUnlocks();

    const screen = render(<GrammarQuiz lesson={lesson} onBack={jest.fn()} backLabel="Back" />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(screen.getByLabelText('Open Quiz'));
    await screen.findByLabelText('an');

    expect(screen.queryByLabelText('Game Mode')).toBeNull();
  });
});
