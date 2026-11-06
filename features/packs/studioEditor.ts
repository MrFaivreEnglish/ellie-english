import { useEffect, useRef } from 'react';
import type { PackDraft } from './teacherPackLogic';

// An editor (a lesson, a grammar lesson, a chapter, an adjusted built-in lesson) tells the screen whether it holds a
// draft that is not saved yet, so the bar at the bottom can offer Discard, Save draft and Save and publish.
export type EditorMeta = {
  // Something was typed or changed since the editor opened.
  dirty: boolean;
  // Whether the draft is complete enough to save, and if not, what is missing (shown in the bar).
  canSave: boolean;
  blockedReason: string;
  // What the draft is, for the line under "Draft not saved".
  context: 'lesson' | 'grammar' | 'chapter' | 'adjust';
  // The class a chapter is for, when the context is a chapter.
  level?: string;
};

export type EditorHandle = {
  meta: EditorMeta;
  // Saves the draft into the pack and closes the editor; returns what changed, or null when it cannot be saved.
  save: () => Partial<PackDraft> | null;
  // Closes the editor without saving.
  discard: () => void;
};

export type RegisterEditor = (handle: EditorHandle | null) => void;

// Registers the editor with the screen while it is open. The handle's actions may change on every render; the screen
// only hears about it again when the meta changes.
export const useEditorRegistration = (register: RegisterEditor | undefined, handle: EditorHandle | null) => {
  const latest = useRef(handle);
  latest.current = handle;
  const key = handle ? JSON.stringify(handle.meta) : '';

  useEffect(() => {
    if (!register) return;
    const current = latest.current;
    register(
      current
        ? {
            meta: current.meta,
            save: () => (latest.current ? latest.current.save() : null),
            discard: () => latest.current?.discard(),
          }
        : null
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, register]);

  useEffect(
    () => () => register?.(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
};
