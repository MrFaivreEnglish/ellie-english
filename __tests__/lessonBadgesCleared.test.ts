jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

jest.mock('../content/lessons/lessonHighlights.json', () => ({
  clearedOn: '2026-12-09',
  vocabulary: {
    old: { kind: 'new', since: '2026-12-01' },
    today: { kind: 'updated', since: '2026-12-09' },
    later: { kind: 'updated', since: '2026-12-15' },
  },
}));

import { getLessonHighlightKind } from '../features/shared/lessonHighlights';

const now = Date.parse('2026-12-20');

describe('clearing every badge', () => {
  it('hides badges dated on or before the day they were cleared', () => {
    expect(getLessonHighlightKind('vocabulary', { id: 'old' }, {}, now)).toBeUndefined();
    expect(getLessonHighlightKind('vocabulary', { id: 'today' }, {}, now)).toBeUndefined();
  });

  it('shows badges from later updates', () => {
    expect(getLessonHighlightKind('vocabulary', { id: 'later' }, {}, now)).toBe('updated');
  });

  it('also clears Studio lessons made by then, but not newer ones', () => {
    const studio = (id: string, day: string) => ({ id, isCustom: true, createdAt: `${day}T10:00:00.000Z` });
    expect(getLessonHighlightKind('grammar', studio('a', '2026-12-05'), {}, now)).toBeUndefined();
    expect(getLessonHighlightKind('grammar', studio('b', '2026-12-12'), {}, now)).toBe('new');
  });
});
