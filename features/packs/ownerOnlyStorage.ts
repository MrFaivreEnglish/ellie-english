import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabaseAnonKey, supabaseUrl } from '../../lib/config';

// Lessons the owner keeps for the original Ellie: teachers cannot choose them, and a class never shows them. The
// owner marks them in Studio ("Keep for my students only"); the mark is stored with the published live content, which
// anyone can read (it is what the original Ellie itself downloads).
export type OwnerOnlyLessons = { vocabulary: string[]; grammar: string[] };

export const noOwnerOnly = (): OwnerOnlyLessons => ({ vocabulary: [], grammar: [] });

type EditsRecord = Record<string, ({ ownerOnly?: boolean } & Record<string, unknown>) | undefined> | undefined;

const idsMarked = (record: EditsRecord) => Object.entries(record ?? {}).filter(([, edit]) => edit?.ownerOnly === true).map(([id]) => id);

// The marked lessons of a set of edits (the live payload's lessonEdits, or the owner's draft).
export const ownerOnlyFromEdits = (edits: { vocabulary?: EditsRecord; grammar?: EditsRecord } | null | undefined): OwnerOnlyLessons => ({
  vocabulary: idsMarked(edits?.vocabulary),
  grammar: idsMarked(edits?.grammar),
});

const CACHE_KEY = '@ellie_owner_only_v1';
let memory: OwnerOnlyLessons | null = null;

const readCache = async (): Promise<OwnerOnlyLessons | null> => {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      vocabulary: Array.isArray(parsed?.vocabulary) ? parsed.vocabulary.map(String) : [],
      grammar: Array.isArray(parsed?.grammar) ? parsed.grammar.map(String) : [],
    };
  } catch {
    return null;
  }
};

// The lessons kept for the owner. Read from the published live content; when that cannot be reached, the last answer
// (so a class that is offline keeps the same rule), and nothing marked if there never was one.
export const getOwnerOnlyLessons = async (options: { forceRefresh?: boolean } = {}): Promise<OwnerOnlyLessons> => {
  if (!options.forceRefresh && memory) return memory;
  try {
    if (!supabaseUrl || !supabaseAnonKey) throw new Error('not configured');
    // Only the edits: the rest of the live content is large and not needed here.
    const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=lessonEdits:payload->lessonEdits`, {
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` },
    });
    if (!response.ok) throw new Error(String(response.status));
    const rows = (await response.json()) as any[];
    memory = ownerOnlyFromEdits(rows?.[0]?.lessonEdits);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(memory)).catch(() => {});
    return memory;
  } catch {
    if (memory) return memory;
    memory = (await readCache()) ?? noOwnerOnly();
    return memory;
  }
};
