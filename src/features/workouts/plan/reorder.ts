import { Gesture } from 'react-native-gesture-handler';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Where a row dragged `translationY` from `index` lands: the nearest row, never past the ends. */
export function dropIndex(index: number, total: number, translationY: number, rowHeight: number): number {
  'worklet';
  return Math.max(0, Math.min(total - 1, index + Math.round(translationY / rowHeight)));
}

/**
 * Drag a row by its handle to reorder a short list: the row lifts and follows the finger, and on
 * release it moves to the nearest place. Lists here are a handful of rows, so the others don't
 * shuffle while it moves.
 */
export function useReorderDrag(index: number, total: number, rowHeight: number, onMove: (from: number, to: number) => void) {
  const dragY = useSharedValue(0);
  const lifted = useSharedValue(0);
  const gesture = Gesture.Pan()
    // A clear vertical pull on the handle drags the row; anything else is left to the scroll.
    .activeOffsetY([-6, 6])
    .failOffsetX([-20, 20])
    .onStart(() => {
      lifted.value = withTiming(1, { duration: 120 });
    })
    .onUpdate((event) => {
      dragY.value = event.translationY;
    })
    .onEnd((event) => {
      const to = dropIndex(index, total, event.translationY, rowHeight);
      dragY.value = 0;
      lifted.value = withTiming(0, { duration: 120 });
      if (to !== index) scheduleOnRN(onMove, index, to);
    });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }, { scale: 1 + lifted.value * 0.02 }],
    zIndex: lifted.value > 0 ? 1 : 0,
    boxShadow: lifted.value > 0 ? '0 8px 20px rgba(30, 42, 58, 0.14)' : '0 0 0 rgba(0, 0, 0, 0)',
  }));
  return { gesture, style };
}

/** The "Move up" and "Move down" actions a row offers to screen readers, where they apply. */
export function moveActions(index: number, total: number) {
  return [
    ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(index < total - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
  ];
}
