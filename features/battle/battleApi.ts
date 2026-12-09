// The four battle functions in Supabase (supabase/migrations/20261210100000_battles.sql). One request each:
// create, join, finish, and the results, which the battle screen refreshes every 10 seconds while it runs.
import { getSupabaseClient } from '../account/accountStorage';
import {
  battleErrorMessage,
  parseBattleGame,
  parseBattleResults,
  type BattleGame,
  type BattleResults,
  type BattleWord,
} from './battleLogic';

const call = async (name: string, args: Record<string, unknown>) => {
  const { data, error } = await getSupabaseClient().rpc(name, args);
  if (error) throw new Error(battleErrorMessage(error));
  return data as unknown;
};

export const createBattle = async (lessonTitle: string, words: BattleWord[], pairsPerSet: number): Promise<string> => {
  const data = (await call('create_battle', {
    p_lesson_title: lessonTitle,
    p_words: words,
    p_pairs_per_set: pairsPerSet,
  })) as { code?: unknown } | null;
  if (typeof data?.code !== 'string') throw new Error(battleErrorMessage(null));
  return data.code;
};

export const joinBattle = async (code: string): Promise<BattleGame> => {
  const game = parseBattleGame(await call('join_battle', { p_code: code }));
  if (!game) throw new Error(battleErrorMessage(null));
  return game;
};

export const finishBattle = async (code: string, timeMs: number, mistakes: number): Promise<void> => {
  await call('finish_battle', { p_code: code, p_time_ms: Math.round(timeMs), p_mistakes: mistakes });
};

export const fetchBattleResults = async (code: string): Promise<BattleResults> => {
  const results = parseBattleResults(await call('battle_results', { p_code: code }));
  if (!results) throw new Error(battleErrorMessage(null));
  return results;
};
