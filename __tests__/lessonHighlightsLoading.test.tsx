import { act, renderHook } from '@testing-library/react-native';

// The stored list of "already seen" lessons loads late; the badges must not flash before it does.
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

describe('badges while the seen list is loading', () => {
  it('stay hidden until it has loaded, then show only what is still unseen', async () => {
    const { result } = renderHook(() => useSeenLessonHighlights());

    // Not loaded yet: nothing is badged, however new the lesson is.
    expect(getLessonHighlightKind('vocabulary', { id: '1' }, result.current, day)).toBeUndefined();
    expect(getSectionHighlightKind('vocabulary', result.current, day)).toBeUndefined();

    // The student had already opened lesson 1 earlier: it must never flash a badge.
    await act(async () => {
      resolveStorage(JSON.stringify({ 'vocabulary:1': '2026-09-02' }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getLessonHighlightKind('vocabulary', { id: '1' }, result.current, day)).toBeUndefined();
    expect(getSectionHighlightKind('vocabulary', result.current, day)).toBeUndefined();
  });
});
