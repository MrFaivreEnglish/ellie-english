import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { emptyBuiltInEdits, type BuiltInEdits } from './builtInEditsSchema';
import { getBuiltInEdits } from './builtInEditsStorage';

// The owner's edits to the built-in content, loaded once and again whenever the app comes back to the
// foreground. `refresh` loads them again (a screen calls it when it gets focus).
export function useBuiltInEdits() {
  const [edits, setEdits] = useState<BuiltInEdits>(emptyBuiltInEdits);

  const refresh = useCallback(async () => {
    try {
      setEdits(await getBuiltInEdits({ forceRefresh: true }));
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

  return { edits, refresh };
}
