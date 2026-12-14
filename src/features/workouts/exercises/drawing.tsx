import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { Figure } from '@/features/form-check/figure';
import { moveById } from '@/features/form-check/moves/profiles';

import { content } from '../content';
import { DRAWINGS } from '../content/drawings';
import type { Exercise } from '../content/types';

type Frame = 'start' | 'finish' | 'both';

type DrawingProps = {
  exerciseId: string;
  /** The width of the picture; frames are square. */
  size: number;
  /** One frame as a thumbnail, or both: fading back and forth, or side by side with Reduce Motion. */
  frame?: Frame;
};

/** Each frame's bundled file, in the order the move happens. */
function framesOf(exercise: Exercise) {
  const files = exercise.drawing ? DRAWINGS[exercise.drawing] : undefined;
  if (!files) return null;
  return exercise.startsAtTension
    ? { start: files.tension, finish: files.relaxation }
    : { start: files.relaxation, finish: files.tension };
}

/**
 * An exercise's picture: Everkinetic's drawing when one matches exactly, Form check's figure for
 * its own moves, or a plain tile with the move's first letter. Never a near-miss drawing.
 */
export function Drawing({ exerciseId, size, frame = 'start' }: DrawingProps) {
  const exercise = content.exercise(exerciseId);
  const reduceMotion = useReducedMotion();
  if (!exercise) return <Tile letter="?" size={size} />;

  const frames = framesOf(exercise);
  if (frames) {
    if (frame === 'both') {
      return reduceMotion ? (
        <SideBySide
          size={size}
          name={exercise.name}
          start={<Image source={frames.start} contentFit="contain" style={square(size / 2 - 8)} accessibilityLabel={`${exercise.name}, start`} accessible />}
          finish={<Image source={frames.finish} contentFit="contain" style={square(size / 2 - 8)} accessibilityLabel={`${exercise.name}, finish`} accessible />}
        />
      ) : (
        <CrossFade size={size} name={exercise.name} start={frames.start} finish={frames.finish} />
      );
    }
    return (
      <Image
        source={frame === 'finish' ? frames.finish : frames.start}
        contentFit="contain"
        style={square(size)}
        accessibilityLabel={exercise.name}
        accessible
      />
    );
  }

  const move = exercise.formCheck ? moveById(exercise.id) : undefined;
  if (move) {
    const start = move.keyPoses[0];
    const finish = move.keyPoses[1];
    if (frame === 'both') {
      return (
        <SideBySide
          size={size}
          name={exercise.name}
          start={<Figure pose={start} size={size / 2 - 8} color={colors.text} accessibilityLabel={`${exercise.name}, start`} />}
          finish={<Figure pose={finish} size={size / 2 - 8} color={colors.text} accessibilityLabel={`${exercise.name}, finish`} />}
        />
      );
    }
    return (
      <View testID="drawing-figure" style={square(size)}>
        <Figure pose={frame === 'finish' ? finish : start} size={size} color={colors.text} accessibilityLabel={exercise.name} />
      </View>
    );
  }

  return <Tile letter={exercise.name[0]} size={size} />;
}

const square = (size: number) => ({ width: size, height: size });

function SideBySide({ size, start, finish }: { size: number; name: string; start: ReactNode; finish: ReactNode }) {
  return (
    <View testID="drawing-both" style={[styles.row, { width: size }]}>
      <View style={styles.column}>
        {start}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
          Start
        </Text>
      </View>
      <View style={styles.column}>
        {finish}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
          Finish
        </Text>
      </View>
    </View>
  );
}

// Each position holds a moment, then fades to the other, like a slow rep.
const HOLD_MS = 900;
const FADE_MS = 600;

function CrossFade({ size, name, start, finish }: { size: number; name: string; start: number; finish: number }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    const fade = (to: number) => withDelay(HOLD_MS, withTiming(to, { duration: FADE_MS, easing: Easing.inOut(Easing.quad) }));
    shown.value = withRepeat(withSequence(fade(1), fade(0)), -1);
  }, [shown]);
  // The drawings are line art with see-through bodies, so the start fades out as the finish fades
  // in: one never shows through the other.
  const startStyle = useAnimatedStyle(() => ({ opacity: 1 - shown.value }));
  const finishStyle = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${name}, start and finish`} style={square(size)}>
      <Animated.View testID="drawing-start-layer" style={[StyleSheet.absoluteFill, startStyle]}>
        <Image source={start} contentFit="contain" style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View testID="drawing-finish-layer" style={[StyleSheet.absoluteFill, finishStyle]}>
        <Image source={finish} contentFit="contain" style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

function Tile({ letter, size }: { letter: string; size: number }) {
  return (
    <View testID="drawing-tile" style={[styles.tile, square(size), { borderRadius: size * 0.22 }]}>
      <Text
        maxFontSizeMultiplier={MAX_TEXT_GROWTH}
        style={[styles.letter, { fontSize: Math.max(14, size * 0.4) }]}
        importantForAccessibility="no">
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  column: {
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: colors.textSoft,
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  letter: {
    fontFamily: fonts.headingHeavy,
    color: colors.textSoft,
  },
});
