// The rules behind the Week results screen, free of React and storage so they can be tested on
// their own. The standings are frozen in Supabase (get_week_results, see
// supabase/migrations/20261115100000_week_results.sql); this file only reads them.

import { maskIdentifier, type LeaderboardRow } from './leaderboardLogic';

export type WeekResults = {
  // Monday of the finished week (YYYY-MM-DD).
  weekStart: string;
  hidden: boolean;
  // Null when the student was not ranked that week.
  place: number | null;
  xp: number;
  // How many students were ranked.
  total: number;
  previousPlace: number | null;
  // The final top 3, by place.
  top: LeaderboardRow[];
};

export type WeekResultsKind = 'climb' | 'medal';

const toInt = (value: unknown) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

const toPlace = (value: unknown) => (value == null ? null : toInt(value) || null);

export const parseWeekResults = (raw: unknown): WeekResults | null => {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.weekStart !== 'string' || !record.weekStart) return null;

  const top = Array.isArray(record.top)
    ? record.top.flatMap((item): LeaderboardRow[] => {
        if (!item || typeof item !== 'object') return [];
        const row = item as Record<string, unknown>;
        const place = toInt(row.place);
        if (place < 1 || place > 3 || typeof row.name !== 'string') return [];
        return [{
          place,
          name: maskIdentifier(row.name.trim() || '?'),
          xp: toInt(row.xp),
          me: row.me === true,
          key: typeof row.key === 'string' ? row.key : String(place),
          avatarId: typeof row.avatarId === 'string' && row.avatarId ? row.avatarId : null,
          colorId: typeof row.colorId === 'string' && row.colorId ? row.colorId : null,
        }];
      })
    : [];

  return {
    weekStart: record.weekStart,
    hidden: record.hidden === true,
    place: toPlace(record.place),
    xp: toInt(record.xp),
    total: toInt(record.total),
    previousPlace: toPlace(record.previousPlace),
    top: top.sort((a, b) => a.place - b.place),
  };
};

// 1204 -> "1,204", the same on every phone whatever its language.
export const formatCount = (value: number) =>
  String(Math.max(0, Math.floor(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export const ordinalSuffix = (value: number) => {
  const n = Math.max(0, Math.floor(value));
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'th';
  switch (n % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
};

// 1204 -> "1,204th".
export const formatOrdinal = (value: number) => `${formatCount(value)}${ordinalSuffix(value)}`;

// The first week with results: the screen launched during it, so earlier weeks are never shown.
export const FIRST_RESULTS_WEEK = '2026-11-09';

export const hasWeekResults = (results: WeekResults | null): results is WeekResults & { place: number } =>
  !!results && results.weekStart >= FIRST_RESULTS_WEEK && !results.hidden && !!results.place && results.xp > 0;

// Shown once per finished week, and only to a student who was ranked in it with some XP. Hidden
// students are never ranked; a first week has no finished week with XP behind it, so it shows nothing.
export const shouldShowWeekResults = (results: WeekResults | null, lastSeenWeek: string | null) =>
  hasWeekResults(results) && results.weekStart !== lastSeenWeek;

export const weekResultsKind = (place: number): WeekResultsKind => (place <= 3 ? 'medal' : 'climb');

// Places gained since the week before; null when the student kept their place, dropped, or had no
// place then. The screen never shows a drop.
export const placesClimbed = (results: WeekResults) => {
  if (!results.place || !results.previousPlace) return null;
  const gained = results.previousPlace - results.place;
  return gained > 0 ? gained : null;
};

const placesWord = (n: number) => (n === 1 ? 'place' : 'places');
const studentsWord = (n: number) => (n === 1 ? 'student' : 'students');

export const climbStickerLabel = (gained: number) => `▲ Up ${formatCount(gained)} ${placesWord(gained)}`;

export const xpLine = (results: WeekResults) =>
  `${formatCount(results.xp)} XP · out of ${formatCount(results.total)} ${studentsWord(results.total)}`;

// One sentence for screen readers, read instead of the rolling digits.
export const weekResultsAnnouncement = (results: WeekResults) => {
  if (!results.place) return '';
  const outOf = `out of ${formatCount(results.total)} ${studentsWord(results.total)} with ${formatCount(results.xp)} XP`;
  if (weekResultsKind(results.place) === 'medal') {
    return `You finished ${formatOrdinal(results.place)} ${outOf}.`;
  }
  const gained = placesClimbed(results);
  const climb = gained ? `, up ${formatCount(gained)} ${placesWord(gained)}` : '';
  return `Week finished. You placed ${formatOrdinal(results.place)} ${outOf}${climb}.`;
};

// The leaderboard's "Last week: 1,204th · See results" row.
export const lastWeekRowLabel = (place: number) => `Last week: ${formatOrdinal(place)}`;
