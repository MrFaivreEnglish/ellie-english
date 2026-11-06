import { Platform } from 'react-native';

// Studio runs in a browser, where a keyboard user must always see which control has the focus. Every control gets a
// strong ring while it is focused with the keyboard: dark blue, with a light halo so it also shows on dark pages.
const CSS = `
#root *:focus-visible {
  outline: 3px solid #0B6BCB !important;
  outline-offset: 2px !important;
  box-shadow: 0 0 0 6px rgba(255, 255, 255, 0.85) !important;
}
`;

export const installStudioWebStyles = () => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('studio-web-styles')) return;
  const style = document.createElement('style');
  style.id = 'studio-web-styles';
  style.textContent = CSS;
  document.head.appendChild(style);
};
