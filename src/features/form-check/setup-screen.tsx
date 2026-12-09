import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, Card } from '@/components/ui';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH, stopColors, workoutChipColors } from '@/constants/theme';
import { BackButton } from '@/features/nutrition/add/back-button';
import { useNutritionSettings } from '@/features/nutrition/settings-store';

import { Figure } from './figure';
import { HowToSheet } from './how-to-sheet';
import { SupportBadge } from './library-row';
import { formCheckColors } from './palette';
import type { Kind, MoveProfile, Pose } from './moves/types';
import { useRouteMove } from './route-move';
import { useFormCheck } from './store';
import type { Side } from './tracking';

const AXEL = coachColors.axel;
const FOOTER_PAD = 12;

const KIND_COLORS: Record<Kind, { wash: string; ink: string }> = {
  ...workoutChipColors,
  core: formCheckColors.core,
};
const KIND_LABELS: Record<Kind, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', stretch: 'Stretch' };
const SUPPORT_LABELS = { coaching: 'Coaching', counts: 'Counts only', guide: 'Guide' } as const;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** One move's setup before the camera starts: where the phone goes, which side, and the goal. */
export default function SetupScreen() {
  const move = useRouteMove();
  if (!move) return <Redirect href="/form-check" />;
  if (move.support === 'guide') return <Redirect href={`/form-check/guide/${move.id}`} />;
  return <Setup move={move} />;
}

function Setup({ move }: { move: MoveProfile }) {
  const insets = useSafeAreaInsets();
  const { lastFor } = useFormCheck();
  const { answers } = useNutritionSettings();
  const [howTo, setHowTo] = useState<MoveProfile | null>(null);
  const [side, setSide] = useState<Side>('left');
  const hold = move.goal.type === 'hold';
  const start = move.goal.type === 'hold' ? move.goal.seconds : move.goal.reps;
  const [goal, setGoal] = useState(() => Math.min(move.goalMax, Math.max(move.goalMin, start)));

  const nudge = (by: number) =>
    setGoal((n) => Math.min(move.goalMax, Math.max(move.goalMin, n + by * move.goalStep)));
  const caution = move.area && answers?.limits.includes(move.area) ? move.caution : undefined;

  const last = lastFor(move.id);
  const lastLine = !last
    ? null
    : last.goal.type === 'hold'
      ? `Last time: ${clock(Math.round(last.holdSeconds ?? 0))}`
      : `Last time: ${last.reps} of ${last.goal.reps}`;

  const go = () =>
    router.push({
      pathname: '/form-check/session/[move]',
      params: { move: move.id, ...(move.sideQuestion ? { side } : {}), goal: String(goal) },
    });

  const labels = move.sideLabels;
  const kind = KIND_COLORS[move.kind];

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <BackButton />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="How to do it"
            onPress={() => setHowTo(move)}
            style={styles.pill}>
            <View style={styles.dot}>
              <Svg width={10} height={10} viewBox="0 0 24 24">
                <Path d="M8 4l13 8-13 8z" fill={colors.surface} />
              </Svg>
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.pillText}>
              How to do it
            </Text>
          </Pressable>
        </View>

        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
            {move.name}
          </Text>
          <View style={styles.chips}>
            <Chip label={KIND_LABELS[move.kind]} background={kind.wash} color={kind.ink} />
            <Chip label={move.equipment} background={colors.surface} color={colors.text} border />
            <SupportBadge label={SUPPORT_LABELS[move.support]} />
          </View>
        </View>

        <Card style={styles.card}>
          <View style={styles.cardHead}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.eyebrow}>
              Axel · Where the phone goes
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.placement}>
              {move.placement.title}
            </Text>
          </View>
          <View style={styles.tiles}>
            <Tile ok={false} label={move.placement.dont.label} pose={move.placement.dont.pose} />
            <Tile ok label={move.placement.do.label} pose={move.placement.do.pose} />
          </View>
        </Card>

        {move.sideQuestion && labels ? (
          <Card style={styles.sideCard}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.question}>
              {move.sideQuestion}
            </Text>
            <View accessibilityRole="radiogroup" accessibilityLabel={move.sideQuestion} style={styles.track}>
              {labels.map((label, i) => {
                const on = side === (i === 0 ? 'left' : 'right');
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => setSide(i === 0 ? 'left' : 'right')}
                    style={[styles.option, on && styles.optionOn]}>
                    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.optionText, on && styles.optionTextOn]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ) : null}

        {caution ? (
          <View style={styles.caution}>
            <View style={styles.bang}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bangText}>
                !
              </Text>
            </View>
            <View style={styles.cautionText}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cautionTitle}>
                {`Going easy on your ${move.area!.toLowerCase()}`}
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cautionBody}>
                {caution}
              </Text>
            </View>
          </View>
        ) : null}

        <Card style={styles.goalCard}>
          <View style={styles.goalText}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.placement}>
              {hold ? 'Hold' : 'Rep goal'}
            </Text>
            {lastLine ? (
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.last}>
                {lastLine}
              </Text>
            ) : null}
          </View>
          <Step label={hold ? 'Less time' : 'Fewer reps'} plus={false} onPress={() => nudge(-1)} />
          <Text maxFontSizeMultiplier={1} style={styles.goalNumber}>
            {hold ? clock(goal) : goal}
          </Text>
          <Step label={hold ? 'More time' : 'More reps'} plus onPress={() => nudge(1)} />
        </Card>

        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.footnote}>
          Nothing is recorded. Video stays on this phone.
        </Text>
      </ScrollView>

      {/* The tab bar steps aside here, so the footer clears the home indicator itself. */}
      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        <Button title="Start form check" onPress={go} />
      </View>

      <HowToSheet move={howTo} onClose={() => setHowTo(null)} />
    </SafeAreaView>
  );
}

function Chip({ label, background, color, border }: { label: string; background: string; color: string; border?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: background }, border && styles.chipBorder]}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chipText, { color }]}>
        {label}
      </Text>
    </View>
  );
}

function Tile({ ok, label, pose }: { ok: boolean; label: string; pose: Pose }) {
  const tone = ok ? colors.success : formCheckColors.dont;
  return (
    <View style={styles.tile}>
      <View style={[styles.frame, ok && { borderWidth: 2, borderColor: tone }]}>
        <Figure pose={pose} size={76} color={ok ? colors.primaryPressed : colors.textSoft} />
      </View>
      <View style={styles.tileLabel}>
        <View style={[styles.mark, { backgroundColor: tone }]}>
          <Svg width={12} height={12} viewBox="0 0 24 24">
            <Path
              d={ok ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6 6l12 12M18 6L6 18'}
              fill="none"
              stroke={colors.surface}
              strokeWidth={3.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.tileText}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function Step({ label, plus, onPress }: { label: string; plus: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.step}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d={plus ? 'M5 12H19 M12 5V19' : 'M5 12H19'}
          stroke={colors.primaryPressed}
          strokeWidth={3.6}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: {
    minHeight: 46,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 14,
    backgroundColor: AXEL.wash,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: AXEL.shade, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.text },
  head: { gap: 8 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chipBorder: { borderWidth: 1, borderColor: colors.border },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18 },
  card: { paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  cardHead: { gap: 2 },
  eyebrow: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17, color: AXEL.text },
  placement: { fontFamily: fonts.bodyExtraBold, fontSize: 17, lineHeight: 22, color: colors.text },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minWidth: 0, gap: 6 },
  frame: {
    height: 84,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mark: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tileText: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  sideCard: { paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  track: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  option: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  optionOn: {
    backgroundColor: colors.surface,
    shadowColor: colors.text,
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  optionText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.textSoft },
  optionTextOn: { fontFamily: fonts.bodyExtraBold, color: colors.text },
  question: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: colors.text },
  caution: {
    backgroundColor: stopColors.wash,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bang: { width: 24, height: 24, borderRadius: 12, backgroundColor: stopColors.ink, alignItems: 'center', justifyContent: 'center' },
  bangText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: stopColors.wash },
  cautionText: { flex: 1, gap: 2 },
  cautionTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15, lineHeight: 20, color: stopColors.ink },
  cautionBody: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: stopColors.ink },
  goalCard: { paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalText: { flex: 1, minWidth: 0 },
  last: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.textSoft },
  step: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: coachColors.rex.wash,
    borderWidth: 1,
    borderBottomWidth: 4,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalNumber: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    color: colors.primaryPressed,
  },
  footnote: { textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18, color: colors.textSoft },
  footer: {
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
