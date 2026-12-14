import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Sheet } from '@/components/ui/sheet';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { Exercise } from '../content/types';
import { useWorkouts } from '../data/store';
import { swapOptions } from '../domain/swaps';
import { tagsFor } from '../domain/tags';
import { Drawing } from './drawing';
import { kitLabel } from './library-screen';

// The sheet shows a few of each; "Pick any exercise" opens them all.
const SHOWN = 4;

type SwapSheetProps = {
  visible: boolean;
  exercise: Exercise;
  onSwap: (to: Exercise) => void;
  onPickAny: () => void;
  onClose: () => void;
};

function Chevron() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9 6l6 6-6 6" />
    </Svg>
  );
}

/** What can replace an exercise (board 10): the best swaps, others for the same muscles, or any. */
export function SwapSheet({ visible, exercise, onSwap, onPickAny, onClose }: SwapSheetProps) {
  const { profile, content } = useWorkouts();
  const { best, more } = swapOptions(exercise.id, profile, content);
  const area = exercise.primary[0];

  const row = (option: Exercise, primary: boolean, last: boolean) => {
    const goEasy = tagsFor(option, profile).includes('go-easy') ? profile.limits.find((l) => option.avoidFor.includes(l)) : undefined;
    const detail = [kitLabel(option), option.level === 1 ? 'easy to learn' : null].filter(Boolean).join(' · ');
    return (
      <View key={option.id} style={[styles.row, !last && styles.divider]}>
        <View style={styles.thumb}>
          <Drawing exerciseId={option.id} size={44} />
        </View>
        <View style={styles.texts}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.name}>
            {option.name}
          </Text>
          {goEasy ? (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.tag}>
              {`Go easy: ${goEasy.toLowerCase()}`}
            </Text>
          ) : (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.detail}>
              {detail}
            </Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Swap in ${option.name}`}
          onPress={() => onSwap(option)}
          style={({ pressed }) => [styles.swap, primary ? styles.swapPrimary : styles.swapPlain, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.swapText, primary && styles.swapTextPrimary]}>
            Swap
          </Text>
        </Pressable>
      </View>
    );
  };

  const bestShown = best.slice(0, SHOWN);
  const moreShown = more.slice(0, SHOWN);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <View style={styles.header}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.kicker}>
            Swap
          </Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
            {`Swap ${exercise.name}`}
          </Text>
        </View>
      }>
      {/* The sheet stops short of the top of the screen; what's in it scrolls. */}
      <ScrollView testID="swap-options" style={styles.scroll} contentContainerStyle={styles.body}>
        {bestShown.length ? (
          <>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.section}>
              Best swaps for you
            </Text>
            <View style={styles.card}>{bestShown.map((option, i) => row(option, true, i === bestShown.length - 1))}</View>
          </>
        ) : null}
        {moreShown.length ? (
          <>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.section}>
              {`Also works your ${area}`}
            </Text>
            <View style={styles.card}>{moreShown.map((option, i) => row(option, false, i === moreShown.length - 1))}</View>
          </>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onPickAny} style={styles.any}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.anyText}>
            Pick any exercise
          </Text>
          <Chevron />
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 4,
  },
  kicker: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: coachColors.rex.text,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    color: colors.text,
  },
  scroll: {
    flexShrink: 1,
  },
  body: {
    gap: 12,
  },
  section: {
    marginTop: 4,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  card: {
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  detail: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12,
    color: colors.textSoft,
  },
  swap: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 13,
    justifyContent: 'center',
  },
  swapPrimary: {
    backgroundColor: colors.primary,
  },
  swapPlain: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  swapText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
  swapTextPrimary: {
    color: colors.onPrimary,
  },
  any: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  anyText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  pressed: {
    opacity: 0.7,
  },
});
