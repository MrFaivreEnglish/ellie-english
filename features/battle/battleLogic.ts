// Battles (supabase/migrations/20261210100000_battles.sql, then 20261214100000_battle_games.sql): everyone
// plays the same game (Matching boards, Writing words or Grammar questions), ranked on time plus 5 seconds for
// each mistake. Pure helpers, so they can be tested without the server.
import { bilingual } from '../shared/bilingual';
import {
  isFillExercise,
  isReorderExercise,
  isTranslateExercise,
  getQuestionsForMode,
  type Exercise,
  type ExerciseMode,
} from '../grammar/grammarExercises/GrammarExerciseUtils';

export const BATTLE_PAIRS_PER_SET = 6;
export const BATTLE_MAX_WORDS = 60;
export const BATTLE_MISTAKE_PENALTY_MS = 5000;
export const BATTLE_CODE_LENGTH = 5;
// How often the results refresh while a battle is still running: every 10 seconds, slowing by 5 seconds each
// time nothing has changed, up to 30 seconds, so a class waiting on one slow player sends few requests.
export const BATTLE_REFRESH_MS = 10000;
const BATTLE_REFRESH_STEP_MS = 5000;
const BATTLE_REFRESH_MAX_MS = 30000;

export const battleRefreshDelayMs = (unchangedRefreshes: number) =>
  Math.min(BATTLE_REFRESH_MAX_MS, BATTLE_REFRESH_MS + Math.max(0, unchangedRefreshes) * BATTLE_REFRESH_STEP_MS);

// The waiting room refreshes faster, so players see the start before the countdown ends and the host sees
// names arrive. The host's board during a game and players waiting for the next game refresh at a steady pace.
export const BATTLE_LOBBY_REFRESH_MS = 3000;
export const BATTLE_BOARD_REFRESH_MS = 5000;
export const BATTLE_NEXT_REFRESH_MS = 8000;
export const BATTLE_PLAY_MS = 5 * 60 * 1000;

// What the results screen shows, to tell whether a refresh brought anything new.
export const battleResultsSignature = (results: BattleResults) =>
  [
    results.next?.code ?? '',
    ...results.players.map((player) => `${player.name}:${player.finished ? player.scoreMs : player.left ? 'left' : '-'}`),
  ].join('|');

export type BattleWord = { english: string; french: string };

export type BattleGameKind = 'matching' | 'writing' | 'grammar';
export const BATTLE_GAMES: BattleGameKind[] = ['matching', 'writing', 'grammar'];
// A Writing battle types this many words, a Grammar one answers this many questions: about two minutes.
export const BATTLE_WRITING_WORDS = 15;
export const BATTLE_GRAMMAR_QUESTIONS = 10;

export const asBattleGameKind = (value: unknown): BattleGameKind =>
  BATTLE_GAMES.includes(value as BattleGameKind) ? (value as BattleGameKind) : 'matching';

// What a battle is about, on the screens: name, what a mistake is, what the players get.
export const BATTLE_GAME_INFO: Record<BattleGameKind, { name: string; icon: string; mistake: string; summary: string }> = {
  matching: {
    name: 'Matching',
    icon: 'extension',
    mistake: 'wrong match',
    summary: 'Match the pairs. Same words for everyone.',
  },
  writing: {
    name: 'Writing',
    icon: 'keyboard',
    mistake: 'wrong answer',
    summary: 'Type the English for each word. Same words for everyone.',
  },
  grammar: {
    name: 'Grammar',
    icon: 'spellcheck',
    mistake: 'wrong answer',
    summary: 'Answer the questions. Same questions for everyone.',
  },
};

// What the creator sends to start a battle.
export type BattleTopic = {
  game: BattleGameKind;
  lessonTitle: string;
  words: BattleWord[];
  exercises?: Exercise[];
  room?: string;
};

export type BattleGame = {
  code: string;
  roomCode: string;
  round: number;
  game: BattleGameKind;
  lessonTitle: string;
  words: BattleWord[];
  // A Grammar battle's questions, ready to play in this order.
  exercises: Exercise[];
  seed: number;
  pairsPerSet: number;
  closesAt: number;
  // When the game starts for everyone (server time); null while the host has not pressed Start.
  startedAt: number | null;
  // When this player's result must be in: 5 minutes from their start; 0 before the start.
  finishBy: number;
  // The name and drawn avatar a guest plays under (null with an account).
  guestName: string | null;
  guestAvatarId: string | null;
  guestColorId: string | null;
  // Server time minus phone time, so countdowns agree whatever the phone's clock says.
  clockOffsetMs: number;
};

export type BattlePlayer = {
  name: string;
  // Played without an account, under a drawn name.
  isGuest: boolean;
  // The avatar picture and colour (an account's own, a guest's drawn one); null shows the default.
  avatarId: string | null;
  colorId: string | null;
  isMe: boolean;
  finished: boolean;
  // Left mid-game: no score, and the battle no longer waits for them.
  left: boolean;
  timeMs: number | null;
  mistakes: number | null;
  scoreMs: number | null;
};

export type BattleOverallRow = {
  name: string;
  isGuest: boolean;
  avatarId: string | null;
  colorId: string | null;
  isMe: boolean;
  points: number;
  lastPoints: number;
  games: number;
  wins: number;
};

export const battlePlacePoints = (place: number) => {
  if (place === 1) return 15;
  if (place === 2) return 12;
  if (place === 3) return 10;
  if (place >= 4 && place <= 12) return 13 - place;
  return 1;
};

export const battleOverallPlaces = (rows: BattleOverallRow[]) =>
  rows.map((row, index) => {
    let first = index;
    while (first > 0 && rows[first - 1].points === row.points) first -= 1;
    return first + 1;
  });

export type BattleNextRound = { code: string; round: number; game: BattleGameKind; lessonTitle: string };

export type BattleTournament = { title: string; games: number };

export type BattleResults = {
  code: string;
  roomCode: string;
  round: number;
  // Set when the room is a tournament (older servers do not send it).
  tournament?: BattleTournament | null;
  next: BattleNextRound | null;
  overall: BattleOverallRow[] | null;
  game: BattleGameKind;
  lessonTitle: string;
  // Pairs, words or questions.
  pairCount: number;
  closesAt: number;
  finishBy: number;
  clockOffsetMs: number;
  isCreator: boolean;
  players: BattlePlayer[];
};

const parseTournament = (value: unknown): BattleTournament | null => {
  const record = value as { title?: unknown; games?: unknown } | null;
  if (!record || typeof record.games !== 'number' || record.games < 2) return null;
  return { title: typeof record.title === 'string' && record.title ? record.title : 'Tournament', games: Math.floor(record.games) };
};

// "6e · game 2 of 5" while the game is part of the tournament; null for a game played after it, on the same code.
export const tournamentGameLabel = (results: Pick<BattleResults, 'tournament' | 'round'>) =>
  results.tournament && results.round <= results.tournament.games
    ? `${results.tournament.title} · game ${results.round} of ${results.tournament.games}`
    : null;

// The tournament's last game, once nobody can still finish it: time for the champion.
export const tournamentIsOver = (results: BattleResults, phoneNow = Date.now()) =>
  !!results.tournament && results.round === results.tournament.games && !battleStillRunning(results, phoneNow);

// Codes use capitals and the digits 2-9 (no 0/O or 1/I to confuse). Typed codes are cleaned to that.
// A pasted share message ("Join my Ellie battle: Grammar - Présent simple. Code: K7QPZ") gives the code after "Code:".
export const cleanBattleCode = (value: string) => {
  const shared = /code\s*:\s*([a-z0-9-]+)/i.exec(value);
  return (shared ? shared[1] : value).toUpperCase().replace(/[^A-Z2-9]/g, '').replace(/[OI]/g, '').slice(0, BATTLE_CODE_LENGTH);
};

export const isCompleteBattleCode = (value: string) => /^[A-Z2-9]{5}$/.test(value);

export const battleWordsFrom = (words: { english?: unknown; french?: unknown }[]): BattleWord[] =>
  words
    .map((word) => ({ english: String(word?.english ?? '').trim(), french: String(word?.french ?? '').trim() }))
    .filter((word) => word.english && word.french)
    .slice(0, BATTLE_MAX_WORDS);

// Writing: a dozen of the topic's words, drawn on the creator's phone, then stored for everyone.
export const pickWritingWords = (words: BattleWord[], random: () => number = Math.random): BattleWord[] => {
  const pool = [...words];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, BATTLE_WRITING_WORDS);
};

// The mode the grammar screen plays a question in.
export const battleExerciseMode = (exercise: Exercise): ExerciseMode => {
  if (isTranslateExercise(exercise)) return 'translate';
  if (isReorderExercise(exercise)) return 'reorder';
  if (exercise.type === 'fill' && isFillExercise(exercise)) return 'fill';
  return 'quiz';
};

// Grammar: up to 10 of the lesson's questions, mixed modes, each prepared as its mode plays it (options
// shuffled, a word bank for Translate), so every player gets the very same question. Modes the lesson turns
// off are left out, and so is a mode the lesson has no question for.
export const pickGrammarExercises = (
  exercises: Exercise[],
  availableModes: Partial<Record<ExerciseMode, boolean>> | undefined,
  random: () => number = Math.random
): Exercise[] => {
  const pool = exercises.filter((exercise) => {
    if (!exercise || typeof exercise.question !== 'string' || !exercise.question.trim()) return false;
    if (typeof exercise.answer !== 'string' && typeof exercise.answer !== 'boolean') return false;
    const mode = battleExerciseMode(exercise);
    if (availableModes?.[mode] === false) return false;
    if (mode === 'quiz') return typeof exercise.answer === 'boolean' || (exercise.options?.length ?? 0) >= 2;
    return true;
  });
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, BATTLE_GRAMMAR_QUESTIONS).map((exercise) => {
    const [prepared] = getQuestionsForMode([exercise], battleExerciseMode(exercise), 1);
    const { sourceLesson: _source, distractors: _distractors, ...rest } = prepared ?? exercise;
    return rest;
  });
};

const parseExercises = (value: unknown): Exercise[] =>
  (Array.isArray(value) ? value : []).filter(
    (item): item is Exercise =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as Exercise).question === 'string' &&
      (typeof (item as Exercise).answer === 'string' || typeof (item as Exercise).answer === 'boolean')
  );

export const battleScoreMs = (timeMs: number, mistakes: number) => timeMs + mistakes * BATTLE_MISTAKE_PENALTY_MS;

const toTime = (value: unknown) => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? 0 : time;
};

const textOrNull = (value: unknown) => (typeof value === 'string' && value ? value : null);

const toNumberOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const clockOffset = (serverNow: unknown, phoneNow: number) => {
  const server = toTime(serverNow);
  return server ? server - phoneNow : 0;
};

const roundOf = (value: unknown) => (typeof value === 'number' && value >= 1 ? Math.floor(value) : 1);

// Older servers send no roomCode.
const roomCodeOf = (record: Record<string, unknown>) =>
  typeof record.roomCode === 'string' && record.roomCode ? record.roomCode : String(record.code);

const countOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

const parseOverall = (value: unknown): BattleOverallRow[] | null => {
  if (!Array.isArray(value)) return null;
  return value.map((row) => {
    const record = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    return {
      name: typeof record.name === 'string' && record.name ? record.name : '?',
      isGuest: record.isGuest === true,
      avatarId: textOrNull(record.avatarId),
      colorId: textOrNull(record.colorId),
      isMe: record.isMe === true,
      points: countOf(record.points),
      lastPoints: countOf(record.lastPoints),
      games: countOf(record.games),
      wins: countOf(record.wins),
    };
  });
};

const parseNextRound = (value: unknown): BattleNextRound | null => {
  const record = (value && typeof value === 'object' ? value : null) as Record<string, unknown> | null;
  if (!record || typeof record.code !== 'string' || !record.code) return null;
  return {
    code: record.code,
    round: roundOf(record.round),
    game: asBattleGameKind(record.game),
    lessonTitle: typeof record.lessonTitle === 'string' ? record.lessonTitle : 'Battle',
  };
};

// Servers before the lobby send no startedAt: their battles start on joining.
const startedAtOf = (record: Record<string, unknown>, phoneNow: number) => {
  if (!('startedAt' in record)) return toTime(record.now) || phoneNow;
  return toTime(record.startedAt) || null;
};

export type BattleLobbyPlayer = { name: string; isGuest: boolean; avatarId: string | null; colorId: string | null; isMe: boolean };

export type BattleLobby = {
  code: string;
  startedAt: number | null;
  closesAt: number;
  clockOffsetMs: number;
  isCreator: boolean;
  players: BattleLobbyPlayer[];
};

export const parseBattleLobby = (data: unknown, phoneNow = Date.now()): BattleLobby | null => {
  const record = (data && typeof data === 'object' ? data : null) as Record<string, unknown> | null;
  if (!record || typeof record.code !== 'string') return null;
  return {
    code: record.code,
    startedAt: toTime(record.startedAt) || null,
    closesAt: toTime(record.closesAt),
    clockOffsetMs: clockOffset(record.now, phoneNow),
    isCreator: record.isCreator === true,
    players: (Array.isArray(record.players) ? record.players : []).map((row) => {
      const player = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
      return {
        name: typeof player.name === 'string' && player.name ? player.name : '?',
        isGuest: player.isGuest === true,
        avatarId: textOrNull(player.avatarId),
        colorId: textOrNull(player.colorId),
        isMe: player.isMe === true,
      };
    }),
  };
};

// A game from the waiting room, once the host has pressed Start: 5 minutes from the start to finish.
export const startedBattleGame = (game: BattleGame, startedAt: number): BattleGame => ({
  ...game,
  startedAt,
  finishBy: game.finishBy || startedAt + BATTLE_PLAY_MS,
});

export const parseBattleGame = (data: unknown, phoneNow = Date.now()): BattleGame | null => {
  const record = (data && typeof data === 'object' ? data : null) as Record<string, unknown> | null;
  if (!record || typeof record.code !== 'string') return null;
  const game = asBattleGameKind(record.game);
  const words = Array.isArray(record.words) ? battleWordsFrom(record.words as BattleWord[]) : [];
  const exercises = game === 'grammar' ? parseExercises(record.exercises) : [];
  if (typeof record.seed !== 'number') return null;
  if (game === 'grammar' ? exercises.length < 2 : words.length < 2) return null;
  return {
    code: record.code,
    roomCode: roomCodeOf(record),
    round: roundOf(record.round),
    game,
    exercises,
    lessonTitle: typeof record.lessonTitle === 'string' ? record.lessonTitle : 'Battle',
    words,
    seed: record.seed,
    pairsPerSet: typeof record.pairsPerSet === 'number' ? record.pairsPerSet : BATTLE_PAIRS_PER_SET,
    closesAt: toTime(record.closesAt),
    startedAt: startedAtOf(record, phoneNow),
    finishBy: toTime(record.finishBy),
    guestName: textOrNull(record.guestName),
    guestAvatarId: textOrNull(record.guestAvatar),
    guestColorId: textOrNull(record.guestColor),
    clockOffsetMs: clockOffset(record.now, phoneNow),
  };
};

export const parseBattleResults = (data: unknown, phoneNow = Date.now()): BattleResults | null => {
  const record = (data && typeof data === 'object' ? data : null) as Record<string, unknown> | null;
  if (!record || typeof record.code !== 'string') return null;
  const players = (Array.isArray(record.players) ? record.players : []).map((row) => {
    const player = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    return {
      name: typeof player.name === 'string' && player.name ? player.name : '?',
      isGuest: player.isGuest === true,
      avatarId: textOrNull(player.avatarId),
      colorId: textOrNull(player.colorId),
      isMe: player.isMe === true,
      finished: player.finished === true,
      left: player.left === true && player.finished !== true,
      timeMs: toNumberOrNull(player.timeMs),
      mistakes: toNumberOrNull(player.mistakes),
      scoreMs: toNumberOrNull(player.scoreMs),
    };
  });
  return {
    code: record.code,
    roomCode: roomCodeOf(record),
    round: roundOf(record.round),
    next: parseNextRound(record.next),
    tournament: parseTournament(record.tournament),
    overall: parseOverall(record.overall),
    game: asBattleGameKind(record.game),
    lessonTitle: typeof record.lessonTitle === 'string' ? record.lessonTitle : 'Battle',
    pairCount: typeof record.pairCount === 'number' ? record.pairCount : 0,
    closesAt: toTime(record.closesAt),
    finishBy: toTime(record.finishBy),
    clockOffsetMs: clockOffset(record.now, phoneNow),
    isCreator: record.isCreator === true,
    players,
  };
};

// Seconds left until a server time, on this phone's clock.
export const secondsUntil = (serverTime: number, clockOffsetMs: number, phoneNow = Date.now()) =>
  Math.max(0, Math.ceil((serverTime - (phoneNow + clockOffsetMs)) / 1000));

export const formatCountdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const formatBattleTime = (ms: number) => {
  const tenths = Math.round(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return minutes > 0 ? `${minutes}:${seconds.toFixed(1).padStart(4, '0')}` : `${seconds.toFixed(1)}s`;
};

export const BATTLE_NEXT_WAIT_MS = 15 * 60 * 1000;

export const battleWaitingForNext = (results: BattleResults, phoneNow = Date.now()) =>
  !results.isCreator && !results.next && !tournamentIsOver(results, phoneNow) && phoneNow + results.clockOffsetMs < results.finishBy + BATTLE_NEXT_WAIT_MS;

// Results keep refreshing while someone could still finish.
export const battleStillRunning = (results: BattleResults, phoneNow = Date.now()) =>
  secondsUntil(results.finishBy, results.clockOffsetMs, phoneNow) > 0 &&
  results.players.some((player) => !player.finished && !player.left);

const BATTLE_ERRORS: Record<string, string> = {
  battle_sign_in: bilingual('Sign in to play battles.', 'Connecte-toi pour jouer aux battles.'),
  battle_banned: bilingual('This account is blocked. Ask your teacher.', 'Ce compte est bloqué. Demande à ton professeur.'),
  battle_too_many: bilingual('You have started a lot of battles. Try again in an hour.', 'Tu as lancé beaucoup de battles. Réessaie dans une heure.'),
  battle_no_words: bilingual('This lesson has no words to battle on.', 'Cette leçon n’a pas de mots pour une battle.'),
  battle_no_exercises: bilingual('This lesson has no questions to battle on.', 'Cette leçon n’a pas de questions pour une battle.'),
  battle_unknown_game: bilingual('Update Ellie to play this battle.', 'Mets Ellie à jour pour jouer cette battle.'),
  battle_not_found: bilingual('No battle with this code. Check the code.', 'Aucune battle avec ce code. Vérifie le code.'),
  battle_already_played: bilingual('You have already played this battle: one try each.', 'Tu as déjà joué cette battle : un essai chacun.'),
  battle_closed: bilingual('This battle is over.', 'Cette battle est terminée.'),
  battle_not_joined: bilingual('Join the battle with its code first.', 'Rejoins d’abord la battle avec son code.'),
  battle_left: bilingual('You left this battle, so you cannot play it again.', 'Tu as quitté cette battle, tu ne peux plus la rejouer.'),
  battle_not_host: bilingual('Only the player who started this battle can start the next game.', 'Seul le joueur qui a lancé la battle peut lancer la partie suivante.'),
  battle_next_exists: bilingual('The next game has already started.', 'La partie suivante a déjà commencé.'),
  battle_full: bilingual('This battle is full.', 'Cette battle est complète.'),
  battle_guest_cannot_start: bilingual('Sign in to start a battle. Without an account, you can join one.', 'Connecte-toi pour lancer une battle. Sans compte, tu peux en rejoindre une.'),
  battle_guest_name: bilingual('Pick a name with the dice, then try again.', 'Tire un nom avec le dé, puis réessaie.'),
  battle_name_taken: bilingual('Someone already has this name here. Pick another one.', 'Quelqu’un a déjà ce nom ici. Choisis-en un autre.'),
  battle_not_started: bilingual('The battle has not started yet.', 'La battle n’a pas encore commencé.'),
};

// The server's reason (battle_closed, ...), or null when the request got no answer from it.
export const battleErrorCode = (error: unknown) => {
  const text = String((error as { message?: unknown } | null)?.message ?? error ?? '');
  return Object.keys(BATTLE_ERRORS).find((key) => text.includes(key)) ?? null;
};

export const battleErrorMessage = (error: unknown) => {
  const text = String((error as { message?: unknown } | null)?.message ?? error ?? '');
  const code = battleErrorCode(error);
  if (code) return BATTLE_ERRORS[code];
  if (/could not find the function|PGRST202/i.test(text)) {
    return bilingual('Battles are not open yet.', 'Les battles ne sont pas encore ouvertes.');
  }
  return bilingual('Could not reach the battle. Check your connection.', 'Impossible de joindre la battle. Vérifie ta connexion.');
};

export type BattleStanding = {
  // 1 for the winner; null until this player has finished.
  place: number | null;
  finishedCount: number;
  playerCount: number;
  // Players this one is ahead of, among those who have finished.
  beaten: number;
  podium: BattlePlayer[];
  others: BattlePlayer[];
};

const ordinal = (place: number) => {
  if (place % 100 >= 11 && place % 100 <= 13) return `${place}th`;
  return `${place}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th'}`;
};

export const battleStanding = (results: BattleResults): BattleStanding => {
  const finished = results.players
    .filter((player) => player.finished)
    .sort((a, b) => (a.scoreMs ?? 0) - (b.scoreMs ?? 0));
  const stillPlaying = results.players.filter((player) => !player.finished && !player.left);
  const left = results.players.filter((player) => player.left);
  const myIndex = finished.findIndex((player) => player.isMe);
  return {
    place: myIndex >= 0 ? myIndex + 1 : null,
    finishedCount: finished.length,
    playerCount: results.players.length,
    beaten: myIndex >= 0 ? finished.length - myIndex - 1 : 0,
    podium: finished.slice(0, 3),
    others: [...finished.slice(3), ...stillPlaying, ...left],
  };
};

// The big line on the results screen.
export const battleHeadline = (standing: BattleStanding, stillRunning: boolean) => {
  if (standing.place == null) return 'Battle results';
  if (stillRunning) return `${ordinal(standing.place)} so far!`;
  if (standing.playerCount === 1) return 'You finished!';
  if (standing.place === 1) return 'You won!';
  return `${ordinal(standing.place)} place!`;
};

export { ordinal as battleOrdinal };
