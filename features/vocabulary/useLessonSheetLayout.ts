import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getApkPreviewStatusBarInset, isApkLayoutPreviewEnabled } from '../shared/apkPreview';
import { isDesktopWebWidth, isNativeWideTablet } from '../shared/responsiveLayout';

export type VocabularyMode = 'flashcards' | 'matching' | 'typing';

export function useLessonSheetLayout(isAndroidStatusBarEnabled: boolean) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const useApkPreviewLayout = isApkLayoutPreviewEnabled();

  // A tablet held sideways plays lessons on the wide layout; the Android status bar still counts for its top inset.
  const wideTablet = isNativeWideTablet(screenWidth, screenHeight);
  const isAndroidDevice = Platform.OS === 'android' || useApkPreviewLayout;
  const isAndroidLesson = isAndroidDevice && !wideTablet;
  const isWebLessonLayout = (Platform.OS === 'web' && !useApkPreviewLayout) || wideTablet;

  const isDesktopWebLesson = isWebLessonLayout && isDesktopWebWidth(screenWidth, undefined, screenHeight);

  const androidTopInsetValue = useApkPreviewLayout ? getApkPreviewStatusBarInset() : insets.top;
  const layoutTopInset = Platform.OS === 'ios'
    ? (insets.top > 0 ? insets.top : 0)
    : isAndroidDevice && isAndroidStatusBarEnabled
      ? androidTopInsetValue
      : 0;

  return {
    insets,
    screenWidth,
    screenHeight,
    useApkPreviewLayout,
    isAndroidLesson,
    isWebLessonLayout,
    isDesktopWebLesson,
    layoutTopInset,
  };
}
