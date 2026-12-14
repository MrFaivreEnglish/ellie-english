import { battleHeadline, battleOrdinal, battleStanding, type BattlePlayer, type BattleResults } from '../features/battle/battleLogic';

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
  closesAt: 0,
  finishBy: 0,
  clockOffsetMs: 0,
  isCreator: false,
  players,
});

describe('battleStanding', () => {
  it('ranks finished players by score and leaves the rest after the podium', () => {
    const standing = battleStanding(results([
      player('Lea', 52000),
      player('me', 40000, true),
      player('Tom', null),
      player('Sam', 61000),
      player('Zoe', 70000),
    ]));

    expect(standing.place).toBe(1);
    expect(standing.beaten).toBe(3);
    expect(standing.podium.map((p) => p.name)).toEqual(['me', 'Lea', 'Sam']);
    expect(standing.others.map((p) => p.name)).toEqual(['Zoe', 'Tom']);
    expect(battleHeadline(standing, false)).toBe('You won!');
    expect(battleHeadline(standing, true)).toBe('1st so far!');
  });

  it('names the other places, and a battle played alone', () => {
    expect(battleHeadline(battleStanding(results([player('Lea', 30000), player('me', 40000, true)])), false)).toBe('2nd place!');
    expect(battleHeadline(battleStanding(results([player('me', 40000, true)])), false)).toBe('You finished!');
    expect(battleHeadline(battleStanding(results([player('me', null, true)])), true)).toBe('Battle results');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(battleOrdinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});
