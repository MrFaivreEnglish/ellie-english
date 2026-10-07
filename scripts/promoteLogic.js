// The pure part of `npm run promote`: turning the lessons published from Studio's Original Ellie
// mode into the bundled form kept in content/lessons/customVocabularyLessons.json.
// Kept apart from the network code so it can be tested.

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// One word pair list per lesson, exactly as the app reads the bundled file. Anything unusable is dropped.
const toBundledVocabularyLesson = (lesson) => {
  if (!lesson || typeof lesson !== 'object') return null;
  const id = text(lesson.id);
  const title = text(lesson.title);
  if (!id || !title) return null;

  const flashcards = (Array.isArray(lesson.flashcards) ? lesson.flashcards : [])
    .map((word) => ({ english: text(word && word.english), french: text(word && word.french) }))
    .filter((word) => word.english && word.french);
  if (!flashcards.length) return null;

  const thumbnailUrl = text(lesson.thumbnailUrl);
  return {
    id,
    title,
    description: text(lesson.description),
    imageUrl: text(lesson.imageUrl),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    category: text(lesson.category) || 'Custom',
    flashcards,
  };
};

// Live lessons go in the order Studio shows them. A lesson already in the file with the same id is
// replaced (a correction made in Studio); one that is not live any more is left alone, because the
// bundled file is the permanent copy. Returns the new list and what changed.
const mergeBundledVocabulary = (existing, live) => {
  const incoming = live.map(toBundledVocabularyLesson).filter(Boolean);
  const byId = new Map(existing.map((lesson) => [String(lesson.id), lesson]));
  const added = [];
  const updated = [];
  const unchanged = [];

  incoming.forEach((lesson) => {
    const before = byId.get(lesson.id);
    if (!before) added.push(lesson);
    else if (JSON.stringify(before) !== JSON.stringify(lesson)) updated.push(lesson);
    else unchanged.push(lesson);
  });

  const replaced = new Map([...updated, ...unchanged].map((lesson) => [lesson.id, lesson]));
  const next = [
    // New lessons first, in Studio's order, like the app shows custom lessons.
    ...added,
    ...existing.map((lesson) => replaced.get(String(lesson.id)) ?? lesson),
  ];

  return { next, added, updated, unchanged, skipped: live.length - incoming.length };
};

module.exports = { toBundledVocabularyLesson, mergeBundledVocabulary };
