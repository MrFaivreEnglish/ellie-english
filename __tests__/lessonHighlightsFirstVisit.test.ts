jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

jest.mock('../content/lessons/lessonHighlights.json', () => ({
  vocabulary: {
    '1': { kind: 'new', since: '2026-09-01' },
    '2': { kind: 'updated', since: '2026-09-01' },
    '3': { kind: 'updated', since: '2026-09-10' },
  },
  grammar: {},
}));

import { getLessonHighlightKind, setFirstVisitDay } from '../features/shared/lessonHighlights';

const day = Date.parse('2026-09-12');

describe('a student who started after a lesson was updated', () => {
  it('sees no "Updated" badge for changes made before the first visit', () => {
    setFirstVisitDay('2026-09-05');
    expect(getLessonHighlightKind('vocabulary', { id: '1' }, {}, day)).toBe('new');
    expect(getLessonHighlightKind('vocabulary', { id: '2' }, {}, day)).toBeUndefined();
    expect(getLessonHighlightKind('vocabulary', { id: '3' }, {}, day)).toBe('updated');
  });
});
