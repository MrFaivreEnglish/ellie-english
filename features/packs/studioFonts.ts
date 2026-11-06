import { Platform } from 'react-native';

// Studio uses each device's own interface font (Segoe UI on Windows, San Francisco on a Mac, Roboto on Android):
// nothing to download, and it looks native everywhere. This one line is the whole setting; change it to change the
// font of every Studio screen.
export const STUDIO_FONT: string | undefined = Platform.select({
  web: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  default: undefined,
});
