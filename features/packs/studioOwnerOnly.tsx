import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { promotedGrammarLessons } from '../../content/lessons/promotedGrammar';
import { ownerOnlyLessonIds } from './packLibrary';
import type { OwnerOnlyLessons } from './ownerOnlyStorage';

// The lessons a teacher cannot use: the ones the owner marked "Keep for my students only", and every lesson promoted
// from Studio (those are the owner's own). Every teacher-side list in Studio reads this instead of the full library.
export type KeptForOwner = { vocabulary: Set<string>; grammar: Set<string> };

export const keptForOwner = (marked?: OwnerOnlyLessons | null): KeptForOwner => ({
  vocabulary: new Set([...ownerOnlyLessonIds(), ...(marked?.vocabulary ?? [])]),
  grammar: new Set([...promotedGrammarLessons.map((lesson: any) => String(lesson.id)), ...(marked?.grammar ?? [])]),
});

const KeptForOwnerContext = createContext<KeptForOwner>(keptForOwner());

export function KeptForOwnerProvider({ marked, children }: { marked: OwnerOnlyLessons | null; children: ReactNode }) {
  const value = useMemo(() => keptForOwner(marked), [marked]);
  return <KeptForOwnerContext.Provider value={value}>{children}</KeptForOwnerContext.Provider>;
}

export const useKeptForOwner = () => useContext(KeptForOwnerContext);
