/** Copy and small pieces shared by the in-set screens: the count, its goal, and the set's line. */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';
import { CoachStill } from '@/features/today/coach-face';

import type { CueId, FigureJoint, MoveProfile } from '../moves/types';
import type { SessionState } from '../session';
import type { RepRecord } from '../store';
import type { Side } from '../tracking';

/** Goal dashes stop at this many; past it each dash stands for a share of the goal. */
const MAX_DASHES = 20;
/** Display numerals are full size on screens this tall or taller… */
const TALL = 800;
/** …and this share of it (the live count's 144 pt down to 104 pt) on screens this short or shorter. */
const SHORT = 667;
const SMALLEST = 104 / 144;

/** How big the display numerals are drawn for this screen's height: 1 when tall, down to 104/144. */
export function useDisplayScale() {
  const { height } = useWindowDimensions();
  const tall = Math.max(0, Math.min(1, (height - SHORT) / (TALL - SHORT)));
  return SMALLEST + (1 - SMALLEST) * tall;
}

/** 42000 → '0:42'. */
export function formatTime(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The count so far and the goal: reps as numbers, a hold as m:ss. */
export function countOf(state: SessionState): { done: string; goal: string } {
  const { goal } = state;
  return goal.type === 'hold'
    ? { done: formatTime(state.holdMs), goal: formatTime(goal.seconds * 1000) }
    : { done: String(state.tracking.reps), goal: String(goal.reps) };
}

/** What the set keeps so far: '1 rep', '6 reps', or a hold's '0:42'. */
export function keptOf(state: SessionState) {
  if (state.goal.type === 'hold') return formatTime(state.holdMs);
  const n = state.tracking.reps;
  return `${n} ${n === 1 ? 'rep' : 'reps'}`;
}

/** A rep with no cues, leaving out the ones turned off: they're still recorded, but don't count against it. */
export function cleanRep(record: RepRecord, muted: CueId[]) {
  return record.cues.every(id => muted.includes(id));
}

/** Nothing to keep yet: no reps, or under a second held (it would show as 0:00). */
export function isEmpty(state: SessionState) {
  return state.goal.type === 'hold' ? state.holdMs < 1000 : state.tracking.reps === 0;
}

/** 'Your 6 reps are safe', 'Your 1 rep is safe', 'Your 0:42 is safe'. */
export function yours(state: SessionState, word: string) {
  const plural = state.goal.type === 'reps' && state.tracking.reps !== 1;
  return `Your ${keptOf(state)} ${plural ? 'are' : 'is'} ${word}`;
}

/** 'Bicep curl · left arm', or just the name for a move with no side. */
export function moveLine(move: MoveProfile, side: Side) {
  const label = move.sideLabels?.[side === 'left' ? 0 : 1].toLowerCase();
  return [move.name, label].filter(Boolean).join(' · ');
}

/** Cue joints are stored for the left side; the right side rings the matching joint. */
export function onSide(joint: FigureJoint, side: Side): FigureJoint {
  if (side === 'left') return joint;
  if (joint.endsWith('L')) return `${joint.slice(0, -1)}R` as FigureJoint;
  if (joint.endsWith('R')) return `${joint.slice(0, -1)}L` as FigureJoint;
  return joint;
}

/** One dash per rep of the goal (up to 20), or a bar for a hold. */
export function GoalDashes({ state, done, todo, gap = 4 }: { state: SessionState; done: string; todo: string; gap?: number }) {
  const { goal } = state;
  if (goal.type === 'hold') {
    const share = Math.min(1, state.holdMs / (goal.seconds * 1000));
    return (
      <View style={[styles.bar, { backgroundColor: todo }]}>
        <View style={[styles.bar, { width: `${share * 100}%`, backgroundColor: done }]} />
      </View>
    );
  }
  const count = Math.min(goal.reps, MAX_DASHES);
  const filled = Math.floor((Math.min(state.tracking.reps, goal.reps) * count) / goal.reps);
  return (
    <View style={[styles.dashes, { gap }]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dash, { backgroundColor: i < filled ? done : todo }]} />
      ))}
    </View>
  );
}

export function PauseIcon({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8 5v14M16 5v14" stroke={color} strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}

export function TickIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The set so far on the light screens: its line, the count against the goal, and the dashes. */
export function SetCard({ state, axel }: { state: SessionState; axel?: boolean }) {
  const { done, goal } = countOf(state);
  const unit = state.goal.type === 'reps' ? ` of ${goal} reps` : ` of ${goal}`;
  return (
    <View style={styles.card}>
      <View style={styles.cardText}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cardLine}>{moveLine(state.move, state.side)}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cardCount}>
          {done}
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cardUnit}>{unit}</Text>
        </Text>
        <GoalDashes state={state} done={colors.primary} todo={coachColors.rex.wash} gap={3} />
      </View>
      {axel ? <CoachStill coach="axel" size={72} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 8, borderRadius: 4 },
  dashes: { flexDirection: 'row' },
  dash: { flex: 1, height: 8, borderRadius: 4 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: 20, backgroundColor: colors.surface, borderWidth: 2, borderBottomWidth: 6, borderColor: colors.border,
  },
  cardText: { flex: 1, minWidth: 0, gap: 8 },
  cardLine: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: colors.textSoft },
  cardCount: { fontFamily: fonts.headingHeavy, fontSize: 44, lineHeight: 50, color: colors.primaryPressed, fontVariant: ['tabular-nums'] },
  cardUnit: { fontFamily: fonts.bodyExtraBold, fontSize: 20, color: colors.textSoft },
});
