import { useMemo } from 'react';
import { useTheme as useAppTheme, type ThemeColors } from '../settings/ThemeContext';

// Ellie Studio's own palette. The student app has its own colours; Studio overlays these on top of the
// theme (light or dark), so every Studio screen reads them as `colors.card`, `colors.border` and so on.
// Contrast: muted text is at least 4.5:1 on the card and on the page; the primary fill carries white text.
export type StudioExtras = {
  // The border of a field: darker than a card's border, so an input is easy to see.
  inputBorder: string;
  divider: string;
  // The quietest text that still reads (help lines, counts).
  muted: string;
  // Text and links in the accent colour (the fill colour is too dark to read on dark backgrounds).
  link: string;
  warnBorder: string;
  warnText: string;
  // The two bar colours of the openings chart: with an account (dark) and without (light), told apart by lightness.
  signedIn: string;
  anonymous: string;
};

export type StudioColors = ThemeColors & StudioExtras;

const light: Partial<ThemeColors> & StudioExtras = {
  background: '#F4F7FB',
  card: '#FFFFFF',
  surface: '#F8FAFD',
  surfaceAlt: '#F8FAFD',
  border: '#DCE3EC',
  borderStrong: '#B9C4D3',
  text: '#1B2536',
  secondaryText: '#3D4A5C',
  primary: '#0B6BCB',
  primarySoft: '#E3EEFB',
  success: '#1E8E4F',
  successSoft: '#E3F4EA',
  successText: '#1A7A45',
  warning: '#D9822B',
  warningSoft: '#FFF4E5',
  buttonBackground: '#0B6BCB',
  buttonText: '#FFFFFF',
  inputBorder: '#B9C4D3',
  divider: '#E6EBF2',
  muted: '#5A6577',
  link: '#0B5FB8',
  warnBorder: '#F3D3A6',
  warnText: '#7A3E00',
  signedIn: '#0B6BCB',
  anonymous: '#9EC1EA',
};

const dark: Partial<ThemeColors> & StudioExtras = {
  background: '#0E1621',
  card: '#151F2D',
  surface: '#1A2636',
  surfaceAlt: '#1A2636',
  border: '#2B3A4E',
  borderStrong: '#51647B',
  text: '#E8EEF7',
  secondaryText: '#C3CFDF',
  primary: '#2573CC',
  primarySoft: '#16304D',
  success: '#3FB979',
  successSoft: '#12301F',
  successText: '#7DDBA6',
  warning: '#E8A050',
  warningSoft: '#3A2A12',
  buttonBackground: '#2573CC',
  buttonText: '#FFFFFF',
  inputBorder: '#51647B',
  divider: '#243142',
  muted: '#A3B1C4',
  link: '#7DB7F5',
  warnBorder: '#6B4A1E',
  warnText: '#F2C98A',
  signedIn: '#4C9AEE',
  anonymous: '#2E4F75',
};

export const studioPalette = (isDarkMode: boolean) => (isDarkMode ? dark : light);

// The app's theme with Studio's colours on top. Studio files import this instead of the app's useTheme.
export const useTheme = () => {
  const base = useAppTheme();
  const colors = useMemo(() => ({ ...base.colors, ...studioPalette(base.isDarkMode) }) as StudioColors, [base.colors, base.isDarkMode]);
  return { ...base, colors };
};
