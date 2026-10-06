import { act, renderHook } from '@testing-library/react-native';

// A student who has seen nothing: the stored list is empty (null). The badges must still appear, but
// only once that (empty) list has loaded.
let resolveStorage: (value: string | null) => void = () => {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => new Promise((resolve) => { resolveStorage = resolve; })),
  setItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('../content/lessons/lessonHighlights.json', () => ({
  vocabulary: { '1': { kind: 'new', since: '2026-09-01' } },
  grammar: {},
}));

import {
  getLessonHighlightKind,
  getSectionHighlightKind,
  useSeenLessonHighlights,
} from '../features/shared/lessonHighlights';

const day = Date.parse('2026-09-02');

describe('badges for a student who has seen nothing', () => {
  it('appear once the empty list has loaded, not before', async () => {
    const { result } = renderHook(() => useSeenLessonHighlights());
    expect(getLessonHighlightKind('vocabulary', { id: '1' }, result.current, day)).toBeUndefined();

    await act(async () => {
      resolveStorage(null);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getLessonHighlightKind('vocabulary', { id: '1' }, result.current, day)).toBe('new');
    expect(getSectionHighlightKind('vocabulary', result.current, day)).toBe('new');
  });

});
