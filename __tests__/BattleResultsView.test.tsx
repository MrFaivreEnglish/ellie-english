import { act, render } from '@testing-library/react-native';
import BattleResultsView from '../features/battle/BattleResultsView';
import { OverallStandings, StartCountdown } from '../features/battle/BattleParts';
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
  it('shows a win on its own, then the podium and the rest on the board', () => {
    const four = results([player('Lea', 52000), player('me', 40000, true), player('Sam', 61000), player('Zoe', 70000)]);
    jest.useFakeTimers();
    const screen = render(<BattleResultsView results={four} code="K7QPZ" error={null} countdown={null} show="me" />);

    // A short drumroll first, then the place.
    expect(screen.getByText('And your place is...')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(1400); });
    jest.useRealTimers();
    expect(screen.getByText('You won!')).toBeTruthy();
    expect(screen.getByText('Fastest in the room!')).toBeTruthy();
    expect(screen.queryByLabelText('2nd: Lea, 52.0s')).toBeNull();

    screen.rerender(<BattleResultsView results={four} code="K7QPZ" error={null} countdown={null} show="game" />);
    expect(screen.queryByText('You won!')).toBeNull();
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
        show="game"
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

describe('OverallStandings, the news for the player', () => {
  const row = (name: string, points: number, lastPoints: number, isMe = false) =>
    ({ name, isMe, isGuest: false, avatarId: null, colorId: null, points, lastPoints, games: 2, wins: 0 });

  it('cheers a player who climbed, and one who took the lead', () => {
    const climbed = render(<OverallStandings rows={[row('Sam', 30, 15), row('me', 24, 12, true), row('Zoe', 20, 1)]} games={2} />);
    expect(climbed.getByText('You climbed 1 place!')).toBeTruthy();

    const lead = render(<OverallStandings rows={[row('me', 30, 15, true), row('Sam', 27, 1)]} games={2} />);
    expect(lead.getByText('You take the lead!')).toBeTruthy();
  });

  it('says nothing of the kind on the final standings', () => {
    const screen = render(<OverallStandings rows={[row('me', 30, 15, true), row('Sam', 27, 1)]} games={3} final />);
    expect(screen.queryByText('You take the lead!')).toBeNull();
  });
});

describe('StartCountdown', () => {
  it('shows what is about to be played above the 3, 2, 1', () => {
    const screen = render(<StartCountdown startsAt={Date.now() + 3000} clockOffsetMs={0} onDone={jest.fn()} game="writing" topic="Food" round={2} />);
    expect(screen.getByText('GAME 2')).toBeTruthy();
    expect(screen.getByText('Writing')).toBeTruthy();
    expect(screen.getByText('Food')).toBeTruthy();
    expect(screen.getByText('Get ready!')).toBeTruthy();
  });
});
