import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, Card } from '@/components/ui';
import { colors, fonts, MAX_TEXT_GROWTH, stopColors } from '@/constants/theme';
import { CoachStill } from '@/features/today/coach-face';

import { FixCountSheet } from './fix-count-sheet';
import { formatTime, repsLabel } from './format';
import type { MoveProfile } from './moves/types';
import { RepChart } from './rep-chart';
import { useRouteMove } from './route-move';
import { moveLine } from './session/parts';
import { useFormCheck, type SetResult } from './store';
import { FocusCard, WhatISaw } from './summary-parts';
import { findings } from './summary-cues';

const FOOTER_PAD = 12;

/** The set that just ended, or the last one for this move: counts, a rep-by-rep chart and what to work on. */
export default function SummaryScreen() {
  const move = useRouteMove();
  const { pending, lastFor } = useFormCheck();
  if (!move) return <Redirect href="/form-check" />;
  const result = pending?.move === move.id ? pending : lastFor(move.id);
  if (!result) return <Redirect href={`/form-check/${move.id}`} />;
  return <Summary move={move} result={result} />;
}

function Summary({ move, result }: { move: MoveProfile; result: SetResult }) {
  const insets = useSafeAreaInsets();
  const { results, settings } = useFormCheck();
  const [fixing, setFixing] = useState(false);
  const hold = result.goal.type === 'hold';
  const saved = results.some(r => r.id === result.id);
  const { seen, clean } = findings(move, result, settings.mutedCues);
  const focus = result.hurt ? undefined : seen[0];
  const hadCue = (r: SetResult['records'][number]) => r.cues.some(id => !settings.mutedCues.includes(id));

  const goalAmount = result.goal.type === 'hold' ? result.goal.seconds : result.goal.reps;
  const done = result.goal.type === 'hold' ? formatTime((result.holdSeconds ?? 0) * 1000) : String(result.reps);
  const of = result.goal.type === 'hold' ? formatTime(goalAmount * 1000) : repsLabel(goalAmount);
  const reached = hold ? (result.holdSeconds ?? 0) >= goalAmount : result.reps >= goalAmount;

  const again = () =>
    router.replace({
      pathname: '/form-check/session/[move]',
      params: { move: move.id, ...(result.side ? { side: result.side } : {}), goal: String(goalAmount) },
    });
  const leave = () => router.dismissTo('/form-check');

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
            Set summary
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.line}>
            {result.side ? moveLine(move, result.side) : move.name}
          </Text>
        </View>

        {result.hurt ? (
          <View style={styles.hurt}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.hurtText}>
              You stopped because something hurt. Rest today.
            </Text>
          </View>
        ) : null}

        <Card style={styles.card}>
          <View style={styles.cardMain}>
            <View style={styles.countRow}>
              <View style={styles.amount}>
                <Text testID="result-count" maxFontSizeMultiplier={1} style={styles.count}>{done}</Text>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.of}>
                  {`of ${of} · ${reached ? 'well done' : 'nice effort'}`}
                </Text>
              </View>
              {hold ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel="Fix the count" onPress={() => setFixing(true)} style={styles.fix}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.fixText}>Fix</Text>
                  <Svg width={14} height={14} viewBox="0 0 24 24">
                    <Path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke={colors.textSoft} strokeWidth={2.2} strokeLinejoin="round" />
                  </Svg>
                </Pressable>
              )}
            </View>
            {result.goal.type === 'reps' ? (
              <RepChart records={result.records} reps={result.reps} goal={result.goal.reps} hadCue={hadCue} />
            ) : null}
          </View>
          <CoachStill coach="axel" size={56} />
        </Card>

        <WhatISaw
          hold={hold}
          reps={result.reps}
          seen={seen}
          clean={clean}
          saved={saved}
        />

        {result.hurt ? null : <FocusCard move={move} focus={focus} reps={result.reps} hold={hold} />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        {result.hurt ? (
          <Button title="Done" onPress={leave} />
        ) : (
          <>
            <Button title="Try another set" onPress={again} />
            <Pressable accessibilityRole="button" onPress={leave} style={styles.change}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.changeText}>Change exercise</Text>
            </Pressable>
          </>
        )}
      </View>

      {hold ? null : <FixCountSheet result={result} visible={fixing} onClose={() => setFixing(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  head: { gap: 2 },
  title: { fontFamily: fonts.headingHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  line: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.textSoft },
  hurt: { backgroundColor: stopColors.wash, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16 },
  hurtText: { fontFamily: fonts.bodyExtraBold, fontSize: 17, lineHeight: 22, color: stopColors.ink },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 },
  cardMain: { flex: 1, minWidth: 0, gap: 10 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  amount: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  count: { fontFamily: fonts.headingHeavy, fontSize: 44, lineHeight: 48, color: colors.primaryPressed, fontVariant: ['tabular-nums'] },
  of: { fontFamily: fonts.bodyExtraBold, fontSize: 18, lineHeight: 24, color: colors.textSoft },
  fix: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fixText: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: colors.text },
  footer: {
    gap: 4,
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  change: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  changeText: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: colors.primaryPressed },
});
