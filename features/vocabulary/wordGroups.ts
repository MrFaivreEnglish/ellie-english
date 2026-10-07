import type { Word } from '../../types/VocabularyTypes';

// Words that had no group name, in a lesson where others do.
export const OTHER_GROUP = 'Other';

export const hasWordGroups = (words: Word[]) => words.some((word) => (word.group ?? '').trim() !== '');

// A flat list whose words carry group names becomes titled groups, in the order the names first appear,
// the same shape as the groups of a built-in lesson (Hobbies, On holidays...).
export const toWordGroups = (words: Word[]): Array<{ category: string; words: Word[] }> => {
  const groups = new Map<string, Word[]>();
  words.forEach(({ group, ...word }) => {
    const name = (group ?? '').trim() || OTHER_GROUP;
    groups.set(name, [...(groups.get(name) ?? []), word]);
  });
  return [...groups.entries()].map(([category, list]) => ({ category, words: list }));
};
