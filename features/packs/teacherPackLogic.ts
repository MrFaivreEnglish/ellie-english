import type { Word } from '../../types/VocabularyTypes';
import type { CustomGrammarLesson } from '../grammar/customGrammar';
import type { BuiltInEdits } from '../lessons/builtInEditsSchema';

export type TeacherLesson = {
  id: string;
  title: string;
  category: string;
  flashcards: Word[];
  description?: string;
  // Both optional: a lesson works with words alone.
  thumbnailUrl?: string;
  imageUrl?: string;
  // 1 to 3 stars, like the built-in lessons. Empty = no rating.
  difficulty?: number;
  createdAt?: string;
};

export type TeacherChapter = {
  id: string;
  categoryTitle: string;
  title: string;
  url: string;
  // The lessons from the app to revise with the chapter: vocabulary (library or own) and grammar.
  // They fill the Vocabulary and Grammar columns of the chapter card; the url above is the web
  // page (for example a Digipad) the chapter's main button opens.
  appLinks?: Array<{ target: 'vocabulary' | 'grammar'; lessonTitle: string; lessonId?: string }>;
  // Kept from the original Ellie so editing a chapter never changes its level's look.
  categoryIcon?: string;
  categoryColor?: string;
  // Place within its level (1, 2, 3...), so students see chapters in the teacher's order.
  position?: number;
  createdAt?: string;
};

// Everything a teacher edits for one class; "dirty" means the draft differs from what was published.
export type PackDraft = {
  name: string;
  welcome: string;
  // The badge on the pictures of the teacher's own lessons: on by default, with this name
  // (empty = the teacher's own name). Mr Faivre's library lessons keep his badge.
  showCredit: boolean;
  creditName: string;
  libraryIds: string[];
  lessons: TeacherLesson[];
  chapters: TeacherChapter[];
  hiddenGrammarTopics: string[];
  // Single grammar lessons switched off inside topics that stay on (by lesson id).
  hiddenGrammarLessons: string[];
  // The original Ellie only (the owner): grammar lessons written in Studio, and the edits made to what is
  // built into the app (hidden, renamed, words fixed, chapters re-linked).
  grammarLessons?: CustomGrammarLesson[];
  builtInEdits?: BuiltInEdits;
};

// One word per line; the translation follows a tab (spreadsheet paste), a semicolon or a comma.
// Only the first separator splits the line, so a translation may itself contain commas
// ("peas<tab>pois, petits pois"). A tab wins over a semicolon, a semicolon over a comma.
// A line starting with # opens a titled group ("# Hobbies"); the words under it belong to that group.
export const parseWordList = (text: string): Word[] => {
  let group = '';
  const words: Word[] = [];

  text.split(/\r?\n/).forEach((line) => {
    const heading = line.match(/^\s*#+\s*(.*)$/);
    if (heading) {
      group = heading[1].trim().slice(0, 60);
      return;
    }
    const separator = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const at = line.indexOf(separator);
    if (at < 0) return;
    const english = line.slice(0, at).trim();
    const french = line.slice(at + 1).trim();
    if (english && french) words.push(group ? { english, french, group } : { english, french });
  });

  return words;
};

// A line of a word list that will not be shown to students, and why.
export type WordLineProblem = { line: number; text: string; reason: 'noFrench' | 'noEnglish' };

// The lines parseWordList drops without a word: no separator, or nothing on one side of it. Titled-group lines
// (# ...) and blank lines are fine. Line numbers start at 1, like the text box's own.
export const wordListProblems = (text: string): WordLineProblem[] => {
  const problems: WordLineProblem[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim() || /^\s*#+/.test(line)) return;
    const separator = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const at = line.indexOf(separator);
    const english = at < 0 ? line.trim() : line.slice(0, at).trim();
    const french = at < 0 ? '' : line.slice(at + 1).trim();
    if (english && french) return;
    problems.push({ line: index + 1, text: (english || line).trim().slice(0, 40), reason: english ? 'noFrench' : 'noEnglish' });
  });
  return problems;
};

// The words in the order and groups the students see them: titled groups first as written, words with no group
// together (under "" when there is no titled group at all).
export const groupWords = (words: Word[]): Array<{ name: string; words: Word[] }> => {
  const groups = new Map<string, Word[]>();
  words.forEach((word) => {
    const name = word.group ?? '';
    groups.set(name, [...(groups.get(name) ?? []), word]);
  });
  return [...groups.entries()].map(([name, list]) => ({ name, words: list }));
};

// The most lessons one chapter can link to: the server keeps this many and drops the rest.
export const MAX_CHAPTER_LINKS = 12;

// The reverse, for editing a lesson: tab-separated so nothing in a word is ever misread.
// Groups come back as # lines, so editing a lesson shows the same text that made it.
export const wordsToText = (words: Word[]): string => {
  let group = '';
  return words
    .flatMap((word) => {
      const next = (word.group ?? '').trim();
      const line = `${word.english}\t${word.french}`;
      if (next === group) return [line];
      group = next;
      return [`# ${next}`.trimEnd(), line];
    })
    .join('\n');
};

// Library lessons hold either a flat word list or groups of words (categories).
export const countLessonWords = (lesson: { flashcards?: any[] } | null | undefined): number => {
  const cards = lesson?.flashcards;
  if (!Array.isArray(cards) || cards.length === 0) return 0;
  if (Array.isArray(cards[0]?.words)) {
    return cards.reduce((total, group) => total + (Array.isArray(group?.words) ? group.words.length : 0), 0);
  }
  return cards.length;
};

export const makeTeacherLessonId = (now = Date.now()) => `pack-${now}`;
export const makeTeacherChapterId = (now = Date.now()) => `chapter-${now}`;

// The link a teacher sends to students: Ellie's web address plus their code.
export const makeTeacherLink = (baseUrl: string, code: string) =>
  `${baseUrl.replace(/[?#].*$/, '').replace(/\/*$/, '/')}?teacher=${encodeURIComponent(code)}`;

export const isWebUrl = (value: string) => /^https?:\/\/\S+$/i.test(value.trim());

export const toggleLibraryId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];

// "Select all" on a category: clears it if every lesson is already picked, else picks the rest.
export const toggleLibraryCategory = (ids: string[], categoryLessonIds: string[]): string[] => {
  const allPicked = categoryLessonIds.every((id) => ids.includes(id));
  if (allPicked) return ids.filter((id) => !categoryLessonIds.includes(id));
  return [...ids, ...categoryLessonIds.filter((id) => !ids.includes(id))];
};

// Moves one item up (-1) or down (+1); a move past either end changes nothing.
export const moveItem = <T,>(items: T[], index: number, delta: -1 | 1): T[] => {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

// In the original Ellie a chapter's position is its place among the built-in chapters of its
// level (1 to 499 = "put it here"). Chapters added by Studio use 0 or 500 and up: "at the end,
// in this order". Those are the only ones Studio renumbers.
export const APPENDED_BASE = 500;
export type NumberingMode = 'fixed' | 'append';

export const isPinnedChapter = (chapter: TeacherChapter) =>
  typeof chapter.position === 'number' && chapter.position >= 1 && chapter.position < APPENDED_BASE;

// Moves a chapter among the chapters of the same level only, then renumbers.
export const moveChapter = (
  chapters: TeacherChapter[],
  chapterId: string,
  delta: -1 | 1,
  mode: NumberingMode = 'fixed'
): TeacherChapter[] => {
  const index = chapters.findIndex((chapter) => chapter.id === chapterId);
  if (index < 0) return chapters;
  const level = chapters[index].categoryTitle;
  let target = index + delta;
  while (target >= 0 && target < chapters.length && chapters[target].categoryTitle !== level) target += delta;
  if (target < 0 || target >= chapters.length) return chapters;
  const next = [...chapters];
  [next[index], next[target]] = [next[target], next[index]];
  return renumberChapters(next, mode);
};

// 'fixed' (a teacher's Ellie): position = 1, 2, 3... inside each level, following the list.
// 'append' (the original Ellie): only chapters Studio placed at the end are numbered, 500, 501...;
// a chapter pinned to a spot among the built-in ones keeps it.
export const renumberChapters = (chapters: TeacherChapter[], mode: NumberingMode = 'fixed'): TeacherChapter[] => {
  const counters = new Map<string, number>();
  return chapters.map((chapter) => {
    if (mode === 'append' && isPinnedChapter(chapter)) return chapter;
    const ordinal = (counters.get(chapter.categoryTitle) ?? 0) + 1;
    counters.set(chapter.categoryTitle, ordinal);
    const position = mode === 'append' ? APPENDED_BASE + ordinal - 1 : ordinal;
    return chapter.position === position ? chapter : { ...chapter, position };
  });
};

export const renameLevel = (
  chapters: TeacherChapter[],
  from: string,
  to: string,
  mode: NumberingMode = 'fixed'
): TeacherChapter[] =>
  renumberChapters(chapters.map((chapter) => (chapter.categoryTitle === from ? { ...chapter, categoryTitle: to } : chapter)), mode);

// A copy placed right after the original, with its own id so editing one leaves the other alone.
export const duplicateLesson = (
  lessons: TeacherLesson[],
  lessonId: string,
  copySuffix = '(copy)',
  now = Date.now()
): TeacherLesson[] => {
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0) return lessons;
  const original = lessons[index];
  const copy: TeacherLesson = {
    ...original,
    id: makeTeacherLessonId(now),
    title: `${original.title} ${copySuffix}`.slice(0, 120),
    flashcards: original.flashcards.map((word) => ({ ...word })),
    createdAt: new Date(now).toISOString(),
  };
  return [...lessons.slice(0, index + 1), copy, ...lessons.slice(index + 1)];
};

// A library lesson's words, grouped the way the lesson shows them (flat lessons have one group).
export const lessonWordGroups = (lesson: { flashcards?: any[] } | null | undefined): Array<{ category?: string; words: Word[] }> => {
  const cards = lesson?.flashcards;
  if (!Array.isArray(cards) || cards.length === 0) return [];
  if (Array.isArray(cards[0]?.words)) {
    return cards.map((group) => ({ category: group.category, words: Array.isArray(group.words) ? group.words : [] }));
  }
  return [{ words: cards }];
};

const sorted = (values: string[]) => [...values].sort();

// JSON with the keys in a fixed order, so the same content always compares equal.
const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y)))
      : item
  );

export const sameContent = (a: PackDraft, b: PackDraft) =>
  a.name === b.name &&
  a.welcome === b.welcome &&
  a.showCredit === b.showCredit &&
  a.creditName === b.creditName &&
  JSON.stringify(sorted(a.libraryIds)) === JSON.stringify(sorted(b.libraryIds)) &&
  JSON.stringify(sorted(a.hiddenGrammarTopics)) === JSON.stringify(sorted(b.hiddenGrammarTopics)) &&
  JSON.stringify(sorted(a.hiddenGrammarLessons)) === JSON.stringify(sorted(b.hiddenGrammarLessons)) &&
  JSON.stringify(a.lessons) === JSON.stringify(b.lessons) &&
  JSON.stringify(a.chapters) === JSON.stringify(b.chapters) &&
  stableJson(a.grammarLessons ?? []) === stableJson(b.grammarLessons ?? []) &&
  stableJson(a.builtInEdits ?? null) === stableJson(b.builtInEdits ?? null);

// Where one of the owner's lessons stands compared with the copy inside the app (the lessons promoted with
// `npm run promote`, as they were when this Studio was built):
//   liveOnly: students get it from the internet only
//   inApp:    the app has the same lesson, word for word
//   changed:  the app has a lesson with this id, but it was edited in Studio since
export type AppStatus = 'liveOnly' | 'inApp' | 'changed';

// A lesson as the app holds it (bundled JSON) or as Studio edits it; only the fields compared here.
type ComparableLesson = {
  id?: string | number;
  title?: string;
  category?: string;
  description?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  flashcards?: any[];
  difficulty?: number;
};

// Flat words with their group, whether the lesson holds a flat list (Studio) or groups (a promoted file).
// A promoted file puts words that had no group under "Other".
const flatWordsWithGroup = (flashcards: any[] = []) =>
  flashcards
    .flatMap((card) =>
      Array.isArray(card?.words)
        ? card.words.map((word: any) => [String(word?.english ?? '').trim(), String(word?.french ?? '').trim(), String(card.category ?? '').trim()])
        : [[String(card?.english ?? '').trim(), String(card?.french ?? '').trim(), String(card?.group ?? '').trim()]]
    )
    .map(([english, french, group]) => [english, french, group === 'Other' ? '' : group])
    // Words of one group sit together, groups in the order they first appear (as a promoted file lists them).
    .reduce<string[][][]>((groups, word) => {
      const found = groups.find((entry) => entry[0][2] === word[2]);
      if (found) found.push(word);
      else groups.push([word]);
      return groups;
    }, [])
    .flat();

const lessonSignature = (lesson: ComparableLesson) =>
  JSON.stringify([
    (lesson.title ?? '').trim(),
    (lesson.category ?? '').trim() || 'Custom',
    (lesson.description ?? '').trim(),
    (lesson.imageUrl ?? '').trim(),
    (lesson.thumbnailUrl ?? '').trim(),
    flatWordsWithGroup(lesson.flashcards),
    Number(lesson.difficulty) || 0,
  ]);

export const lessonAppStatus = (lesson: TeacherLesson, inApp: ComparableLesson[]): AppStatus => {
  const bundled = inApp.find((item) => String(item.id) === lesson.id);
  if (!bundled) return 'liveOnly';
  return lessonSignature(bundled) === lessonSignature(lesson) ? 'inApp' : 'changed';
};

// For clearing the live list once the app update has gone out: lessons that are identical in the app go,
// the rest stay. Returns how many were removed too.
export const withoutLessonsInApp = (lessons: TeacherLesson[], inApp: ComparableLesson[]) => {
  const kept = lessons.filter((lesson) => lessonAppStatus(lesson, inApp) !== 'inApp');
  return { lessons: kept, removed: lessons.length - kept.length };
};

// ---- What changed since the last publish -------------------------------------------------

export type ChangeCounts = { added: number; edited: number; removed: number };

export type ChangeSummary = {
  vocabulary: ChangeCounts;
  chapters: ChangeCounts;
  grammar: ChangeCounts;
  // Lessons picked from or taken off the library (a teacher's Ellie only).
  library: ChangeCounts;
  // The name, welcome message or credit.
  details: boolean;
  // Edits to the lessons that are built into the app (the original Ellie only).
  builtIn: boolean;
};

const countChanges = <T extends { id: string }>(before: T[], after: T[]): ChangeCounts => {
  const previous = new Map(before.map((item) => [item.id, stableJson(item)]));
  const counts: ChangeCounts = { added: 0, edited: 0, removed: 0 };
  after.forEach((item) => {
    const old = previous.get(item.id);
    if (old === undefined) counts.added += 1;
    else if (old !== stableJson(item)) counts.edited += 1;
  });
  const kept = new Set(after.map((item) => item.id));
  before.forEach((item) => {
    if (!kept.has(item.id)) counts.removed += 1;
  });
  return counts;
};

export const summariseChanges = (saved: PackDraft, draft: PackDraft): ChangeSummary => {
  const savedLibrary = new Set(saved.libraryIds);
  const draftLibrary = new Set(draft.libraryIds);
  return {
    vocabulary: countChanges(saved.lessons, draft.lessons),
    chapters: countChanges(saved.chapters, draft.chapters),
    grammar: countChanges(saved.grammarLessons ?? [], draft.grammarLessons ?? []),
    library: {
      added: draft.libraryIds.filter((id) => !savedLibrary.has(id)).length,
      edited: 0,
      removed: saved.libraryIds.filter((id) => !draftLibrary.has(id)).length,
    },
    details: saved.name !== draft.name || saved.welcome !== draft.welcome || saved.showCredit !== draft.showCredit || saved.creditName !== draft.creditName,
    builtIn: stableJson(saved.builtInEdits ?? null) !== stableJson(draft.builtInEdits ?? null),
  };
};
