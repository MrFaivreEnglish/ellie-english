import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { emptyBuiltInEdits } from '../lessons/builtInEditsSchema';
import { buildGrammarCatalog, getGrammarCatalog } from './customGrammarStorage';

// The grammar lessons the screens list: the built-in ones with the owner's edits, plus the ones written in
// Studio (none for a class pack), before any topic is hidden. `refresh` fetches again; it also runs when the
// app comes back to the foreground.
export function useGrammarCatalog() {
  const [source, setSource] = useState<Awaited<ReturnType<typeof getGrammarCatalog>> | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSource(await getGrammarCatalog({ forceRefresh: true }));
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

  // Until the first load, the built-in lessons as they are.
  const catalog = useMemo(() => source ?? { ...buildGrammarCatalog([], emptyBuiltInEdits()), edits: emptyBuiltInEdits() }, [source]);

  return { categories: catalog.categories, lessons: catalog.lessons, edits: catalog.edits, refresh };
}
