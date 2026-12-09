import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { Figure, poseFromFrame } from '../figure';
import type { MoveProfile } from '../moves/types';
import { formCheckColors } from '../palette';
import type { AudioRoute } from '../pose-camera';
import type { FrameCheck } from '../session';
import { useFormCheck } from '../store';
import type { PoseFrame, Side } from '../tracking';
import { TestButton, useVoiceTest, VoiceChip, VoiceSheet } from '../voice-sheet';

const { adjust, good, tracking } = formCheckColors;
const FIGURE = 300;

/** What to tell the person, in the order they fix things. */
const FIRST_FIX: { key: keyof FrameCheck; text: string }[] = [
  { key: 'inView', text: 'Step back a little' },
  { key: 'onlyYou', text: 'Only you in frame, please' },
  { key: 'light', text: 'Find more light' },
  { key: 'steady', text: 'Hold still a moment' },
];
const TILES: { key: keyof FrameCheck; label: string; said: string }[] = [
  { key: 'steady', label: 'Steady', said: 'Phone upright and steady' },
  { key: 'inView', label: 'In view', said: 'Your whole body in view' },
  { key: 'light', label: 'Light', said: 'Enough light' },
  { key: 'onlyYou', label: 'Only you', said: 'Only you in frame' },
];

/** `${name} · ${side} · ${goal}`, leaving the side out for a move that has none. */
export function setLine(move: MoveProfile, side: Side, goal: number) {
  const label = move.sideLabels?.[side === 'left' ? 0 : 1].toLowerCase();
  const amount = move.goal.type === 'hold' ? `${goal} seconds` : `${goal} reps`;
  return [move.name, label, amount].filter(Boolean).join(' · ');
}

/**
 * Get in frame: the live outline against the target, and the four checks that start the set.
 * Axel's voice can be changed and tested here, before the set starts.
 */
export function GetInFrame({ move, side, goal, checks, frame, route, onTest, onHold, onCancel }: {
  move: MoveProfile;
  side: Side;
  goal: number;
  checks: FrameCheck;
  frame?: PoseFrame;
  route: AudioRoute;
  onTest: () => void;
  /** The voice sheet is open (true) or gone (false): the countdown waits while it's open. */
  onHold: (held: boolean) => void;
  onCancel: () => void;
}) {
  const fix = FIRST_FIX.find(item => !checks[item.key]);
  const closer = move.sideLabels?.[side === 'left' ? 0 : 1];
  const { voice } = useFormCheck().settings;
  const [voiceOpen, setVoiceOpen] = useState(false);
  const test = useVoiceTest(voice, route, onTest);
  useEffect(() => {
    if (!voiceOpen) return;
    onHold(true);
    return () => onHold(false);
  }, [voiceOpen, onHold]);
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={styles.cancel}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <View style={styles.voice}>
            <VoiceChip voice={voice} onPress={() => setVoiceOpen(true)} />
            <TestButton title="Test" label="Test Axel's voice" disabled={test.disabled} onPress={test.press} />
          </View>
        </View>
        {test.connect ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="alert" style={styles.connect}>
            Connect headphones to hear Axel.
          </Text>
        ) : null}
        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>Get in frame</Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sub}>{setLine(move, side, goal)}</Text>
        </View>
        <View style={styles.placement}>
          <Figure pose={move.placement.do.pose} size={52} color={colors.primaryPressed} />
          <View style={styles.placementText}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.placementTitle}>{move.placement.title}</Text>
            {closer ? <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.placementNote}>{`${closer} closer to the phone`}</Text> : null}
          </View>
        </View>
        <View style={styles.stage}>
          <Figure pose={move.keyPoses[0]} size={FIGURE} color={colors.surface} ghost />
          {frame ? (
            <View testID="frame-outline" style={styles.overlay}>
              <Figure pose={poseFromFrame(frame, move.view)} size={FIGURE} color={tracking} />
            </View>
          ) : null}
          <View style={styles.pillRow}>
            <View accessibilityRole="alert" style={[styles.pill, { backgroundColor: fix ? adjust.wash : good.wash }]}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.pillText, { color: fix ? adjust.ink : good.ink }]}>
                {fix ? fix.text : 'Looking good'}
              </Text>
            </View>
          </View>
        </View>
        <View accessibilityLabel="Ready checks" style={styles.tiles}>
          {TILES.map(tile => {
            const done = checks[tile.key];
            return (
              <View key={tile.key} accessible accessibilityLabel={`${tile.label}: ${done ? 'done' : 'not yet'}`} style={styles.tile}>
                <View style={[styles.badge, { backgroundColor: done ? good.wash : adjust.wash }]}>
                  {done ? (
                    <Svg width={24} height={24} viewBox="0 0 24 24">
                      <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={good.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  ) : <View style={styles.pending} />}
                </View>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.tileText, { color: done ? colors.text : adjust.ink }]}>{tile.label}</Text>
              </View>
            );
          })}
        </View>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.footnote}>
          Starts by itself when all four are green. Nothing is recorded.
        </Text>
      </ScrollView>
      <VoiceSheet visible={voiceOpen} move={move} route={route} onTest={onTest} onClose={() => setVoiceOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  voice: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, flexShrink: 1 },
  connect: { textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19, color: coachColors.axel.text },
  cancel: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  cancelText: { fontFamily: fonts.bodyExtraBold, fontSize: 17, color: colors.primaryPressed },
  head: { gap: 2 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: colors.text },
  sub: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.textSoft },
  placement: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 10, paddingRight: 14,
    borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  placementText: { flex: 1, minWidth: 0, gap: 2 },
  placementTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  placementNote: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  stage: { height: 330, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute' },
  pillRow: { position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center' },
  pill: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  pillText: { fontFamily: fonts.bodyExtraBold, fontSize: 20, lineHeight: 24 },
  tiles: {
    flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 6, gap: 4,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20,
  },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  pending: { width: 14, height: 14, borderRadius: 7, backgroundColor: adjust.ink },
  tileText: { fontFamily: fonts.bodyExtraBold, fontSize: 14, lineHeight: 18 },
  footnote: { textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
});
