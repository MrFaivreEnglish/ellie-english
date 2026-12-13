import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

type ClipboardModule = { getString: () => Promise<string> };

// React Native's own clipboard module, still part of the installed app, so no new native package is needed.
const nativeClipboard = (): ClipboardModule | null => {
  try {
    return (TurboModuleRegistry.get?.('Clipboard') as ClipboardModule | null) ?? (NativeModules.Clipboard as ClipboardModule | undefined) ?? null;
  } catch {
    return null;
  }
};

// The text the player copied last, or '' when there is none or it cannot be read.
export const readClipboardText = async (): Promise<string> => {
  try {
    if (Platform.OS === 'web') {
      return typeof navigator !== 'undefined' && navigator.clipboard?.readText ? await navigator.clipboard.readText() : '';
    }
    const clipboard = nativeClipboard();
    return clipboard ? String((await clipboard.getString()) ?? '') : '';
  } catch {
    return '';
  }
};
