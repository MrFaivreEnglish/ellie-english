import { render } from '@testing-library/react-native';
import BattleResultsView from '../features/battle/BattleResultsView';
import { OverallStandings } from '../features/battle/BattleParts';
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

  it('gives the host who only runs the board a live board, not a medal', () => {
    const screen = render(
      <BattleResultsView
        results={{ ...results([player('Lea', 52000), { ...player('Sam', null) }]), isCreator: true, finishBy: Date.now() + 60000 }}
        code="K7QPZ"
        error={null}
        countdown={null}
      />
    );

    expect(screen.getByText('Live results')).toBeTruthy();
    expect(screen.getByText('1 of 2 finished')).toBeTruthy();
    expect(screen.queryByText('?')).toBeNull();
    expect(screen.queryByText('Battle results')).toBeNull();
    // The only one to have finished is on the podium, not missing from the board.
    expect(screen.getByLabelText('1st: Lea, 52.0s')).toBeTruthy();
  });
});

describe('OverallStandings', () => {
  it('says who moved up and down after this game', () => {
    const row = (name: string, points: number, lastPoints: number) =>
      ({ name, isMe: false, isGuest: false, avatarId: null, colorId: null, points, lastPoints, games: 2, wins: 0 });
    const screen = render(<OverallStandings rows={[row('Sam', 30, 12), row('Zoe', 27, 1)]} games={2} />);

    expect(screen.getByLabelText('1. Sam, 30 points, plus 12 this game, up 1')).toBeTruthy();
    expect(screen.getByLabelText('2. Zoe, 27 points, plus 1 this game, down 1')).toBeTruthy();
  });
});
