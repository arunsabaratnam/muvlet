import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH, stopColors } from '@/constants/theme';

import { repsLabel } from '../format';
import type { CueId, MoveProfile } from '../moves/types';
import { formCheckColors } from '../palette';
import { isEmpty, type SessionState } from '../session';
import type { RepRecord } from '../store';
import { HurtSheet } from './hurt-sheet';
import { keptOf, PauseIcon, SetCard } from './parts';

const AXEL = coachColors.axel;

/**
 * Axel's line on the reps so far: a cue that never came up, then the one seen most. Nothing
 * before the first rep (or for a hold, which has no reps). Muted cues are left out.
 */
export function soFar(move: MoveProfile, records: RepRecord[], muted: CueId[] = []): string | undefined {
  if (!records.length) return undefined;
  const count = (id: CueId) => records.filter(r => r.cues.includes(id)).length;
  const shown = move.cues.filter(cue => !muted.includes(cue.id));
  const seen = shown.filter(cue => count(cue.id) > 0);
  if (!seen.length) return 'Clean so far.';
  const most = seen.reduce((top, cue) => (count(cue.id) > count(top.id) ? cue : top));
  const clean = shown.find(cue => !cue.safety && count(cue.id) === 0);
  const n = count(most.id);
  return [clean && `${clean.clean}.`, `${most.seen} on ${repsLabel(n)}.`].filter(Boolean).join(' ');
}

/**
 * You came to the phone: carry on, end and keep the reps (or leave, with nothing to keep), or
 * something hurts.
 */
export function Paused({ state, muted, onCarryOn, onEnd, onLeave, onHurt }: {
  state: SessionState;
  muted: CueId[];
  onCarryOn: () => void;
  onEnd: () => void;
  onLeave: () => void;
  onHurt: (area: string) => void;
}) {
  const [hurting, setHurting] = useState(false);
  const note = soFar(state.move, state.records, muted);
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <View style={styles.head}>
            <View style={styles.icon}>
              <PauseIcon color={colors.primaryPressed} size={26} />
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>Paused</Text>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sub}>You came to the phone, so I stopped counting.</Text>
          </View>
          <SetCard state={state} />
          {note ? (
            <View style={styles.soFar}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.soFarLabel}>Axel · so far</Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.soFarText}>{note}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.buttons}>
          <Button title="Carry on: I'll count you in" onPress={onCarryOn} />
          {isEmpty(state) ? (
            <Button title="Leave without saving" variant="secondary" onPress={onLeave} />
          ) : (
            <Button title={`End set and keep ${keptOf(state)}`} variant="secondary" onPress={onEnd} />
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => setHurting(true)}
            style={({ pressed }) => [styles.hurts, pressed && styles.pressed]}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={9} fill="none" stroke={stopColors.ink} strokeWidth={2.4} />
              <Path d="M12 7v6M12 16.5v.5" stroke={stopColors.ink} strokeWidth={2.6} strokeLinecap="round" />
            </Svg>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.hurtsText}>Something hurts</Text>
          </Pressable>
        </View>
      </ScrollView>
      <HurtSheet visible={hurting} state={state} onEnd={onHurt} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  top: { gap: 16 },
  head: { gap: 10 },
  icon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: coachColors.rex.wash },
  title: { fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  sub: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.textSoft },
  soFar: { gap: 2, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: AXEL.wash },
  soFarLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 13, lineHeight: 18, color: AXEL.text },
  soFarText: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22, color: colors.text },
  buttons: { gap: 10 },
  // The warm when-to-get-help colours, as a button the size of the others.
  hurts: {
    minHeight: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 18, borderWidth: 2, borderBottomWidth: 4, borderColor: formCheckColors.stopEdge, backgroundColor: stopColors.wash,
  },
  pressed: { borderBottomWidth: 2, transform: [{ translateY: 2 }] },
  hurtsText: { fontFamily: fonts.bodyExtraBold, fontSize: 17, color: stopColors.ink },
});
