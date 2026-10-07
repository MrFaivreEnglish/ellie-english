import type { VocabularyLesson } from '../../types/lessonTypes';

// Vocabulary lessons written in Ellie Studio and then promoted into the app (`npm run promote`).
// They ship inside the app like the lessons in content/vocabulary, so they work offline from the first
// launch. A lesson with the same id published live from Studio takes their place (a correction).
export const bundledCustomVocabularyLessons = require('./customVocabularyLessons.json') as VocabularyLesson[];
