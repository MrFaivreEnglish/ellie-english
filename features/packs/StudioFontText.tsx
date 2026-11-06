import React from 'react';
import type { TextProps } from 'react-native';
import ThemedText from '../shared/ThemedText';
import { STUDIO_FONT } from './studioFonts';

// Text for Ellie Studio: the app's themed text in Studio's font.
const StudioFontText = React.forwardRef<any, TextProps>(({ style, ...props }, ref) => (
  <ThemedText ref={ref} {...props} style={[{ fontFamily: STUDIO_FONT }, style]} />
));

StudioFontText.displayName = 'StudioFontText';

export default StudioFontText;
