import {
  climbStickerLabel,
  formatCount,
  formatOrdinal,
  lastWeekRowLabel,
  parseWeekResults,
  placesClimbed,
  shouldShowWeekResults,
  weekResultsAnnouncement,
  weekResultsKind,
  xpLine,
  type WeekResults,
} from '../features/leaderboard/weekResultsLogic';

const results = (overrides: Partial<WeekResults> = {}): WeekResults => ({
  weekStart: '2026-11-09',
  hidden: false,
  place: 1204,
  xp: 1200,
  total: 2480,
  previousPlace: 1300,
  top: [],
  ...overrides,
});

describe('numbers and places', () => {
  it('writes thousands separators', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1204)).toBe('1,204');
    expect(formatCount(27713)).toBe('27,713');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('writes ordinals', () => {
    const cases: Array<[number, string]> = [
      [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'],
      [21, '21st'], [22, '22nd'], [101, '101st'], [111, '111th'], [112, '112th'], [1204, '1,204th'],
    ];
    cases.forEach(([n, text]) => expect(formatOrdinal(n)).toBe(text));
  });

  it('writes the copy', () => {
    expect(climbStickerLabel(96)).toBe('▲ Up 96 places');
    expect(climbStickerLabel(1)).toBe('▲ Up 1 place');
    expect(xpLine(results())).toBe('1,200 XP · out of 2,480 students');
    expect(lastWeekRowLabel(1204)).toBe('Last week: 1,204th');
  });
});

describe('which screen', () => {
  it('gives the podium the medal screen and everyone else the climb screen', () => {
    expect(weekResultsKind(1)).toBe('medal');
    expect(weekResultsKind(3)).toBe('medal');
    expect(weekResultsKind(4)).toBe('climb');
  });

  it('counts a climb only when the student moved up', () => {
    expect(placesClimbed(results())).toBe(96);
    expect(placesClimbed(results({ previousPlace: 1204 }))).toBeNull();
    expect(placesClimbed(results({ previousPlace: 1100 }))).toBeNull();
    expect(placesClimbed(results({ previousPlace: null }))).toBeNull();
  });
});

describe('when it shows', () => {
  it('shows once per week to a ranked student', () => {
    expect(shouldShowWeekResults(results(), null)).toBe(true);
    expect(shouldShowWeekResults(results(), '2026-11-02')).toBe(true);
    expect(shouldShowWeekResults(results(), '2026-11-09')).toBe(false);
  });

  it('never shows a week before the first week with results', () => {
    expect(shouldShowWeekResults(results({ weekStart: '2026-11-02' }), null)).toBe(false);
    expect(shouldShowWeekResults(results({ weekStart: '2026-11-16' }), '2026-11-09')).toBe(true);
  });

  it('stays away from students with no XP, hidden students and students with no finished week', () => {
    expect(shouldShowWeekResults(results({ xp: 0, place: null }), null)).toBe(false);
    expect(shouldShowWeekResults(results({ hidden: true }), null)).toBe(false);
    expect(shouldShowWeekResults(results({ place: null }), null)).toBe(false);
    expect(shouldShowWeekResults(null, null)).toBe(false);
  });
});

describe('screen reader sentence', () => {
  it('reads the climb as one sentence', () => {
    expect(weekResultsAnnouncement(results())).toBe(
      'Week finished. You placed 1,204th out of 2,480 students with 1,200 XP, up 96 places.'
    );
    expect(weekResultsAnnouncement(results({ previousPlace: 1100 }))).toBe(
      'Week finished. You placed 1,204th out of 2,480 students with 1,200 XP.'
    );
  });

  it('reads the podium as one sentence', () => {
    expect(weekResultsAnnouncement(results({ place: 1, xp: 27713 }))).toBe(
      'You finished 1st out of 2,480 students with 27,713 XP.'
    );
  });
});

describe('parseWeekResults', () => {
  it('reads the server answer and drops what it cannot use', () => {
    const parsed = parseWeekResults({
      weekStart: '2026-11-09',
      hidden: false,
      place: '12',
      xp: 300,
      total: 40,
      previousPlace: null,
      top: [
        { place: 2, name: 'Bob', xp: 500, key: 'b', me: false, avatarId: null, colorId: null },
        { place: 1, name: 'Maël', xp: 900, key: 'a', me: false, avatarId: 'avatar-x', colorId: 'ocean' },
        { place: 9, name: 'Nope', xp: 1 },
        null,
      ],
    });
    expect(parsed).toMatchObject({ place: 12, xp: 300, total: 40, previousPlace: null });
    expect(parsed?.top.map((row) => row.name)).toEqual(['Maël', 'Bob']);
    expect(parseWeekResults({ place: 3 })).toBeNull();
    expect(parseWeekResults(null)).toBeNull();
  });
});
