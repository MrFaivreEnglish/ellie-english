import {
  avatarColourFor,
  AVATAR_COLOURS,
  buildBoardView,
  buildNewXpChip,
  buildNudge,
  detectPlaceChange,
  emptySourceTotals,
  findPassedRow,
  initialOf,
  maskIdentifier,
  MEDAL_COLOURS,
  ordinal,
  parseLeaderboard,
  placeChangeAnnouncement,
  rowLabel,
  schoolYearStart,
  TOP_LIST_SIZE,
  type LeaderboardData,
  type LeaderboardRow,
  type SeenBoard,
} from '../features/leaderboard/leaderboardLogic';

const row = (place: number, xp: number, extra: Partial<LeaderboardRow> = {}): LeaderboardRow => ({
  place,
  name: `Student ${place}`,
  xp,
  me: false,
  key: `key${place}`,
  avatarId: null,
  colorId: null,
  ...extra,
});

// What the server sends for a student in 6th place: the top three plus places 4 to 8.
const boardFor = (mePlace: number | null, rows: LeaderboardRow[]): LeaderboardData => ({
  scope: 'week',
  weekStart: '2026-10-26',
  total: 40,
  hidden: false,
  mePlace,
  rows,
});

describe('maskIdentifier', () => {
  it.each([
    ['elenajeanney26gmail.com', 'E•••'],
    ['jean.dupont@orange.fr', 'J•••'],
    ['lea@hotmail.com', 'L•••'],
    ['sam.outlook', 'S•••'],
    ['émile@yahoo.fr', 'É•••'],
    ['PAUL.LAPOSTE', 'P•••'],
    ['marie.fr', 'M•••'],
  ])('hides %s', (name, shown) => {
    expect(maskIdentifier(name)).toBe(shown);
  });

  it.each(['alex', 'valentin.d.2', 'Maël', 'giuliann.bruhl', 'Com', 'frank', 'chloe_comet', 'organ'])('leaves %s as it is', (name) => {
    expect(maskIdentifier(name)).toBe(name);
  });

  it('is applied to every name read from the server', () => {
    const data = parseLeaderboard({
      mePlace: null,
      rows: [
        { place: 1, name: 'elenajeanney26gmail.com', xp: 5 },
        { place: 2, name: 'alex', xp: 4 },
      ],
    });
    expect(data?.rows.map((r) => r.name)).toEqual(['E•••', 'alex']);
  });
});

describe('schoolYearStart', () => {
  it('is 1 September of the year the school year began', () => {
    expect(schoolYearStart(new Date(2026, 9, 29))).toEqual(new Date(2026, 8, 1));
    expect(schoolYearStart(new Date(2026, 8, 1))).toEqual(new Date(2026, 8, 1));
    expect(schoolYearStart(new Date(2027, 7, 31))).toEqual(new Date(2026, 8, 1));
    expect(schoolYearStart(new Date(2027, 0, 5))).toEqual(new Date(2026, 8, 1));
  });
});

describe('ordinal', () => {
  it.each([
    [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'],
    [21, '21st'], [22, '22nd'], [23, '23rd'], [101, '101st'], [111, '111th'],
  ])('%i is %s', (value, expected) => {
    expect(ordinal(value)).toBe(expected);
  });
});

describe('parseLeaderboard', () => {
  it('reads a well-formed answer and sorts by place', () => {
    const data = parseLeaderboard({
      scope: 'week',
      weekStart: '2026-10-26',
      total: 12,
      hidden: false,
      mePlace: 2,
      rows: [
        { place: 2, name: 'Bo', xp: 80, me: true, key: 'b' },
        { place: 1, name: 'Al', xp: 90, me: false, key: 'a' },
      ],
    });
    expect(data?.rows.map((r) => r.name)).toEqual(['Al', 'Bo']);
    expect(data?.mePlace).toBe(2);
    expect(data?.total).toBe(12);
  });

  it('drops malformed rows instead of crashing', () => {
    const data = parseLeaderboard({
      rows: [null, 'x', { place: 0, name: 'Zero' }, { place: 3 }, { place: 4, name: '  ', xp: -5 }],
    });
    expect(data?.rows).toEqual([{ place: 4, name: '?', xp: 0, me: false, key: '4', avatarId: null, colorId: null, totalXp: null }]);
  });

  it('reads the school year and all time scopes, and falls back to the week for anything else', () => {
    expect(parseLeaderboard({ scope: 'year', rows: [] })?.scope).toBe('year');
    expect(parseLeaderboard({ scope: 'all', rows: [] })?.scope).toBe('all');
    expect(parseLeaderboard({ scope: 'ever', rows: [] })?.scope).toBe('week');
  });

  it('reads the avatar a student chose, and ignores anything that is not a name', () => {
    const data = parseLeaderboard({
      rows: [
        { place: 1, name: 'A', avatarId: 'avatar-open-book', colorId: 'forest' },
        { place: 2, name: 'B', avatarId: 7, colorId: '' },
        { place: 3, name: 'C' },
      ],
    });
    expect(data?.rows.map((r) => [r.avatarId, r.colorId])).toEqual([
      ['avatar-open-book', 'forest'],
      [null, null],
      [null, null],
    ]);
  });

  it('returns null for something that is not an object', () => {
    expect(parseLeaderboard(null)).toBeNull();
    expect(parseLeaderboard('nope')).toBeNull();
  });

  it('treats a missing place as "not on the board"', () => {
    expect(parseLeaderboard({ rows: [], mePlace: null })?.mePlace).toBeNull();
  });
});

describe('buildBoardView', () => {
  const rows = [
    row(1, 500), row(2, 400), row(3, 300),
    row(4, 250), row(5, 220), row(6, 200, { me: true, name: 'me' }), row(7, 190), row(8, 150),
  ];

  it('centres the near-you list on the student, two above and two below', () => {
    const view = buildBoardView(boardFor(6, rows));
    expect(view.podium.map((r) => r.place)).toEqual([1, 2, 3]);
    expect(view.nearYou.map((r) => r.place)).toEqual([4, 5, 6, 7, 8]);
    expect(view.me?.place).toBe(6);
    expect(view.meOnPodium).toBe(false);
  });

  it('never repeats someone who is on the podium', () => {
    const fifth = buildBoardView(boardFor(5, [
      row(1, 500), row(2, 400), row(3, 300), row(4, 250), row(5, 220, { me: true }), row(6, 200), row(7, 190),
    ]));
    expect(fifth.nearYou.map((r) => r.place)).toEqual([4, 5, 6, 7]);
  });

  it('hides the list and flags the podium when the student is in the top three', () => {
    const view = buildBoardView(boardFor(2, [
      row(1, 500), row(2, 400, { me: true }), row(3, 300), row(4, 250),
    ]));
    expect(view.nearYou).toEqual([]);
    expect(view.meOnPodium).toBe(true);
  });

  it('only shows what the student is near when they are last', () => {
    const view = buildBoardView(boardFor(40, [
      row(1, 500), row(2, 400), row(3, 300), row(38, 20), row(39, 10), row(40, 5, { me: true }),
    ]));
    expect(view.nearYou.map((r) => r.place)).toEqual([38, 39, 40]);
  });

  describe('the top list', () => {
    const many = [
      ...Array.from({ length: 22 }, (_, i) => row(i + 1, 1000 - i)),
      row(40, 5, { me: true }),
    ];

    it('holds the first twenty places, and the student below them is shown on their own', () => {
      const view = buildBoardView(boardFor(40, many));
      expect(view.topList.map((r) => r.place)).toEqual(Array.from({ length: TOP_LIST_SIZE }, (_, i) => i + 1));
      expect(view.meBelowTop?.place).toBe(40);
    });

    it('has no separate row for a student who is already in it', () => {
      const view = buildBoardView(boardFor(6, [row(1, 500), row(2, 400), row(3, 300), row(4, 250), row(5, 220), row(6, 200, { me: true })]));
      expect(view.topList.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(view.meBelowTop).toBeNull();
    });
  });

  it('shows no list at all for a student who is not on the board', () => {
    const view = buildBoardView(boardFor(null, [row(1, 500), row(2, 400), row(3, 300)]));
    expect(view.nearYou).toEqual([]);
    expect(view.me).toBeNull();
  });
});

describe('buildNudge', () => {
  const rows = [row(1, 500), row(2, 400), row(3, 300), row(4, 250), row(5, 220, { me: true })];

  it('names the person one place above and the gap to them', () => {
    expect(buildNudge(boardFor(5, rows))).toEqual({ gap: 30, name: 'Student 4' });
  });

  it('says nothing to the leader', () => {
    expect(buildNudge(boardFor(1, [row(1, 500, { me: true }), row(2, 400)]))).toBeNull();
  });

  it('says nothing when the student is not on the board', () => {
    expect(buildNudge(boardFor(null, rows))).toBeNull();
  });

  it('never reports a negative gap', () => {
    const tied = boardFor(2, [row(1, 100), row(2, 100, { me: true })]);
    expect(buildNudge(tied)?.gap).toBe(0);
  });
});

describe('the podium medals', () => {
  it('gives each place its own colour, gold first', () => {
    const fills = [1, 2, 3].map((place) => MEDAL_COLOURS[place as 1 | 2 | 3].fill);
    expect(new Set(fills).size).toBe(3);
    expect(fills[0]).toBe('#F0BE2B');
  });

  it('keeps the text readable on each colour', () => {
    // WCAG contrast ratio of the text colour on the bar, at least 4.5 for normal text.
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    ([1, 2, 3] as const).forEach((place) => {
      const { fill, ink } = MEDAL_COLOURS[place];
      const [light, dark] = [luminance(fill), luminance(ink)].sort((a, b) => b - a);
      expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
    });
  });
});

describe('avatars and labels', () => {
  it('gives the same student the same colour every time, from the palette', () => {
    expect(avatarColourFor('abc12345')).toBe(avatarColourFor('abc12345'));
    expect(AVATAR_COLOURS).toContain(avatarColourFor('zzz'));
  });

  it('uses the first letter, upper-cased', () => {
    expect(initialOf(' émile')).toBe('É');
    expect(initialOf('')).toBe('?');
  });

  it('builds the spoken label for a row', () => {
    expect(rowLabel(row(6, 200, { me: true }))).toBe('6th place, You, 200 XP');
    expect(rowLabel(row(7, 190, { name: 'Zoe' }))).toBe('7th place, Zoe, 190 XP');
  });
});

describe('what changed since the last visit', () => {
  const seen = (overrides: Partial<SeenBoard> = {}): SeenBoard => ({
    weekStart: '2026-10-26',
    xp: 160,
    sources: { ...emptySourceTotals(), grammar: 100, vocabulary: 60 },
    place: 7,
    ...overrides,
  });

  const current = (sources: Partial<ReturnType<typeof emptySourceTotals>>) => {
    const totals = { ...emptySourceTotals(), grammar: 100, vocabulary: 60, ...sources };
    return {
      weekStart: '2026-10-26',
      xp: totals.grammar + totals.vocabulary + totals.bonus + totals.other,
      sources: totals,
    };
  };

  it('shows the amount and the one source it came from', () => {
    expect(buildNewXpChip(seen(), current({ grammar: 140 }))).toEqual({ amount: 40, label: 'Grammar' });
    expect(buildNewXpChip(seen(), current({ bonus: 20 }))).toEqual({ amount: 20, label: 'Bonus day' });
  });

  it('calls it Mixed when several sources earned something', () => {
    expect(buildNewXpChip(seen(), current({ grammar: 130, vocabulary: 80 }))).toEqual({ amount: 50, label: 'Mixed' });
  });

  it('shows nothing on the first visit, in a new week, or without new XP', () => {
    expect(buildNewXpChip(null, current({}))).toBeNull();
    expect(buildNewXpChip(seen({ weekStart: '2026-10-19' }), current({ grammar: 140 }))).toBeNull();
    expect(buildNewXpChip(seen(), current({}))).toBeNull();
  });

  it('detects a change of place within the same week only', () => {
    expect(detectPlaceChange(seen(), '2026-10-26', 6)).toEqual({ from: 7, to: 6, direction: 'up' });
    expect(detectPlaceChange(seen(), '2026-10-26', 9)).toEqual({ from: 7, to: 9, direction: 'down' });
    expect(detectPlaceChange(seen(), '2026-10-26', 7)).toBeNull();
    expect(detectPlaceChange(seen(), '2026-11-02', 3)).toBeNull();
    expect(detectPlaceChange(null, '2026-10-26', 3)).toBeNull();
    expect(detectPlaceChange(seen({ place: null }), '2026-10-26', 3)).toBeNull();
  });

  it('announces the move', () => {
    expect(placeChangeAnnouncement({ from: 7, to: 6, direction: 'up' })).toBe('You moved up to 6th');
    expect(placeChangeAnnouncement({ from: 6, to: 8, direction: 'down' })).toBe('You moved down to 8th');
  });

  describe('the row that was passed', () => {
    const rows = [
      row(1, 500), row(2, 400), row(3, 300),
      row(4, 250), row(5, 220), row(6, 200, { me: true }), row(7, 190), row(8, 150),
    ];
    const view = buildBoardView(boardFor(6, rows));

    it('is the row now directly below the student, when they moved up', () => {
      expect(findPassedRow(view, { from: 7, to: 6, direction: 'up' })?.place).toBe(7);
    });

    it('is nothing when they moved down, or nothing changed', () => {
      expect(findPassedRow(view, { from: 5, to: 6, direction: 'down' })).toBeNull();
      expect(findPassedRow(view, null)).toBeNull();
    });

    it('is nothing when the student is on the podium', () => {
      const podiumView = buildBoardView(boardFor(3, [row(1, 500), row(2, 400), row(3, 300, { me: true }), row(4, 250)]));
      expect(findPassedRow(podiumView, { from: 4, to: 3, direction: 'up' })).toBeNull();
    });
  });
});
