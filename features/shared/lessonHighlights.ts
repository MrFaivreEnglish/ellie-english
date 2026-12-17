import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LESSON_BADGES_CLEARED_ON,
  LESSON_HIGHLIGHT_DAYS,
  lessonHighlights,
  type LessonHighlightKind,
  type LessonHighlightSection,
} from '../../content/lessons/lessonHighlights';

export type { LessonHighlightKind, LessonHighlightSection };

// A lesson written in Studio has isCustom and the date it was made. replacesLesson: it is one of Ellie's lessons,
// edited in Studio. inApp: it is a lesson written in Studio and since promoted into the app.
type HighlightableLesson =
  | { id?: string | number; isCustom?: boolean; createdAt?: string; replacesLesson?: boolean; inApp?: boolean }
  | null
  | undefined;

// "section:id" -> date (YYYY-MM-DD) the student opened that lesson while it was highlighted.
type SeenHighlights = Record<string, string>;

const STORAGE_KEY = 'lessonHighlightsSeen:v1';
const DAY_MS = 24 * 60 * 60 * 1000;

// Until the stored list of seen lessons has been read, no badge is shown: showing them first and
// taking them away a moment later made the badges flash on every launch.
const NOT_LOADED: SeenHighlights = Object.freeze({});
let seen: SeenHighlights = NOT_LOADED;
// Lessons opened before the stored list finished loading; merged in when it does.
let seenBeforeLoad: SeenHighlights = {};
let loadStarted = false;
const listeners = new Set<() => void>();
// A student who started using Ellie after a lesson was updated never saw the old version.
let firstVisitDay: string | null = null;

const emit = () => listeners.forEach((listener) => listener());

const ensureLoaded = () => {
  if (loadStarted) return;
  loadStarted = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? (parsed as SeenHighlights) : {};
    })
    .catch(() => ({} as SeenHighlights))
    .then((stored) => {
      const hadNewMarks = Object.keys(seenBeforeLoad).length > 0;
      // Anything marked seen before the load finished wins over the stored copy.
      seen = { ...stored, ...seenBeforeLoad };
      seenBeforeLoad = {};
      emit();
      if (hadNewMarks) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seen)).catch(() => {});
    });
};

const subscribe = (listener: () => void) => {
  ensureLoaded();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const getSnapshot = () => seen;

const isActive = (since: string, now: number) => {
  const start = Date.parse(since);
  // Dates are YYYY-MM-DD, so they compare as text.
  return !Number.isNaN(start) && since > LESSON_BADGES_CLEARED_ON && now - start <= LESSON_HIGHLIGHT_DAYS * DAY_MS;
};

const kindFor = (
  section: LessonHighlightSection,
  id: string,
  seenMap: SeenHighlights,
  now: number
): LessonHighlightKind | undefined => {
  if (seenMap === NOT_LOADED) return undefined;
  return computeKind(section, id, seenMap, now);
};

const computeKind = (
  section: LessonHighlightSection,
  id: string,
  seenMap: SeenHighlights,
  now: number
): LessonHighlightKind | undefined => {
  const highlight = lessonHighlights[section]?.[id];
  if (!highlight || !isActive(highlight.since, now)) return undefined;
  if (highlight.kind === 'updated' && firstVisitDay && highlight.since <= firstVisitDay) return undefined;

  // ISO dates compare correctly as strings.
  const seenOn = seenMap[`${section}:${id}`];
  if (seenOn && seenOn >= highlight.since) return undefined;

  return highlight.kind;
};

// A lesson written in Studio is new for the days after it was made, until the student opens it. It carries its own
// date, so it shows at once, without an update of the app. A copy of one of Ellie's lessons is that lesson edited, and
// a promoted one is already flagged by the update that carried it: neither is new because of its date.
const customKind = (
  section: LessonHighlightSection,
  lesson: NonNullable<HighlightableLesson>,
  seenMap: SeenHighlights,
  now: number
): LessonHighlightKind | undefined => {
  if (lesson.replacesLesson || lesson.inApp || typeof lesson.createdAt !== 'string') return undefined;
  // The day it was made, like the day a lesson is seen: both are YYYY-MM-DD, so they compare as text.
  const since = lesson.createdAt.slice(0, 10);
  if (!isActive(since, now)) return undefined;

  const seenOn = seenMap[`${section}:${String(lesson.id)}`];
  return seenOn && seenOn >= since ? undefined : 'new';
};

const lessonKind = (
  section: LessonHighlightSection,
  lesson: NonNullable<HighlightableLesson>,
  seenMap: SeenHighlights,
  now: number
): LessonHighlightKind | undefined => {
  const id = String(lesson.id);
  if (!lesson.isCustom) return computeKind(section, id, seenMap, now);
  // A Studio lesson that merely shares an id with a flagged lesson is not that lesson, unless it is that lesson.
  return customKind(section, lesson, seenMap, now) ?? (lesson.replacesLesson || lesson.inApp ? computeKind(section, id, seenMap, now) : undefined);
};

export const getLessonHighlightKind = (
  section: LessonHighlightSection,
  lesson: HighlightableLesson,
  seenMap: SeenHighlights = seen,
  now = Date.now()
): LessonHighlightKind | undefined => {
  if (!lesson || lesson.id == null || seenMap === NOT_LOADED) return undefined;
  return lessonKind(section, lesson, seenMap, now);
};

// The badge a whole section (a tab, a home tile) should show: "new" beats "updated".
// visibleIds: the lessons this Ellie shows (a teacher's version has only some of them). A tile must not
// say "New" because of a lesson the student cannot open. null = every lesson (the original Ellie).
// lessonsFromStudio: the lessons written in Studio that this Ellie shows, which carry their own dates.
export const getSectionHighlightKind = (
  section: LessonHighlightSection,
  seenMap: SeenHighlights = seen,
  now = Date.now(),
  visibleIds: ReadonlySet<string> | null = null,
  lessonsFromStudio: HighlightableLesson[] = []
): LessonHighlightKind | undefined => {
  const kinds = [
    ...Object.keys(lessonHighlights[section] ?? {})
      .filter((id) => !visibleIds || visibleIds.has(id))
      .map((id) => kindFor(section, id, seenMap, now)),
    ...lessonsFromStudio.map((lesson) => getLessonHighlightKind(section, lesson, seenMap, now)),
  ];
  return kinds.includes('new') ? 'new' : kinds.includes('updated') ? 'updated' : undefined;
};

export const markLessonHighlightSeen = (section: LessonHighlightSection, lesson: HighlightableLesson) => {
  ensureLoaded();
  if (!lesson || lesson.id == null) return;
  const key = `${section}:${String(lesson.id)}`;
  const today = new Date().toISOString().slice(0, 10);

  if (seen === NOT_LOADED) {
    // The stored list is still loading: keep the mark, it is merged and saved when the load ends.
    if (!lessonKind(section, lesson, seenBeforeLoad, Date.now())) return;
    seenBeforeLoad = { ...seenBeforeLoad, [key]: today };
    return;
  }

  if (!lessonKind(section, lesson, seen, Date.now())) return;
  seen = { ...seen, [key]: today };
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seen)).catch(() => {
    // Not critical: the badge just shows again next launch.
  });
};

export const setFirstVisitDay = (day: string) => {
  if (firstVisitDay === day) return;
  firstVisitDay = day;
  if (seen === NOT_LOADED) return;
  seen = { ...seen };
  emit();
};

// Re-renders the caller whenever a lesson is marked seen anywhere in the app.
export const useSeenLessonHighlights = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
