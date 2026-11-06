jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

// What the last update of the app flagged: vocabulary lesson 1 is new, 2 and grammar lesson 1 are updated.
jest.mock('../content/lessons/lessonHighlights.json', () => ({
  vocabulary: {
    '1': { kind: 'new', since: '2026-09-01' },
    '2': { kind: 'updated', since: '2026-09-01' },
  },
  grammar: {
    '1': { kind: 'updated', since: '2026-09-01' },
  },
}));

import { getLessonHighlightKind, getSectionHighlightKind, markLessonHighlightSeen } from '../features/shared/lessonHighlights';

const DAY = 24 * 60 * 60 * 1000;
const made = Date.parse('2026-10-10');

// A lesson written in Studio, made on the given day.
const lesson = (extra: object = {}, day = '2026-10-10') => ({ id: 'gram-1', isCustom: true, createdAt: `${day}T10:20:30.000Z`, ...extra });

describe('lessons written in Studio', () => {
  it('are new for 30 days after they were made, in grammar and in vocabulary', () => {
    expect(getLessonHighlightKind('grammar', lesson(), {}, made + DAY)).toBe('new');
    expect(getLessonHighlightKind('vocabulary', lesson({ id: 'pack-1' }), {}, made + DAY)).toBe('new');
    expect(getLessonHighlightKind('grammar', lesson(), {}, made + 29 * DAY)).toBe('new');
    expect(getLessonHighlightKind('grammar', lesson(), {}, made + 31 * DAY)).toBeUndefined();
  });

  it('are not new without a date, with a date that is not one, or before they were made', () => {
    expect(getLessonHighlightKind('grammar', { id: 'gram-1', isCustom: true }, {}, made + DAY)).toBeUndefined();
    expect(getLessonHighlightKind('grammar', lesson({ createdAt: 'yesterday' }), {}, made + DAY)).toBeUndefined();
    expect(getLessonHighlightKind('grammar', lesson(), {}, made - 40 * DAY)).toBe('new');
  });

  it('stop being new once the student has opened them, even on the day they were made', () => {
    expect(getLessonHighlightKind('grammar', lesson(), { 'grammar:gram-1': '2026-10-11' }, made + DAY)).toBeUndefined();
    expect(getLessonHighlightKind('grammar', lesson(), { 'grammar:gram-1': '2026-10-10' }, made + DAY)).toBeUndefined();
    // Seen before it was made (an older lesson that had the same id): still new.
    expect(getLessonHighlightKind('grammar', lesson(), { 'grammar:gram-1': '2026-10-01' }, made + DAY)).toBe('new');
    // Seen in the other section only.
    expect(getLessonHighlightKind('grammar', lesson(), { 'vocabulary:gram-1': '2026-10-11' }, made + DAY)).toBe('new');
  });

  it('are not taken for a flagged lesson just because they share its id', () => {
    expect(getLessonHighlightKind('vocabulary', { id: '1', isCustom: true }, {}, Date.parse('2026-09-02'))).toBeUndefined();
    expect(getLessonHighlightKind('vocabulary', lesson({ id: '1', createdAt: '2020-01-01T00:00:00Z' }), {}, Date.parse('2026-09-02'))).toBeUndefined();
  });

  it('keep the flags of the lesson they stand for: an edited copy of one of Ellie’s lessons, or a promoted lesson', () => {
    // Edited, not new: its own date does not count (the flag of the lesson it replaces is over by October)...
    expect(getLessonHighlightKind('grammar', lesson({ id: '1', replacesLesson: true }), {}, made + DAY)).toBeUndefined();
    // ...while that flag still counts when it is active.
    expect(getLessonHighlightKind('grammar', lesson({ id: '1', replacesLesson: true }, '2026-09-02'), {}, Date.parse('2026-09-03'))).toBe('updated');
    expect(getLessonHighlightKind('grammar', lesson({ id: 'gram-7', replacesLesson: true }), {}, made + DAY)).toBeUndefined();
    // Promoted: the update flagged it; the day the app started is not the day it was made.
    expect(getLessonHighlightKind('vocabulary', lesson({ id: '1', inApp: true }), {}, Date.parse('2026-09-02'))).toBe('new');
    expect(getLessonHighlightKind('grammar', lesson({ id: 'gram-9', inApp: true }), {}, made + DAY)).toBeUndefined();
  });

  it('badge a section, and only when the lessons are given', () => {
    // Grammar lesson 1 is only "updated"; a lesson made in Studio makes the tile "new".
    expect(getSectionHighlightKind('grammar', {}, made + DAY, null, [lesson()])).toBe('new');
    expect(getSectionHighlightKind('grammar', {}, made + DAY, null)).toBeUndefined();
    expect(getSectionHighlightKind('grammar', { 'grammar:gram-1': '2026-10-11' }, made + DAY, null, [lesson()])).toBeUndefined();
    expect(getSectionHighlightKind('vocabulary', { 'vocabulary:1': '2026-10-11' }, Date.parse('2026-09-02'), null, [lesson({ id: 'pack-2', createdAt: '2026-09-02T00:00:00Z' }, '2026-09-02')])).toBe('new');
  });

  it('are marked seen when opened', async () => {
    jest.useFakeTimers().setSystemTime(made + DAY);
    markLessonHighlightSeen('grammar', lesson({ id: 'gram-5' }));
    // The stored list of seen lessons loads first; marks are applied once it has.
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    expect(getLessonHighlightKind('grammar', lesson({ id: 'gram-5' }))).toBeUndefined();
    expect(getLessonHighlightKind('grammar', lesson({ id: 'gram-6' }))).toBe('new');
    jest.useRealTimers();
  });
});
