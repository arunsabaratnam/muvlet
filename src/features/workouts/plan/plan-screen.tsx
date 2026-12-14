import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { useWorkouts } from '../data/store';
import { buildPlan } from '../domain/build-plan';
import { fitFacts } from '../domain/fit';
import { Drawing } from '../exercises/drawing';
import { useStartWorkout } from '../logger/start-workout';
import { daysLabel, factChip, minutesLabel, placeLabel } from './plan-facts';
import { SwitchSheet } from './switch-sheet';

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function Caret({ open }: { open: boolean }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
    </Svg>
  );
}

const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);

/** One plan from the catalogue (board 6), as it would be built for this person. */
export function PlanScreen({ programId }: { programId: string }) {
  const store = useWorkouts();
  const { content, profile, plan } = store;
  const insets = useSafeAreaInsets();
  const { start, prompt } = useStartWorkout();
  const program = content.program(programId);
  const [open, setOpen] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!program) return null;

  const facts = fitFacts(program, profile, content);
  const built = buildPlan(program, profile, content);
  const fact = factChip(program, facts);
  const mine = plan?.programId === program.id;
  const chosen = program.days[open] ?? program.days[0];
  const chips = [`${daysLabel(program.fit.days)} a week`, minutesLabel(facts.minutes), placeLabel(program.fit.place)];

  const switchPlan = async () => {
    setBusy(true);
    try {
      await store.switchPlan(program.id);
      setSwitching(false);
      router.dismissTo('/workouts');
    } catch {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: mine ? 40 : 120 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to All plans" onPress={() => router.back()} style={styles.back}>
          <BackIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
            All plans
          </Text>
        </Pressable>
        <View style={styles.heading}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
            {program.name}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.summary}>
            {program.summary}
          </Text>
        </View>

        <View style={styles.chips}>
          {mine ? (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chip, styles.mineChip]}>
              Your plan
            </Text>
          ) : null}
          {chips.map((chip) => (
            <Text key={chip} maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.chip}>
              {chip}
            </Text>
          ))}
          {fact ? (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chip, styles.factChip]}>
              {fact}
            </Text>
          ) : null}
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sectionTitle}>
            The workouts
          </Text>
          {program.days.map((day, index) => {
            const expanded = index === open;
            const workout = built.workouts[index];
            const count = workout.exercises.length;
            return (
              <View key={day.id} style={styles.day}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${day.short} · ${count} exercises`}
                  accessibilityState={{ expanded }}
                  onPress={() => setOpen(expanded ? -1 : index)}
                  style={[styles.dayTop, expanded && styles.dayTopOpen]}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.dayName}>
                    {`${day.short} · ${count} exercises`}
                  </Text>
                  <Caret open={expanded} />
                </Pressable>
                {expanded
                  ? workout.exercises.map((e, i) => (
                      <Pressable
                        key={`${e.exerciseId}:${i}`}
                        accessibilityRole="link"
                        onPress={() => router.push(`/workouts/exercise/${e.exerciseId}`)}
                        style={({ pressed }) => [styles.exercise, i < count - 1 && styles.divider, pressed && styles.pressed]}>
                        <View style={styles.thumb}>
                          <Drawing exerciseId={e.exerciseId} size={40} />
                        </View>
                        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.exerciseName}>
                          {content.exercise(e.exerciseId)?.name ?? e.exerciseId}
                        </Text>
                        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.target}>
                          {`${e.sets} × ${range(e.repsMin, e.repsMax)}`}
                        </Text>
                      </Pressable>
                    ))
                  : null}
              </View>
            );
          })}
          {chosen ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => start({ programId: program.id, dayId: chosen.id })}
              style={({ pressed }) => [styles.try, pressed && styles.tryPressed]}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.tryText}>
                {`Try the ${chosen.short} workout once`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      {mine ? null : (
        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) + 6 }]}>
          <Button title="Switch to this plan" onPress={() => setSwitching(true)} />
        </View>
      )}

      <SwitchSheet
        visible={switching}
        name={program.name}
        current={plan?.name ?? null}
        busy={busy}
        onSwitch={switchPlan}
        onClose={() => setSwitching(false)}
      />
      {prompt}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: -6,
  },
  backText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  heading: {
    gap: 6,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    letterSpacing: -0.5,
    color: colors.text,
  },
  summary: {
    fontFamily: fonts.body,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.textSoft,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: colors.text,
  },
  mineChip: {
    borderColor: coachColors.rex.ink,
    backgroundColor: coachColors.rex.ink,
    color: colors.onPrimary,
  },
  factChip: {
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surfaceMuted,
    color: colors.textSoft,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 21,
    color: colors.text,
  },
  day: {
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dayTop: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  dayTopOpen: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  dayName: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
  },
  exercise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  exerciseName: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 15.5,
    color: colors.text,
  },
  target: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  try: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderBottomWidth: 4,
    borderColor: colors.border,
    borderBottomColor: colors.disabledEdge,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  tryPressed: {
    borderBottomWidth: 1,
    marginTop: 3,
  },
  tryText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pressed: {
    opacity: 0.7,
  },
});
