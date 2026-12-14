import { render } from '@testing-library/react-native';
import BattleResultsView from '../features/battle/BattleResultsView';
import type { BattlePlayer, BattleResults } from '../features/battle/battleLogic';

jest.mock('expo-audio', () => ({ useAudioPlayer: () => ({}) }));
jest.mock('../features/shared/soundEffects', () => ({
  BEST_SUCCESS_SOUND: 1,
  BIG_SUCCESS_SOUND: 2,
  SOUND_EFFECT_OPTIONS: {},
  restartSoundEffect: jest.fn(),
}));

const player = (name: string, scoreMs: number | null, isMe = false): BattlePlayer => ({
  isGuest: false,
  left: false,
  avatarId: null,
  colorId: null,
  name,
  isMe,
  finished: scoreMs != null,
  timeMs: scoreMs,
  mistakes: 0,
  scoreMs,
});

const results = (players: BattlePlayer[]): BattleResults => ({
  code: 'K7QPZ',
  roomCode: 'K7QPZ',
  round: 1,
  next: null,
  overall: null,
  game: 'matching',
  lessonTitle: 'Animals',
  pairCount: 10,
  closesAt: Date.now() - 1000,
  finishBy: Date.now() - 1000,
  clockOffsetMs: 0,
  isCreator: false,
  players,
});

describe('BattleResultsView', () => {
  it('celebrates a win with the podium and the rest below', () => {
    const screen = render(
      <BattleResultsView
        results={results([player('Lea', 52000), player('me', 40000, true), player('Sam', 61000), player('Zoe', 70000)])}
        code="K7QPZ"
        error={null}
        countdown={null}
      />
    );

    expect(screen.getByText('You won!')).toBeTruthy();
    expect(screen.getByText('You beat 3 players')).toBeTruthy();
    expect(screen.getByLabelText('1st: me (you), 40.0s')).toBeTruthy();
    expect(screen.getByLabelText('2nd: Lea, 52.0s')).toBeTruthy();
    expect(screen.getByLabelText('4. Zoe, 1:10.0')).toBeTruthy();
  });
});
