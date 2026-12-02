// The rules behind the Leaderboard screen, kept free of React and storage so they can be tested
// on their own. The ranking itself is done by the get_leaderboard() function in Supabase
// (supabase/migrations/20261029100000_leaderboard.sql); this file only reads its answer.

import { EMAIL_LIKE_SOURCE, looksLikeEmail } from '../shared/looksLikeEmail';
import { getXPLevel } from '../progress/xpLevels';

export { EMAIL_LIKE_SOURCE };

export type LeaderboardScope = 'week' | 'year' | 'all';

export type LeaderboardRow = {
  place: number;
  name: string;
  xp: number;
  me: boolean;
  // A short, stable stand-in for the student's id (never the id itself), used to pick a colour.
  key: string;
  // The picture and border colour the student chose. Null until their choice has reached the server.
  avatarId: string | null;
  colorId: string | null;
  // Everything the student has earned, which gives their level. Missing from older servers.
  totalXp?: number | null;
};

export type LeaderboardData = {
  scope: LeaderboardScope;
  weekStart: string;
  total: number;
  hidden: boolean;
  mePlace: number | null;
  rows: LeaderboardRow[];
};

// Where the class name goes in the design. Everyone who uses Ellie is on one board.
export const LEADERBOARD_TITLE = 'Ellie students';

// A name that looks like an e-mail address is shown as its initial only (the database does the same, so the address
// never reaches other students; this covers a database that has not been updated yet).
export const maskIdentifier = (name: string) =>
  looksLikeEmail(name) ? `${Array.from(name.trim())[0]?.toUpperCase() ?? '?'}•••` : name;

// The school year board counts from 1 September (Paris time on the server) and starts again every year.
export const schoolYearStart = (now = new Date()) =>
  new Date(now.getFullYear() - (now.getMonth() >= 8 ? 0 : 1), 8, 1);

// The podium bars: gold, silver and bronze, each with its darker edge and a text colour that reads on it.
export const MEDAL_COLOURS = {
  1: { fill: '#F0BE2B', edge: '#BE8F0A', ink: '#4A3500' },
  2: { fill: '#C3CCD6', edge: '#8E9BAA', ink: '#273241' },
  3: { fill: '#D08A45', edge: '#A2621F', ink: '#4A2A0C' },
} as const;

// Podium bar heights (px), indexed by place - 1.
export const PODIUM_BAR_HEIGHTS = [90, 66, 48] as const;

export const ordinal = (value: number) => {
  const n = Math.max(0, Math.floor(value));
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
};

const toInt = (value: unknown) => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

// The server's answer is trusted for its shape but not blindly: anything malformed is dropped
// rather than crashing the screen.
export const parseLeaderboard = (raw: unknown): LeaderboardData | null => {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const rows = Array.isArray(record.rows)
    ? record.rows.flatMap((item): LeaderboardRow[] => {
        if (!item || typeof item !== 'object') return [];
        const row = item as Record<string, unknown>;
        const place = toInt(row.place);
        if (place < 1 || typeof row.name !== 'string') return [];
        return [{
          place,
          name: maskIdentifier(row.name.trim() || '?'),
          xp: toInt(row.xp),
          me: row.me === true,
          key: typeof row.key === 'string' ? row.key : String(place),
          avatarId: typeof row.avatarId === 'string' && row.avatarId ? row.avatarId : null,
          colorId: typeof row.colorId === 'string' && row.colorId ? row.colorId : null,
          totalXp: row.totalXp == null ? null : toInt(row.totalXp),
        }];
      })
    : [];

  return {
    scope: record.scope === 'year' || record.scope === 'all' ? record.scope : 'week',
    weekStart: typeof record.weekStart === 'string' ? record.weekStart : '',
    total: toInt(record.total),
    hidden: record.hidden === true,
    mePlace: record.mePlace == null ? null : toInt(record.mePlace) || null,
    rows: rows.sort((a, b) => a.place - b.place),
  };
};

export const NEAR_YOU_RADIUS = 2;

// "See the top 20": how many places the database sends, and the screen can list, besides the places around the student.
export const TOP_LIST_SIZE = 20;

export type BoardView = {
  podium: LeaderboardRow[];
  // Up to five rows centred on the student, without anyone already on the podium. Empty when the
  // student is on the podium themselves (their column is highlighted instead) or not on the board.
  nearYou: LeaderboardRow[];
  me: LeaderboardRow | null;
  meOnPodium: boolean;
  // Places 1 to TOP_LIST_SIZE, for the "See the top 20" list.
  topList: LeaderboardRow[];
  // The student's own row when they are below that list, shown under it.
  meBelowTop: LeaderboardRow | null;
};

export const buildBoardView = (data: LeaderboardData): BoardView => {
  const podium = data.rows.filter((row) => row.place <= 3);
  const me = data.mePlace ? data.rows.find((row) => row.place === data.mePlace) ?? null : null;
  const meOnPodium = !!me && me.place <= 3;
  const nearYou = me && !meOnPodium
    ? data.rows.filter((row) => row.place > 3 && Math.abs(row.place - me.place) <= NEAR_YOU_RADIUS)
    : [];

  const topList = data.rows.filter((row) => row.place <= TOP_LIST_SIZE);
  const meBelowTop = me && me.place > TOP_LIST_SIZE ? me : null;

  return { podium, nearYou, me, meOnPodium, topList, meBelowTop };
};

// "Only N XP behind <name>": the person one place above. Nothing to say for the leader, or when
// the board doesn't contain the student.
export type Nudge = { gap: number; name: string };

export const buildNudge = (data: LeaderboardData): Nudge | null => {
  if (!data.mePlace || data.mePlace <= 1) return null;
  const me = data.rows.find((row) => row.place === data.mePlace);
  const above = data.rows.find((row) => row.place === data.mePlace! - 1);
  if (!me || !above) return null;
  return { gap: Math.max(0, above.xp - me.xp), name: above.name };
};

// The star wiggles when the gap is within one good session.
export const SMALL_GAP_XP = 50;

// Avatar colours: fill and the darker edge under it, the same pairs the Home tiles use.
export const AVATAR_COLOURS = [
  { fill: '#4DA6F2', edge: '#2B7FD0' },
  { fill: '#34C8B4', edge: '#1F9C8B' },
  { fill: '#A794E8', edge: '#7E66D0' },
  { fill: '#EF7A6B', edge: '#D6594A' },
  { fill: '#E9A23B', edge: '#C47F1D' },
  { fill: '#6FBF6A', edge: '#4A9A45' },
] as const;

export const avatarColourFor = (key: string) => {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return AVATAR_COLOURS[hash % AVATAR_COLOURS.length];
};

export const initialOf = (name: string) => {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : '?';
};

// The student's level, from their total XP; null when the server did not send it.
export const rowLevel = (row: LeaderboardRow) => (row.totalXp == null ? null : getXPLevel(row.totalXp));

export const rowLabel = (row: LeaderboardRow, xpWord = 'XP') => {
  const level = rowLevel(row);
  return `${ordinal(row.place)} place, ${row.me ? 'You' : row.name}, ${level ? `Level ${level}, ` : ''}${row.xp} ${xpWord}`;
};

// ---------------------------------------------------------------------------------------------
// What changed since the student last looked (weekly board only)
// ---------------------------------------------------------------------------------------------

export type XpSourceId = 'grammar' | 'vocabulary' | 'bonus' | 'other';

export const XP_SOURCE_LABELS: Record<XpSourceId, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  bonus: 'Bonus day',
  other: 'Practice',
};

export type SourceTotals = Record<XpSourceId, number>;

export const emptySourceTotals = (): SourceTotals => ({ grammar: 0, vocabulary: 0, bonus: 0, other: 0 });

export type SeenBoard = {
  weekStart: string;
  xp: number;
  sources: SourceTotals;
  place: number | null;
};

export type NewXpChip = { amount: number; label: string };

// "+40 XP · Grammar". The label is the one source when only one earned anything since the last
// visit, and "Mixed" when several did.
export const buildNewXpChip = (
  seen: SeenBoard | null,
  current: { weekStart: string; xp: number; sources: SourceTotals }
): NewXpChip | null => {
  if (!seen || seen.weekStart !== current.weekStart) return null;
  const amount = current.xp - seen.xp;
  if (amount <= 0) return null;

  const gained = (Object.keys(XP_SOURCE_LABELS) as XpSourceId[]).filter(
    (id) => current.sources[id] - (seen.sources[id] ?? 0) > 0
  );
  const label = gained.length === 1 ? XP_SOURCE_LABELS[gained[0]] : gained.length === 0 ? XP_SOURCE_LABELS.other : 'Mixed';
  return { amount, label };
};

export type PlaceChange = { from: number; to: number; direction: 'up' | 'down' };

// Only a change within the same week counts: a new week starts everyone from zero, so the old
// place says nothing about the new one.
export const detectPlaceChange = (
  seen: SeenBoard | null,
  weekStart: string,
  mePlace: number | null
): PlaceChange | null => {
  if (!seen || seen.weekStart !== weekStart || !seen.place || !mePlace || seen.place === mePlace) return null;
  return { from: seen.place, to: mePlace, direction: mePlace < seen.place ? 'up' : 'down' };
};

export const placeChangeAnnouncement = (change: PlaceChange) =>
  `You moved ${change.direction} to ${ordinal(change.to)}`;

// The "passing" animation swaps the student with the row just below them, so it only plays when
// they moved up and that row is on screen.
export const findPassedRow = (view: BoardView, change: PlaceChange | null): LeaderboardRow | null => {
  if (!change || change.direction !== 'up' || !view.me || view.meOnPodium) return null;
  return view.nearYou.find((row) => row.place === view.me!.place + 1) ?? null;
};
