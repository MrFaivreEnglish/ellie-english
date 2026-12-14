import { act, fireEvent, render } from '@testing-library/react-native';
import BattleGrammarGame from '../features/battle/BattleGrammarGame';
import { writingOrder } from '../features/battle/BattleWritingGame';
import {
  battleExerciseMode,
  parseBattleGame,
  parseBattleResults,
  pickGrammarExercises,
  pickWritingWords,
  battleStillRunning,
  battleStanding,
  type BattleGame,
} from '../features/battle/battleLogic';
import type { Exercise } from '../features/grammar/grammarExercises/GrammarExerciseUtils';

jest.mock('../features/shared/haptics', () => ({
  triggerSuccessHaptic: jest.fn(),
  triggerWarningHaptic: jest.fn(),
  triggerSelectionHaptic: jest.fn(),
}));

const words = Array.from({ length: 20 }, (_, i) => ({ english: `word${i}`, french: `mot${i}` }));

const steps = () => {
  let n = 0;
  return () => ((n += 0.37) % 1);
};

describe('Writing battles', () => {
  it('pick at most 15 of the topic words, all different', () => {
    const picked = pickWritingWords(words, steps());
    expect(picked).toHaveLength(15);
    expect(new Set(picked.map((word) => word.english)).size).toBe(15);
    expect(pickWritingWords(words.slice(0, 3))).toHaveLength(3);
  });

  it('put the words in the same order for every player of a battle', () => {
    expect(writingOrder(words, 42)).toEqual(writingOrder(words, 42));
    expect(writingOrder(words, 42)).not.toEqual(writingOrder(words, 43));
  });
});

describe('Grammar battles', () => {
  const exercises: Exercise[] = [
    { question: 'She ___ to school.', answer: 'goes', options: ['go', 'goes', 'going'], sourceLesson: { id: 1 } },
    { question: 'Tea is hot.', answer: true },
    { question: 'Put in order', answer: 'I like tea', type: 'reorder', words: ['tea', 'I', 'like'] },
    { question: 'Translate', prompt: 'J’aime le thé', answer: 'I like tea', type: 'translate', distractors: ['you'] },
    { question: 'He ___ (play) football.', answer: 'plays', type: 'fill' },
    { question: 'No options', answer: 'x' },
    { question: '', answer: 'y', options: ['y', 'z'] },
  ];

  it('play each question in the mode made for it', () => {
    expect(exercises.slice(0, 5).map(battleExerciseMode)).toEqual(['quiz', 'quiz', 'reorder', 'translate', 'fill']);
  });

  it('keep only questions a player can answer, ready to play, without lesson details', () => {
    const picked = pickGrammarExercises(exercises, undefined, steps());
    expect(picked.map((exercise) => exercise.question).sort()).toEqual(
      ['He ___ (play) football.', 'Put in order', 'She ___ to school.', 'Tea is hot.', 'Translate']
    );
    const translate = picked.find((exercise) => exercise.type === 'translate')!;
    expect([...(translate.wordBank ?? [])].sort()).toEqual(['I', 'like', 'tea', 'you']);
    expect(translate).not.toHaveProperty('distractors');
    expect(picked.some((exercise) => 'sourceLesson' in exercise)).toBe(false);
  });

  it('leave out the modes a lesson turns off, and keep 10 at most', () => {
    const picked = pickGrammarExercises(exercises, { reorder: false, translate: false });
    expect(picked.some((exercise) => exercise.type === 'reorder' || exercise.type === 'translate')).toBe(false);
    const many = Array.from({ length: 30 }, (_, i) => ({ question: `Q${i}`, answer: true }));
    expect(pickGrammarExercises(many, undefined)).toHaveLength(10);
  });
});

describe('Reading a battle from the server', () => {
  const base = { code: 'K7QPZ', lessonTitle: 'Tenses', seed: 3, closesAt: '2026-12-14T10:00:00Z', now: '2026-12-14T09:55:00Z' };

  it('reads a Grammar battle, which has questions and no words', () => {
    const game = parseBattleGame({ ...base, game: 'grammar', words: [], exercises: [{ question: 'Q1', answer: true }, { question: 'Q2', answer: 'a', options: ['a', 'b'] }] });
    expect(game?.game).toBe('grammar');
    expect(game?.exercises).toHaveLength(2);
    expect(parseBattleGame({ ...base, game: 'grammar', words: [], exercises: [{ question: 'Q1', answer: true }] })).toBeNull();
  });

  it('treats a battle from before the games, or an unknown game, as Matching', () => {
    const pair = [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }];
    expect(parseBattleGame({ ...base, words: pair })?.game).toBe('matching');
    expect(parseBattleGame({ ...base, game: 'karaoke', words: pair })?.game).toBe('matching');
    expect(parseBattleResults({ code: 'K7QPZ', game: 'writing', players: [] })?.game).toBe('writing');
  });
});

describe('BattleGrammarGame', () => {
  const game: BattleGame = {
    code: 'K7QPZ',
    roomCode: 'K7QPZ',
    round: 1,
    game: 'grammar',
    lessonTitle: 'Tenses',
    words: [],
    exercises: [
      { question: 'She ___ to school.', answer: 'goes', options: ['go', 'goes'] },
      { question: 'Tea is hot.', answer: true },
    ],
    seed: 1,
    pairsPerSet: 5,
    closesAt: 0,
    startedAt: 1,
    finishBy: 0,
    guestName: null,
    guestAvatarId: null,
    guestColorId: null,
    clockOffsetMs: 0,
  };

  it('counts a wrong answer, waits for the right one, and reports the mistakes at the end', async () => {
    jest.useFakeTimers();
    try {
      const onFinished = jest.fn();
      const screen = render(<BattleGrammarGame game={game} onFinished={onFinished} />);
      expect(screen.getByText('She ___ to school.')).toBeTruthy();
      expect(screen.getByText('1/2')).toBeTruthy();

      fireEvent.press(screen.getByLabelText('go'));
      expect(screen.getByText('1 wrong · +5s')).toBeTruthy();
      await act(async () => { jest.advanceTimersByTime(1100); });

      fireEvent.press(screen.getByLabelText('goes'));
      await act(async () => { jest.advanceTimersByTime(800); });
      expect(screen.getByText('Tea is hot.')).toBeTruthy();

      fireEvent.press(screen.getByLabelText('True'));
      await act(async () => { jest.advanceTimersByTime(800); });
      expect(onFinished).toHaveBeenCalledWith(expect.any(Number), 1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Players who left', () => {
  const row = (name: string, extra: Record<string, unknown>) => ({ name, isMe: false, ...extra });

  it('get no score, do not hold the battle up, and come last', () => {
    const results = parseBattleResults({
      code: 'K7QPZ',
      finishBy: '2099-01-01T00:00:00Z',
      now: '2026-12-14T10:00:00Z',
      players: [
        row('Ana', { finished: true, scoreMs: 30000 }),
        row('Ben', { finished: false, left: true }),
      ],
    })!;
    expect(results.players[1].left).toBe(true);
    expect(battleStillRunning(results, Date.parse('2026-12-14T10:00:00Z'))).toBe(false);

    const withPlayer = { ...results, players: [...results.players, { ...results.players[1], name: 'Cleo', left: false }] };
    expect(battleStillRunning(withPlayer, Date.parse('2026-12-14T10:00:00Z'))).toBe(true);
    expect(battleStanding(withPlayer).others.map((player) => player.name)).toEqual(['Cleo', 'Ben']);
  });
});
