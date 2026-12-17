import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import MaterialIcons from '../shared/ThemedMaterialIcon';
import ImageWithCredit from '../shared/ImageWithCredit';
import type { GrammarLessonImageCard } from './useGrammarLessonMedia';
import { PRESSED_DIM } from '../shared/uiPrimitives';

interface MixedImageCarouselProps {
  cards: GrammarLessonImageCard[];
  width: number;
  height: number;
  imageScale?: number;
  isDesktopWeb: boolean;
  onFirstImageSize?: (size: { width: number; height: number }) => void;
  borderRadius?: number;
  onPressImage?: (card: GrammarLessonImageCard) => void;
}

/** The lesson images of a grammar mix, swipeable on touch and with previous / next arrows on desktop. */
export default function MixedImageCarousel({
  cards,
  width,
  height,
  imageScale,
  isDesktopWeb,
  onFirstImageSize,
  borderRadius,
  onPressImage,
}: MixedImageCarouselProps) {
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const lastIndex = cards.length - 1;

  const syncIndex = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    setIndex(Math.min(Math.max(next, 0), lastIndex));
  }, [lastIndex, width]);

  const goTo = useCallback((target: number) => {
    const next = Math.min(Math.max(target, 0), lastIndex);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
    setIndex(next);
  }, [lastIndex, width]);

  const showArrows = isDesktopWeb && cards.length > 1;
  const arrowSize = 40;

  return (
    <View style={{ width, height }}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        snapToInterval={width}
        decelerationRate="fast"
        directionalLockEnabled
        disableIntervalMomentum
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={syncIndex}
        onMomentumScrollEnd={syncIndex}
        style={{ width, height }}
      >
        {cards.map((card, cardIndex) => (
          <View key={`${card.id}-${cardIndex}`} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
            <ImageWithCredit
              source={{ uri: card.imageUrl }}
              imageScale={imageScale}
              onNaturalSize={cardIndex === 0 ? onFirstImageSize : undefined}
              style={[{ width, height, ...(borderRadius !== undefined ? { borderRadius } : {}) }]}
              accessibilityLabel={card.title ? `${card.title} lesson image` : 'Lesson image'}
              {...(onPressImage ? { onPress: () => onPressImage(card) } : {})}
            />
          </View>
        ))}
      </ScrollView>
      {showArrows && index > 0 && (
        <Pressable
          onPress={() => goTo(index - 1)}
          style={({ pressed }) => [styles.arrow, styles.arrowLeft, { width: arrowSize, height: arrowSize, borderRadius: arrowSize / 2 }, pressed && PRESSED_DIM]}
          accessibilityRole="button"
          accessibilityLabel="Previous lesson image"
        >
          <MaterialIcons name="chevron-left" size={28} color="#FFFFFF" />
        </Pressable>
      )}
      {showArrows && index < lastIndex && (
        <Pressable
          onPress={() => goTo(index + 1)}
          style={({ pressed }) => [styles.arrow, styles.arrowRight, { width: arrowSize, height: arrowSize, borderRadius: arrowSize / 2 }, pressed && PRESSED_DIM]}
          accessibilityRole="button"
          accessibilityLabel="Next lesson image"
        >
          <MaterialIcons name="chevron-right" size={28} color="#FFFFFF" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  arrowLeft: { left: 8 },
  arrowRight: { right: 8 },
});
