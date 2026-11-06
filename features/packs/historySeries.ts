import type { DailyOpens } from './teacherPackApi';

const DAY_MS = 86400000;
const MAX_POINTS = 800;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

// Rows only exist for days with at least one opening. A line needs every day, so the gaps become zeros.
// The series ends today (UTC), oldest first: the last `count` days, or everything since the first row.
export const fillDailySeries = (days: DailyOpens[], count: number | 'all', today: Date = new Date()): DailyOpens[] => {
  const byDay = new Map(days.map((row) => [row.day, row]));
  const todayMs = Date.parse(isoDay(today));
  let length = count === 'all' ? 1 : count;
  if (count === 'all') {
    const first = days.reduce<string | null>((min, row) => (min === null || row.day < min ? row.day : min), null);
    if (first) length = Math.floor((todayMs - Date.parse(first)) / DAY_MS) + 1;
  }
  length = Math.min(Math.max(1, length), MAX_POINTS);

  const withAccounts = days.some((row) => row.accounts !== undefined);
  const series: DailyOpens[] = [];
  for (let offset = length - 1; offset >= 0; offset -= 1) {
    const day = isoDay(new Date(todayMs - offset * DAY_MS));
    const row = byDay.get(day);
    const opens = row?.opens ?? 0;
    series.push(withAccounts ? { day, opens, accounts: Math.min(row?.accounts ?? 0, opens) } : { day, opens });
  }
  return series;
};

// A round top for the vertical scale: 1, 2 or 5 times a power of ten.
export const niceMax = (value: number) => {
  if (value <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const unit = value / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
};

export type WeekDay = { day: string; total: number; signedIn: number; anonymous: number; isToday: boolean };
export type WeekSummary = { days: WeekDay[]; total: number; signedIn: number; anonymous: number; hasSplit: boolean };

// The last seven days, today included, with each day's total and how it splits: with an account (signed in) and
// without. A day with no row is a day with no opening. When the rows carry no account split at all, everything counts
// as "without an account" and `hasSplit` is false.
export const summariseWeek = (rows: DailyOpens[], today: Date = new Date()): WeekSummary => {
  const series = fillDailySeries(rows, 7, today);
  const hasSplit = rows.some((row) => row.accounts !== undefined);
  const days = series.map((row, index): WeekDay => {
    const signedIn = hasSplit ? Math.min(row.accounts ?? 0, row.opens) : 0;
    return { day: row.day, total: row.opens, signedIn, anonymous: row.opens - signedIn, isToday: index === series.length - 1 };
  });
  return {
    days,
    total: days.reduce((sum, day) => sum + day.total, 0),
    signedIn: days.reduce((sum, day) => sum + day.signedIn, 0),
    anonymous: days.reduce((sum, day) => sum + day.anonymous, 0),
    hasSplit,
  };
};
