/** The dark screens read from 2 m away during a set: live, lost, and Everything OK?. */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { Figure, poseFromFrame } from '../figure';
import type { FigureJoint, MoveProfile } from '../moves/types';
import { formCheckColors } from '../palette';
import type { SessionState } from '../session';
import type { PoseFrame } from '../tracking';
import { countOf, PauseIcon } from './parts';

const { adjust, tracking, onDarkSoft, onDarkHint, onDarkDim, onDarkLine, onDarkGlass } = formCheckColors;
/** The outline's size until its row has been measured. */
const FIGURE = 240;

/**
 * One dark column filling the screen, so a long cue at a large text size pushes the outline
 * smaller instead of covering it. A tap anywhere pauses; VoiceOver uses the labelled Pause button.
 */
export function LiveScreen({ onPause, testID, children }: { onPause: () => void; testID: string; children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <Pressable accessible={false} testID={testID} onPress={onPause} style={styles.column}>
        {children}
      </Pressable>
    </SafeAreaView>
  );
}

/** 'Tracking you' with a green dot, or a paused pill, and the set's line. */
export function StatusRow({ label, line, paused }: { label: string; line?: string; paused?: boolean }) {
  return (
    <View style={styles.status}>
      <View style={[styles.pill, paused && { backgroundColor: adjust.wash }]}>
        {paused ? <PauseIcon color={adjust.ink} /> : <View style={styles.dot} />}
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.pillText, paused && { color: adjust.ink }]}>{label}</Text>
      </View>
      {line ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.line}>{line}</Text> : null}
    </View>
  );
}

/** The giant count (or hold timer) and its goal: display numerals, so they don't grow with text size. */
export function BigCount({ state, dim }: { state: SessionState; dim?: boolean }) {
  const { done, goal } = countOf(state);
  const hold = state.goal.type === 'hold';
  const said = hold ? `${done} of ${goal}` : `${done} of ${goal} reps`;
  return (
    <View
      accessible
      accessibilityRole={hold ? 'timer' : 'text'}
      accessibilityLabel={dim ? `${said}, counting paused` : said}
      style={[styles.count, dim && styles.dim]}>
      <Text maxFontSizeMultiplier={1} style={hold ? styles.timer : styles.reps}>{done}</Text>
      <Text maxFontSizeMultiplier={1} style={[hold ? styles.timerGoal : styles.repsGoal, dim && { color: colors.surface }]}>
        {`/ ${goal}`}
      </Text>
    </View>
  );
}

/** The flexible middle row: the outline from the camera, sized to the space left, and what sits beside it. */
export function LiveStage({ frame, move, highlight, ghost, children }: {
  frame?: PoseFrame;
  move: MoveProfile;
  highlight?: FigureJoint;
  ghost?: boolean;
  children?: ReactNode;
}) {
  const [box, setBox] = useState<{ width: number; height: number }>();
  const size = box ? Math.floor(Math.min(box.width, box.height)) : FIGURE;
  return (
    <View style={styles.stage}>
      <View
        testID="live-figure"
        style={styles.figure}
        onLayout={({ nativeEvent: { layout } }) =>
          setBox(was => (was?.width === layout.width && was.height === layout.height ? was : { width: layout.width, height: layout.height }))
        }>
        {frame && size > 0 ? (
          <Figure
            pose={poseFromFrame(frame, move.view)}
            size={size}
            color={colors.surface}
            highlight={highlight ? { joint: highlight, color: adjust.wash } : undefined}
            ghost={ghost}
            accessibilityLabel="Your outline from the camera"
          />
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** What to do from 2 m away, and a Pause button for anyone at the phone. */
export function LiveFooter({ title, note, onPause }: { title: string; note: string; onPause: () => void }) {
  return (
    <View style={styles.footer}>
      <Svg width={28} height={28} viewBox="0 0 24 24">
        <G fill="none" stroke={onDarkHint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={13} cy={4} r={2} />
          <Path d="M11 21l1.5-6-2.5-2.5 1-5 3 3h3M7 21l2-5M10 8L7 10v3" />
        </G>
      </Svg>
      <View style={styles.footerText}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.footerTitle}>{title}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.footerNote}>{note}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pause"
        onPress={onPause}
        style={({ pressed }) => [styles.pause, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.pauseText}>Pause</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.text },
  column: { flex: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 12 },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: onDarkGlass },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: tracking },
  pillText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.surface },
  line: { flexShrink: 1, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: onDarkSoft },
  count: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  dim: { opacity: 0.6 },
  reps: { fontFamily: fonts.headingHeavy, fontSize: 136, lineHeight: 144, letterSpacing: -3, color: colors.surface, fontVariant: ['tabular-nums'] },
  repsGoal: { fontFamily: fonts.headingHeavy, fontSize: 40, lineHeight: 44, color: onDarkDim },
  timer: { fontFamily: fonts.headingHeavy, fontSize: 116, lineHeight: 128, letterSpacing: -3, color: colors.surface, fontVariant: ['tabular-nums'] },
  timerGoal: { fontFamily: fonts.headingHeavy, fontSize: 30, lineHeight: 34, color: onDarkDim },
  stage: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  figure: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footerText: { flex: 1, minWidth: 0 },
  footerTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 16, lineHeight: 21, color: colors.surface },
  footerNote: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 19, color: onDarkHint },
  pause: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: onDarkLine, borderRadius: 14,
  },
  pressed: { opacity: 0.7 },
  pauseText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.surface },
});
