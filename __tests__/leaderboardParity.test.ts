import fs from 'fs';
import path from 'path';

import { EMAIL_LIKE_SOURCE, TOP_LIST_SIZE } from '../features/leaderboard/leaderboardLogic';

// The leaderboard rules live in the migration, which is pasted into Supabase by hand. This reads
// the SQL and fails when it drifts from what the app expects.
const sql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261029100000_leaderboard.sql'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('leaderboard caps', () => {
  it('does not cap a day\'s XP in the database', () => {
    const dailyTrigger = sql.slice(sql.indexOf('function public.limit_student_daily_xp'), sql.indexOf('create or replace function public.get_leaderboard'));
    expect(dailyTrigger).not.toMatch(/daily_cap|least\(new\.xp/);
  });

  it('takes XP from last week\'s Monday, like the app sends, and skips older days quietly', () => {
    const window = fs
      .readFileSync(path.join(__dirname, '../supabase/migrations/20261116100000_week_results_late_xp.sql'), 'utf8')
      .replace(/\r\n/g, '\n');
    expect(window).toMatch(/last_week date := date_trunc\('week', now\(\) at time zone 'Europe\/Paris'\)::date - 7/);
    expect(window).toMatch(/new\.day < last_week then\n\s*return null;/);
  });

  it('starts the school year on 1 September and offers only the week and the year', () => {
    expect(sql).toMatch(/extract\(month from paris_today\) >= 9/);
    expect(sql).toMatch(/make_date\([\s\S]*?9,\s*1\s*\)/);
    expect(sql).toMatch(/p_scope not in \('week', 'year'\)/);
  });

  it('no longer rate-limits the all-time xp column', () => {
    expect(sql).toMatch(/drop trigger if exists limit_student_xp_gain_trigger/);
    expect(sql).not.toMatch(/create trigger limit_student_xp_gain_trigger/);
  });

  it('uses Paris time for both the day window and the week start', () => {
    const dailyTrigger = sql.slice(sql.indexOf('function public.limit_student_daily_xp'), sql.indexOf('create or replace function public.get_leaderboard'));
    const board = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(dailyTrigger).toMatch(/Europe\/Paris/);
    expect(board).toMatch(/date_trunc\('week', now\(\) at time zone 'Europe\/Paris'\)/);
  });

  it('shares only the avatar choice from a student\'s saved settings', () => {
    const board = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(board).toMatch(/value->>'accountAvatarId'/);
    expect(board).toMatch(/value->>'accountAvatarColorId'/);
    // The same row holds the theme, sound and game settings; none of them leave the database.
    expect(board).not.toMatch(/value->>'(theme|soundEffectsEnabled|hapticsEnabled|vocabTimerMode)'/);
    expect(board).not.toMatch(/i\.value\s*[,)]/);
  });

  describe('the one-off school year seed', () => {
    const seed = fs
      .readFileSync(path.join(__dirname, '../supabase/migrations/20261030100000_seed_school_year_xp.sql'), 'utf8')
      .replace(/\r\n/g, '\n');

    it('puts each student\'s total on 1 September 2026, the day the school year board starts from', () => {
      expect(seed).toMatch(/date '2026-09-01'/);
      expect(seed).toMatch(/insert into public\.student_daily_xp/);
      expect(seed).toMatch(/from public\.student_profiles p/);
    });

    it('can be run again and never counts XP twice', () => {
      // The seed day is cleared first; anything saved day by day since is taken off the total.
      expect(seed).toMatch(/delete from public\.student_daily_xp where day = date '2026-09-01'/);
      expect(seed).toMatch(/where d\.user_id = p\.id\s*\), 0\)/);
    });

    it('leaves out students whose XP was last saved before 1 September', () => {
      expect(seed).toMatch(/p\.updated_at >= timestamptz '2026-09-01 00:00:00 Europe\/Paris'/);
    });
  });

  it('masks e-mail style names in the database with the same pattern the app uses', () => {
    expect(sql).toContain(`'${EMAIL_LIKE_SOURCE}'`);
    const board = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(board).toMatch(/'name', public\.leaderboard_name\(r\.display_name\)/);
    expect(board).not.toMatch(/'name', r\.display_name/);
  });

  it('ranks only students who earned XP in the period, plus the one looking', () => {
    const board = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(board).toMatch(/where s\.xp > 0 or s\.id = me/);
  });

  it('sends the same number of top places the app lists', () => {
    const board = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(board).toContain(`where r.place <= ${TOP_LIST_SIZE}`);
  });

  it('only hands the board to signed-in students and never returns usernames', () => {
    expect(sql).toMatch(/revoke all on function public\.get_leaderboard\(text\) from public/);
    expect(sql).toMatch(/grant execute on function public\.get_leaderboard\(text\) to authenticated/);
    const functionBody = sql.slice(sql.indexOf('create or replace function public.get_leaderboard'));
    expect(functionBody).not.toMatch(/'username'/);
    expect(functionBody).not.toMatch(/p\.username/);
  });
});
