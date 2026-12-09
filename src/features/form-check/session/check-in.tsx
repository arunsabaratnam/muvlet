import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { CoachStill } from '@/features/today/coach-face';

import { formCheckColors } from '../palette';
import type { SessionState } from '../session';
import { LiveScreen } from './live-parts';
import { countOf, PauseIcon } from './parts';

const { adjust, onDarkSoft, onDarkRow } = formCheckColors;
/** Shorter than this (an iPhone SE), the title shrinks and Axel steps out so the rows fit. */
const SHORT_SCREEN = 700;

/** Everything OK?: you stepped out mid-set. Stepping back in carries on; a tap at the phone pauses. */
export function CheckIn({ state, onPause }: { state: SessionState; onPause: () => void }) {
  const { done, goal } = countOf(state);
  const short = useWindowDimensions().height < SHORT_SCREEN;
  const rows = (
    <View style={styles.rows}>
      <View style={styles.row}>
        <Svg width={30} height={30} viewBox="0 0 24 24">
          <Path d="M5 12h12M13 7l5 5-5 5" fill="none" stroke={colors.surface} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowText}>Step back in to carry on</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityHint="Pauses the set" onPress={onPause} style={styles.row}>
        <Svg width={30} height={30} viewBox="0 0 24 24">
          <Rect x={7} y={2.5} width={10} height={19} rx={2.5} fill="none" stroke={colors.surface} strokeWidth={2.2} />
          <Path d="M11 18.5h2" stroke={colors.surface} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowText}>Come to the phone for anything else</Text>
      </Pressable>
    </View>
  );
  return (
    <LiveScreen testID="check-in" onPause={onPause} footer={rows}>
      <View style={styles.centre}>
        <View style={styles.pill}>
          <PauseIcon color={adjust.ink} />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.pillText}>{`Paused at ${done} of ${goal}`}</Text>
        </View>
        {short ? null : <CoachStill coach="axel" size={120} />}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={[styles.title, short && styles.shortTitle]}>
          Everything OK?
        </Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sub}>You stepped out of frame mid-set.</Text>
      </View>
    </LiveScreen>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: adjust.wash },
  pillText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: adjust.ink },
  title: { textAlign: 'center', fontFamily: fonts.headingHeavy, fontSize: 42, lineHeight: 48, letterSpacing: -0.5, color: colors.surface },
  shortTitle: { fontSize: 34, lineHeight: 40 },
  sub: { textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 22, lineHeight: 28, color: onDarkSoft },
  rows: { gap: 10 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: onDarkRow },
  rowText: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 24, lineHeight: 30, color: colors.surface },
});
