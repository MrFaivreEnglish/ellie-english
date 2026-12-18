// The battle functions in Supabase (supabase/migrations/20261210100000_battles.sql, then
// 20261213100000_battle_guests_and_fairness.sql, 20261214100000_battle_games.sql, 20261215100000_battle_rounds.sql, 20261216100000_battle_lobby.sql and 20261216110000_battle_cancel.sql). One request each: create, join, start,
// cancel, finish, the waiting room and the results,
// which the battle screen refreshes while the battle runs.
//
// A player without an account plays as a guest: no Supabase account, only a random code this phone makes once
// and keeps (getGuestToken). The server knows the guest by that code within one battle, and forgets it with
// the battle. Requests go out with the app's public key, like any signed-out request.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabaseClient } from '../account/accountStorage';
import {
  battleErrorCode,
  battleErrorMessage,
  parseBattleGame,
  parseBattleLobby,
  parseBattleResults,
  type BattleGame,
  type BattleLobby,
  type BattleResults,
  type BattleTopic,
} from './battleLogic';
import type { GuestIdentity } from './guestIdentity';

const GUEST_TOKEN_KEY = '@ellie_battle_guest_token_v1';

// The message is ready to show; reason is the server's code (battle_closed, ...), null when it was not reached.
export class BattleRequestError extends Error {
  reason: string | null;
  constructor(message: string, reason: string | null) {
    super(message);
    this.reason = reason;
  }
}

export type BattleAs = { guest?: boolean };

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// 32 characters of 6 bits: 192 random bits. The phone's secure random numbers when it has them; otherwise
// Math.random, which is enough for a code nobody else ever sees and that only matters within one battle.
export const makeGuestToken = (random: () => number = Math.random) => {
  const bytes = new Uint8Array(32);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (random === Math.random && typeof cryptoApi?.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(random() * 256);
  }
  return Array.from(bytes, (byte) => TOKEN_ALPHABET[byte % 64]).join('');
};

let guestToken: string | null = null;

export const getGuestToken = async () => {
  if (guestToken) return guestToken;
  try {
    const stored = await AsyncStorage.getItem(GUEST_TOKEN_KEY);
    if (stored && /^[A-Za-z0-9_-]{32,128}$/.test(stored)) {
      guestToken = stored;
      return stored;
    }
  } catch {}
  guestToken = makeGuestToken();
  try {
    await AsyncStorage.setItem(GUEST_TOKEN_KEY, guestToken);
  } catch {}
  return guestToken;
};

const call = async (name: string, args: Record<string, unknown>, as: BattleAs = {}) => {
  const fullArgs = as.guest ? { ...args, p_guest_token: await getGuestToken() } : args;
  const { data, error } = await getSupabaseClient().rpc(name, fullArgs);
  if (error) throw new BattleRequestError(battleErrorMessage(error), battleErrorCode(error));
  return data as unknown;
};

// Marks the first game of a tournament, so every player sees "game 2 of 5" and the champion at the end.
// A server without tournaments refuses it: the host's own screen still knows, so the error is ignored.
export const setBattleTournament = async (code: string, title: string, games: number) => {
  try {
    await call('battle_set_tournament', { p_code: code, p_title: title, p_games: games });
  } catch {}
};

// Every battle opens in a waiting room (p_lobby) until its host presses Start.
export const createBattle = async (topic: BattleTopic, pairsPerSet: number): Promise<string> => {
  const args: Record<string, unknown> = {
    p_lesson_title: topic.lessonTitle,
    p_words: topic.words,
    p_pairs_per_set: pairsPerSet,
    p_game: topic.game,
    p_exercises: topic.game === 'grammar' ? topic.exercises ?? [] : null,
    p_room_code: topic.room ?? null,
    p_lobby: true,
  };
  const data = (await call('create_battle', args)) as { code?: unknown } | null;
  if (typeof data?.code !== 'string') throw new Error(battleErrorMessage(null));
  return data.code;
};

export const joinBattle = async (code: string, as: BattleAs & { guestAs?: GuestIdentity } = {}): Promise<BattleGame> => {
  const args: Record<string, unknown> = { p_code: code, p_lobby_ok: true };
  if (as.guest) {
    args.p_guest_name = as.guestAs?.name ?? null;
    args.p_guest_avatar = as.guestAs?.avatarId ?? null;
    args.p_guest_color = as.guestAs?.colorId ?? null;
  }
  const game = parseBattleGame(await call('join_battle', args, as));
  if (!game) throw new Error(battleErrorMessage(null));
  return game;
};

export const finishBattle = async (code: string, timeMs: number, mistakes: number, as: BattleAs = {}): Promise<void> => {
  await call('finish_battle', { p_code: code, p_time_ms: Math.round(timeMs), p_mistakes: mistakes }, as);
};

// The host's Start: the game begins for everyone 5 seconds later (startedAt, server time).
export const startBattle = async (code: string): Promise<BattleLobby> => {
  const data = (await call('start_battle', { p_code: code })) as Record<string, unknown> | null;
  const lobby = parseBattleLobby(data ? { ...data, players: [] } : null);
  if (!lobby?.startedAt) throw new Error(battleErrorMessage(null));
  return lobby;
};

// The host leaving before Start: the battle is gone, and its waiting room with it.
export const cancelBattle = async (code: string): Promise<void> => {
  await call('cancel_battle', { p_code: code });
};

export const fetchBattleLobby =async (code: string, as: BattleAs = {}): Promise<BattleLobby> => {
  const lobby = parseBattleLobby(await call('battle_lobby', { p_code: code }, as));
  if (!lobby) throw new Error(battleErrorMessage(null));
  return lobby;
};

// Leaving the waiting room takes the player off the list; leaving mid-game: the try ends here, with no score.
export const leaveBattle = async (code: string, as: BattleAs = {}): Promise<void> => {
  await call('leave_battle', { p_code: code }, as);
};

export const fetchBattleResults = async (code: string, as: BattleAs = {}): Promise<BattleResults> => {
  const results = parseBattleResults(await call('battle_results', { p_code: code }, as));
  if (!results) throw new Error(battleErrorMessage(null));
  return results;
};
