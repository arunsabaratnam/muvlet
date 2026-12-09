import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { repsLabel } from './format';
import { HowToSheet } from './how-to-sheet';
import type { MoveProfile } from './moves/types';
import { formCheckColors } from './palette';
import type { Findings, SeenCue } from './summary-cues';

const AXEL = coachColors.axel;
const { adjust, good } = formCheckColors;

/** What the set showed, one row per cue, and where it's saved. */
export function WhatISaw({ hold, reps, seen, clean, saved }: { hold: boolean; reps: number } & Findings & { saved: boolean }) {
  const showClean = clean && (hold || reps > 0);
  const rows = seen.length + (showClean ? 1 : 0);
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.h2}>What I saw</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.saved}>{saved ? 'Saved on this phone' : 'Not saved yet'}</Text>
      </View>
      {rows === 0 ? null : (
        <View style={styles.list}>
          {clean && showClean ? (
            <Row ok label={clean.clean} value={hold ? undefined : reps === 1 ? '1 rep' : `All ${reps} reps`} />
          ) : null}
          {seen.map(({ cue, reps: n }) => (
            <Row key={cue.id} ok={false} label={cue.seen} value={hold ? undefined : repsLabel(n)} />
          ))}
        </View>
      )}
    </View>
  );
}

function Row({ ok, label, value }: { ok: boolean; label: string; value?: string }) {
  const tone = ok ? good : adjust;
  return (
    <View style={styles.row}>
      <View style={[styles.mark, { backgroundColor: tone.wash }]}>
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path
            d={ok ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 6v8 M12 18.5v.5'}
            fill="none"
            stroke={tone.ink}
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>{label}</Text>
      {value ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.value, { color: tone.ink }]}>{value}</Text> : null}
    </View>
  );
}

/** The cue to work on next set, or the move's good line when nothing came up. */
export function FocusCard({ move, focus, reps, hold }: { move: MoveProfile; focus?: SeenCue; reps: number; hold: boolean }) {
  const [howTo, setHowTo] = useState<MoveProfile | null>(null);
  const demo = focus && (hold || focus.reps >= 2);
  return (
    <View style={styles.focus}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.focusEyebrow}>{focus ? 'Your focus next set' : 'Keep it up'}</Text>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.focusTitle}>{focus ? focus.cue.text : move.goodLine}</Text>
      {focus && !hold ? (
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.focusBody}>{`It came up on ${focus.reps} of your ${reps} reps.`}</Text>
      ) : null}
      {demo ? (
        <Pressable accessibilityRole="button" onPress={() => setHowTo(move)} style={styles.demo}>
          <View style={styles.dot}>
            <Svg width={10} height={10} viewBox="0 0 24 24">
              <Path d="M8 4l13 8-13 8z" fill={colors.surface} />
            </Svg>
          </View>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.demoText}>See how it&apos;s done</Text>
        </Pressable>
      ) : null}
      <HowToSheet move={howTo} onClose={() => setHowTo(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
  h2: { fontFamily: fonts.heading, fontSize: 21, lineHeight: 26, color: colors.text },
  saved: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  list: { paddingVertical: 2, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20 },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: colors.text },
  value: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20 },
  focus: { backgroundColor: AXEL.wash, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 3 },
  focusEyebrow: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: AXEL.text },
  focusTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 20, lineHeight: 25, color: colors.text },
  focusBody: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.textSoft },
  demo: {
    alignSelf: 'flex-start',
    marginTop: 7,
    minHeight: 44,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: AXEL.shade, alignItems: 'center', justifyContent: 'center' },
  demoText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.text },
});
