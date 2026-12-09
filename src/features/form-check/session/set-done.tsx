import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { CoachStill } from '@/features/today/coach-face';

import { repsLabel } from '../format';
import type { CueId } from '../moves/types';
import { formCheckColors } from '../palette';
import type { SessionState } from '../session';
import { cleanRep, countOf, moveLine, TickIcon, useDisplayScale } from './parts';

const { good, onDarkSoft } = formCheckColors;
/** The beat on Set done before the summary opens by itself. */
export const SUMMARY_AFTER_MS = 2500;
/** Good on Set done needs this many clean reps at the end. */
const CLEAN_LAST = 5;

/** The set is over: the count with a tick, one line from Axel, then the summary opens. */
export function SetDone({ state, muted }: { state: SessionState; muted: CueId[] }) {
  const reduced = useReducedMotion();
  // The circle and its numeral shrink with the live count on a short screen.
  const scale = useDisplayScale();
  const circle = Math.round(180 * scale);
  const badge = Math.round(52 * scale);
  const progress = useSharedValue(0);
  useEffect(() => {
    if (!reduced) progress.set(withTiming(1, { duration: SUMMARY_AFTER_MS, easing: Easing.linear }));
  }, [progress, reduced]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  const { done, goal } = countOf(state);
  const reps = state.goal.type === 'reps';
  const last = state.records.slice(-CLEAN_LAST);
  const clean = reps && last.length === CLEAN_LAST && last.every(r => cleanRep(r, muted));
  const amount = `${done} of ${state.goal.type === 'reps' ? repsLabel(state.goal.reps) : goal}`;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.line}>{moveLine(state.move, state.side)}</Text>
      <View style={styles.centre}>
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Set done, ${amount}`}
          style={[styles.circle, { width: circle, height: circle, borderRadius: circle / 2 }]}>
          <Text
            maxFontSizeMultiplier={1}
            style={[styles.count, { fontSize: Math.round((reps ? 80 : 56) * scale), lineHeight: Math.round((reps ? 88 : 64) * scale) }]}>
            {done}
          </Text>
          <View style={[styles.tick, { width: badge, height: badge, borderRadius: badge / 2 }]}>
            <TickIcon color={colors.surface} size={26} />
          </View>
        </View>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>Set done</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.amount}>{amount}</Text>
      </View>
      {clean ? (
        <View style={styles.good}>
          <CoachStill coach="axel" size={72} />
          <View style={styles.goodText}>
            <View style={styles.tag}>
              <TickIcon color={colors.surface} />
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.tagText}>Good</Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.goodLine}>{state.move.goodLine}</Text>
          </View>
        </View>
      ) : null}
      <View style={styles.footer}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.opens}>Your summary opens in a moment</Text>
        {reduced ? null : (
          <View style={styles.track}>
            <Animated.View style={[styles.fill, fill]} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.text, paddingHorizontal: 16, paddingBottom: 12, gap: 16 },
  line: { paddingTop: 8, paddingLeft: 4, fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: onDarkSoft },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  count: { fontFamily: fonts.headingHeavy, color: colors.primaryPressed, fontVariant: ['tabular-nums'] },
  tick: {
    position: 'absolute', right: 4, bottom: 8, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: colors.text, backgroundColor: coachColors.sage.ink,
  },
  title: { fontFamily: fonts.headingHeavy, fontSize: 44, lineHeight: 50, color: colors.surface },
  amount: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 26, color: onDarkSoft },
  good: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, paddingLeft: 6, paddingRight: 14, borderRadius: 22, backgroundColor: good.wash },
  goodText: { flex: 1, minWidth: 0, gap: 6 },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: good.ink },
  tagText: { fontFamily: fonts.bodyExtraBold, fontSize: 14, lineHeight: 18, color: colors.surface },
  goodLine: { fontFamily: fonts.bodyExtraBold, fontSize: 24, lineHeight: 29, color: colors.text },
  footer: { alignItems: 'center', gap: 8 },
  opens: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: onDarkSoft },
  track: { width: 160, height: 6, borderRadius: 3, backgroundColor: colors.border },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
