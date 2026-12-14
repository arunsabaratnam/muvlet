import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { remaining, type Rest } from '../data/rest-timer';
import { formatClock, useSecondTick } from './use-elapsed';

type RestSheetProps = {
  rest: NonNullable<Rest>;
  /** The rest's full length, for the bar. */
  total: number;
  /** "next: set 2, 130 lb", or empty. */
  next: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** The countdown reached 0. */
  onEnd: () => void;
};

/**
 * The rest between sets, along the bottom of the logger: a bar, the countdown, −15, +15 and Skip.
 * It ticks every second on its own, so the set table above doesn't redraw with it.
 */
export function RestSheet({ rest, total, next, onAdjust, onSkip, onEnd }: RestSheetProps) {
  const insets = useSafeAreaInsets();
  const now = useSecondTick();
  const left = remaining(rest, now);
  const ended = useRef(false);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
    if (left > 0 || ended.current) return;
    ended.current = true;
    // Said once, at the end, rather than every second.
    AccessibilityInfo.announceForAccessibility('Rest done');
    end.current();
  }, [left]);

  const share = total > 0 ? Math.min(1, left / total) : 0;

  return (
    <View accessibilityLabel="Rest timer" style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
      <View style={styles.track} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
      </View>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
            {next ? `Rest · ${next}` : 'Rest'}
          </Text>
          <Text
            accessibilityRole="timer"
            accessibilityLabel={`${left} seconds of rest left`}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={styles.countdown}>
            {formatClock(left)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="15 seconds less"
          onPress={() => onAdjust(-15)}
          style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.stepText}>
            −15
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="15 seconds more"
          onPress={() => onAdjust(15)}
          style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.stepText}>
            +15
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSkip} style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.skipText}>
            Skip
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 12,
    paddingHorizontal: 16,
    overflow: 'hidden',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: '0 -8px 24px rgba(30, 42, 58, 0.08)',
  },
  track: {
    height: 5,
    marginHorizontal: -16,
    backgroundColor: colors.surfaceMuted,
  },
  fill: {
    height: 5,
    backgroundColor: colors.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  texts: {
    flex: 1,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  countdown: {
    fontFamily: fonts.headingHeavy,
    fontSize: 36,
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
  step: {
    width: 56,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stepText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
  skip: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderBottomWidth: 3,
    borderColor: colors.primaryPressed,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  skipPressed: {
    borderBottomWidth: 0,
    marginTop: 3,
  },
  skipText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.7,
  },
});
