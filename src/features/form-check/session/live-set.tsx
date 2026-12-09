import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, MAX_TEXT_GROWTH, stopColors } from '@/constants/theme';
import { CoachStill } from '@/features/today/coach-face';

import type { Cue, CueId } from '../moves/types';
import { formCheckColors } from '../palette';
import type { SessionState } from '../session';
import type { PoseFrame } from '../tracking';
import { BigCount, LiveFooter, LiveScreen, LiveStage, StatusRow } from './live-parts';
import { cleanRep, countOf, GoalDashes, moveLine, onSide, TickIcon } from './parts';

const { adjust, good, onDarkTrack } = formCheckColors;
/** Clean reps in a row before Good shows. */
const GOOD_REPS = 3;
/** Holding this long since a cue last showed brings up Good. */
const GOOD_HOLD_MS = 5000;

/** The live set: the count, your outline with the range bar, and one cue at a time. Muted cues don't spoil a clean rep. */
export function LiveSet({ state, frame, muted, onPause }: { state: SessionState; frame?: PoseFrame; muted: CueId[]; onPause: () => void }) {
  const { move, side, goal, records } = state;
  const hold = goal.type === 'hold';
  const shownId = state.cue?.id;
  const cue = shownId === undefined ? undefined : move.cues.find(c => c.id === shownId);
  // How long the hold had run when a cue last showed.
  const [quietFrom, setQuietFrom] = useState(state.holdMs);
  if (cue && quietFrom !== state.holdMs) setQuietFrom(state.holdMs);
  const clean = hold
    ? state.holdMs - quietFrom >= GOOD_HOLD_MS
    : records.length >= GOOD_REPS && records.slice(-GOOD_REPS).every(r => cleanRep(r, muted));
  return (
    <LiveScreen
      testID="live-set"
      onPause={onPause}
      footer={<LiveFooter title="Walk to the phone to pause" note={`Ends by itself at ${countOf(state).goal}.`} onPause={onPause} />}>
      <StatusRow label="Tracking you" line={moveLine(move, side)} />
      <BigCount state={state} />
      <GoalDashes state={state} done={colors.surface} todo={onDarkTrack} />
      <LiveStage
        frame={frame}
        move={move}
        highlight={cue?.joint ? onSide(cue.joint, side) : undefined}
        range={{
          value: state.tracking.range,
          peaks: records.slice(-3).map(r => r.range),
          labels: move.rangeLabels,
          target: hold ? 'middle' : 'top',
        }}
      />
      <CueCard cue={cue} good={!cue && clean ? move.goodLine : undefined} />
    </LiveScreen>
  );
}

/** A safety cue in the warm stop colours, a form cue to adjust, Good after clean reps, or an empty slot. */
function CueCard({ cue, good: goodLine }: { cue?: Cue; good?: string }) {
  if (cue?.safety) {
    return (
      <View style={[styles.card, styles.limit]}>
        <View style={[styles.tag, { backgroundColor: stopColors.ink }]}>
          <Svg width={14} height={14} viewBox="0 0 24 24">
            <Path d="M3 12h18" stroke={stopColors.wash} strokeWidth={3} strokeLinecap="round" strokeDasharray="4 3" />
          </Svg>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.tagText, { color: stopColors.wash }]}>Your limit</Text>
        </View>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.cueText, { color: stopColors.ink }]}>{cue.text}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.detail}>{cue.detail}</Text>
      </View>
    );
  }
  const look = cue
    ? { wash: adjust.wash, ink: adjust.ink, on: adjust.wash, label: 'Adjust', text: cue.text }
    : goodLine
      ? { wash: good.wash, ink: good.ink, on: colors.surface, label: 'Good', text: goodLine }
      : undefined;
  if (!look) return <View style={styles.slot} />;
  return (
    <View style={[styles.card, styles.row, { backgroundColor: look.wash }]}>
      <CoachStill coach="axel" size={60} />
      <View style={styles.cardText}>
        <View style={[styles.tag, { backgroundColor: look.ink }]}>
          {cue ? (
            <Svg width={14} height={14} viewBox="0 0 24 24">
              <Path d="M20 12H8M12 7l-5 5 5 5" fill="none" stroke={look.on} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ) : (
            <TickIcon color={look.on} />
          )}
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.tagText, { color: look.on }]}>{look.label}</Text>
        </View>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cueText}>{look.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The slot keeps its height, so the outline doesn't jump when a cue comes and goes.
  slot: { minHeight: 96 },
  card: { minHeight: 96, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  limit: { backgroundColor: stopColors.wash },
  cardText: { flex: 1, minWidth: 0, gap: 6 },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingLeft: 8, paddingRight: 10, borderRadius: 999 },
  tagText: { fontFamily: fonts.bodyExtraBold, fontSize: 14, lineHeight: 18 },
  cueText: { fontFamily: fonts.bodyExtraBold, fontSize: 24, lineHeight: 29, color: colors.text },
  detail: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 21, color: stopColors.ink },
});
