import fs from 'fs';
import path from 'path';

import {
  battleErrorMessage,
  battleRefreshDelayMs,
  battleResultsSignature,
  battleScoreMs,
  battleStillRunning,
  battleWaitingForNext,
  battlePlacePoints,
  battleOverallPlaces,
  BATTLE_NEXT_WAIT_MS,
  battleWordsFrom,
  cleanBattleCode,
  formatBattleTime,
  formatCountdown,
  isCompleteBattleCode,
  parseBattleGame,
  parseBattleLobby,
  parseBattleResults,
  startedBattleGame,
  secondsUntil,
  tournamentGameLabel,
  tournamentIsOver,
} from '../features/battle/battleLogic';
import { seededRandom, shuffleArray, shuffleMatchingPairColumns } from '../features/vocabulary/vocabularyUtils';

const migration = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261210100000_battles.sql'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('battle codes', () => {
  it('cleans what a student types', () => {
    expect(cleanBattleCode(' k7q-pz ')).toBe('K7QPZ');
    expect(cleanBattleCode('ab0c1d')).toBe('ABCD');
    expect(cleanBattleCode('abcdefgh')).toBe('ABCDE');
    expect(cleanBattleCode('Join my Ellie battle: Grammar - Présent simple. Code: K7QPZ')).toBe('K7QPZ');
  });

  it('knows a complete code', () => {
    expect(isCompleteBattleCode('K7QPZ')).toBe(true);
    expect(isCompleteBattleCode('K7QP')).toBe(false);
  });

  it('uses the same letters as the server', () => {
    expect(migration).toContain("alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'");
    expect(migration).toContain("check (code ~ '^[A-Z2-9]{5}$')");
  });
});

describe('the same boards for everyone', () => {
  const words = Array.from({ length: 20 }, (_, index) => `word${index}`);

  it('shuffles the same way from the same seed', () => {
    expect(shuffleArray(words, seededRandom(42))).toEqual(shuffleArray(words, seededRandom(42)));
    expect(shuffleArray(words, seededRandom(42))).not.toEqual(shuffleArray(words, seededRandom(43)));
  });

  it('lays out the same columns from the same seed', () => {
    const left = words.slice(0, 5);
    const right = words.slice(0, 5).map((word) => `${word}-fr`);
    const pairId = (card: string) => card.replace('-fr', '');
    const first = shuffleMatchingPairColumns(left, right, pairId, { random: seededRandom(7) });
    const second = shuffleMatchingPairColumns(left, right, pairId, { random: seededRandom(7) });
    expect(first).toEqual(second);
  });
});

describe('battle words', () => {
  it('keeps only the two texts of complete words, at most 60', () => {
    const many = Array.from({ length: 70 }, (_, index) => ({ english: `e${index}`, french: `f${index}`, group: 'x' }));
    expect(battleWordsFrom([{ english: ' cat ', french: 'chat' }, { english: 'dog', french: '' }])).toEqual([
      { english: 'cat', french: 'chat' },
    ]);
    expect(battleWordsFrom(many)).toHaveLength(60);
    expect(battleWordsFrom(many)[0]).toEqual({ english: 'e0', french: 'f0' });
  });
});

describe('ranking', () => {
  it('adds 5 seconds for each wrong match', () => {
    expect(battleScoreMs(42000, 3)).toBe(57000);
  });

  it('ranks the same way on the server', () => {
    expect(migration).toContain('e.time_ms + e.mistakes * 5000');
  });

  it('formats times', () => {
    expect(formatBattleTime(42345)).toBe('42.3s');
    expect(formatBattleTime(65000)).toBe('1:05.0');
    expect(formatCountdown(299)).toBe('4:59');
  });
});

describe('reading the server', () => {
  const now = Date.parse('2026-12-10T10:00:00Z');

  it('reads a game, with the gap between the server clock and the phone', () => {
    const game = parseBattleGame({
      code: 'K7QPZ',
      lessonTitle: 'Animals',
      words: [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }],
      seed: 123,
      pairsPerSet: 5,
      closesAt: '2026-12-10T10:05:00Z',
      finishBy: '2026-12-10T10:05:30Z',
      now: '2026-12-10T10:00:02Z',
    }, now);
    expect(game).toMatchObject({ code: 'K7QPZ', seed: 123, clockOffsetMs: 2000 });
    expect(secondsUntil(game!.closesAt, game!.clockOffsetMs, now)).toBe(298);
    expect(secondsUntil(game!.finishBy, game!.clockOffsetMs, now)).toBe(328);
  });

  it('refuses a game without words', () => {
    expect(parseBattleGame({ code: 'K7QPZ', words: [], seed: 1 })).toBeNull();
  });

  it('keeps refreshing results while someone could still finish', () => {
    const results = parseBattleResults({
      code: 'K7QPZ',
      closesAt: '2026-12-10T10:05:00Z',
      finishBy: '2026-12-10T10:07:00Z',
      now: '2026-12-10T10:00:00Z',
      players: [
        { name: 'Léa', finished: true, timeMs: 40000, mistakes: 1, scoreMs: 45000 },
        { name: 'Tom', finished: false },
      ],
    }, now)!;
    expect(battleStillRunning(results, now)).toBe(true);
    expect(battleStillRunning(results, Date.parse('2026-12-10T10:08:00Z'))).toBe(false);
    expect(battleStillRunning({ ...results, players: [results.players[0]] }, now)).toBe(false);
  });
});

describe('tournaments', () => {
  const now = Date.parse('2026-12-10T10:10:00Z');
  const read = (round: number, tournament: unknown) => parseBattleResults({
    code: 'K7QPZ', round, tournament,
    closesAt: '2026-12-10T10:00:00Z',
    finishBy: '2026-12-10T10:05:00Z',
    now: '2026-12-10T10:10:00Z',
    players: [{ name: 'Léa', finished: true, timeMs: 40000, mistakes: 0, scoreMs: 40000 }],
  }, now)!;

  it('says which game of the tournament this is, and nothing for games played after it', () => {
    expect(tournamentGameLabel(read(2, { title: '6e', games: 3 }))).toBe('6e · game 2 of 3');
    expect(tournamentGameLabel(read(4, { title: '6e', games: 3 }))).toBeNull();
    expect(tournamentGameLabel(read(2, null))).toBeNull();
  });

  it('ends after its last game, and players stop waiting for another one', () => {
    const last = read(3, { title: '6e', games: 3 });
    expect(tournamentIsOver(last, now)).toBe(true);
    expect(battleWaitingForNext({ ...last, isCreator: false }, now)).toBe(false);
    const middle = read(2, { title: '6e', games: 3 });
    expect(tournamentIsOver(middle, now)).toBe(false);
    expect(battleWaitingForNext({ ...middle, isCreator: false }, now)).toBe(true);
  });
});

describe('server errors', () => {
  it('explains each one to the student', () => {
    expect(battleErrorMessage({ message: 'battle_already_played' })).toContain('one try each');
    expect(battleErrorMessage({ message: 'battle_closed' })).toContain('over');
    expect(battleErrorMessage({ message: 'Could not find the function public.join_battle' })).toContain('not open yet');
  });
});

describe('the battle functions', () => {
  it('are only for signed-in users', () => {
    ['create_battle(text, jsonb, integer)', 'join_battle(text)', 'finish_battle(text, integer, integer)', 'battle_results(text)'].forEach((fn) => {
      expect(migration).toContain(`revoke all on function public.${fn} from public, anon;`);
      expect(migration).toContain(`grant execute on function public.${fn} to authenticated;`);
    });
  });
});

describe('battle results refresh', () => {
  it('waits 10 seconds, then 5 more each time nothing changed, up to 30', () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(battleRefreshDelayMs)).toEqual([10000, 15000, 20000, 25000, 30000, 30000, 30000]);
  });

  it('notices a player finishing, not a refresh that brings the same results', () => {
    const results = (finished: boolean) => parseBattleResults({
      code: 'K7QPZ',
      players: [{ name: 'Léa', finished, timeMs: finished ? 40000 : null, mistakes: finished ? 0 : null, scoreMs: finished ? 40000 : null }],
    })!;
    expect(battleResultsSignature(results(false))).toBe(battleResultsSignature(results(false)));
    expect(battleResultsSignature(results(true))).not.toBe(battleResultsSignature(results(false)));
  });
});

describe('several games on one code', () => {
  const now = Date.parse('2026-12-15T10:00:00Z');
  const finishBy = new Date(now - 60000).toISOString();

  it('reads the room code, the round and the next game', () => {
    const results = parseBattleResults({
      code: 'M8RTW', roomCode: 'K7QPZ', round: 2, finishBy,
      next: { code: 'P3XYZ', round: 3, game: 'grammar', lessonTitle: 'Tenses' },
      players: [],
    }, now)!;
    expect(results).toMatchObject({ code: 'M8RTW', roomCode: 'K7QPZ', round: 2 });
    expect(results.next).toEqual({ code: 'P3XYZ', round: 3, game: 'grammar', lessonTitle: 'Tenses' });
  });

  it('treats a battle from an older server as the first game on its own code', () => {
    const results = parseBattleResults({ code: 'K7QPZ', players: [] }, now)!;
    expect(results).toMatchObject({ roomCode: 'K7QPZ', round: 1, next: null });
  });

  it('keeps players waiting for the next game for a while, never the player who starts it', () => {
    const results = (extra: Record<string, unknown>) => parseBattleResults({ code: 'K7QPZ', finishBy, now: new Date(now).toISOString(), players: [], ...extra }, now)!;
    expect(battleWaitingForNext(results({}), now)).toBe(true);
    expect(battleWaitingForNext(results({ isCreator: true }), now)).toBe(false);
    expect(battleWaitingForNext(results({ next: { code: 'P3XYZ' } }), now)).toBe(false);
    expect(battleWaitingForNext(results({}), now + BATTLE_NEXT_WAIT_MS)).toBe(false);
  });

  it('notices a next game in a refresh', () => {
    const base = { code: 'K7QPZ', players: [] };
    expect(battleResultsSignature(parseBattleResults({ ...base, next: { code: 'P3XYZ' } })!))
      .not.toBe(battleResultsSignature(parseBattleResults(base)!));
  });
});

describe('overall points', () => {
  it('gives 15, 12, 10, then 9 down to 1, then 1 for any other finish', () => {
    expect([1, 2, 3, 4, 5, 12, 13, 30].map(battlePlacePoints)).toEqual([15, 12, 10, 9, 8, 1, 1, 1]);
  });

  it('reads the overall table, and shares a place between players on the same points', () => {
    const results = parseBattleResults({
      code: 'M8RTW', round: 2, players: [],
      overall: [
        { name: 'Léa', points: 27, lastPoints: 12, games: 2, wins: 1, isMe: true },
        { name: 'Tom', points: 22, lastPoints: 10, games: 2, wins: 0 },
        { name: 'Zoé', points: 22, lastPoints: 15, games: 2, wins: 1 },
      ],
    })!;
    expect(results.overall?.map((row) => row.points)).toEqual([27, 22, 22]);
    expect(results.overall?.[0]).toMatchObject({ name: 'Léa', isMe: true, lastPoints: 12, wins: 1 });
    expect(battleOverallPlaces(results.overall!)).toEqual([1, 2, 2]);
    expect(parseBattleResults({ code: 'K7QPZ', players: [] })!.overall).toBeNull();
  });
});

describe('waiting room', () => {
  const base = { code: 'K7QPZ', seed: 1, words: [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }], now: '2026-12-16T10:00:00Z' };

  it('reads a game still in its waiting room, and treats an older server as already started', () => {
    expect(parseBattleGame({ ...base, startedAt: null, finishBy: null })?.startedAt).toBeNull();
    expect(parseBattleGame({ ...base, startedAt: '2026-12-16T10:00:05Z' })?.startedAt).toBe(Date.parse('2026-12-16T10:00:05Z'));
    expect(parseBattleGame(base)?.startedAt).toBe(Date.parse('2026-12-16T10:00:00Z'));
  });

  it('gives 5 minutes from the start once the host starts', () => {
    const waiting = parseBattleGame({ ...base, startedAt: null, finishBy: null })!;
    const started = startedBattleGame(waiting, 1000);
    expect(started.startedAt).toBe(1000);
    expect(started.finishBy).toBe(1000 + 5 * 60 * 1000);
  });

  it('reads the waiting room list', () => {
    const lobby = parseBattleLobby({ code: 'K7QPZ', startedAt: null, closesAt: '2026-12-16T10:15:00Z', now: '2026-12-16T10:00:00Z', isCreator: true, players: [{ name: 'Tom', isMe: false }, {}] });
    expect(lobby?.startedAt).toBeNull();
    expect(lobby?.isCreator).toBe(true);
    expect(lobby?.players.map((player) => player.name)).toEqual(['Tom', '?']);
  });
});
