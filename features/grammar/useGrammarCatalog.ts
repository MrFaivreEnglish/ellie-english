import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { grammarCategories as bundledGrammarCategories } from '../../content/lessons/grammarRegistry';
import { flattenGrammarLessons } from '../packs/packLibrary';
import { mergeCustomGrammar } from './customGrammar';
import { getCustomGrammarLessons } from './customGrammarStorage';

// The built-in grammar lessons plus the ones written in Studio (none for a class pack), before any
// topic is hidden. `refresh` fetches again; it also runs when the app comes back to the foreground.
export function useGrammarCatalog() {
  const [custom, setCustom] = useState<any[]>([]);

  const refresh = useCallback(async () => {
    try {
      setCustom(await getCustomGrammarLessons({ forceRefresh: true }));
    } catch {
      // Keep what is already shown.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const categories = useMemo(() => mergeCustomGrammar(bundledGrammarCategories, custom), [custom]);
  const lessons = useMemo(() => flattenGrammarLessons(categories), [categories]);

  return { categories, lessons, customLessons: custom, refresh };
}
