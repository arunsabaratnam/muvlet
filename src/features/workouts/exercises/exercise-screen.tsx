import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { Equipment, Exercise } from '../content/types';
import { applyPick } from '../data/pick';
import { useWorkouts } from '../data/store';
import { Drawing } from './drawing';
import { SwapSheet } from './swap-sheet';

export const DRAWING_CREDIT = 'Adapted from Everkinetic (Greg Priday), CC BY-SA 4.0';

const KIT: Record<Equipment, string> = {
  dumbbells: 'dumbbells',
  barbell: 'a barbell',
  bench: 'a bench',
  'incline-bench': 'an incline bench',
  rack: 'a rack',
  cable: 'a cable machine',
  machine: 'a machine',
  kettlebell: 'a kettlebell',
  bands: 'bands',
  'pullup-bar': 'a pull-up bar',
  bodyweight: 'no equipment',
  other: 'other kit',
};

const LEVEL = { 1: 'Good first move', 2: 'Takes practice', 3: 'Advanced' } as const;

/** "Dumbbells and a bench", "A barbell, a rack and a bench", or "No equipment". */
export function kitPhrase(exercise: Exercise): string {
  const kit = exercise.equipment.filter((item) => item !== 'bodyweight');
  if (!kit.length) return 'No equipment';
  const words = kit.map((item) => KIT[item]);
  const text = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "rest 2 min" or "rest 1:30". */
function restLabel(seconds: number) {
  if (seconds % 60 === 0) return `rest ${seconds / 60} min`;
  return `rest ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function CameraIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.onPrimary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <Circle cx={12} cy={13} r={3.5} />
    </Svg>
  );
}

function Chevron() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9 6l6 6-6 6" />
    </Svg>
  );
}

type ExerciseScreenProps = {
  exerciseId: string;
  /** Opened from the workout in progress: no plan swap from here. */
  inWorkout?: boolean;
};

/** One exercise (board 9): how it looks, how to do it, where it's felt, and swaps in the plan. */
export function ExerciseScreen({ exerciseId, inWorkout = false }: ExerciseScreenProps) {
  const store = useWorkouts();
  const { content, plan, profile } = store;
  const { width } = useWindowDimensions();
  const [swapping, setSwapping] = useState(false);
  const exercise = content.exercise(exerciseId);

  // Where it sits in the plan: the first workout that has it.
  const workout = plan?.workouts.find((w) => w.exercises.some((e) => e.exerciseId === exerciseId));
  const index = workout?.exercises.findIndex((e) => e.exerciseId === exerciseId) ?? -1;
  const row = workout?.exercises[index];

  // "Pick any exercise" comes back here from the library with one pick, swapped in at once.
  const { listen } = store.pick;
  const workoutId = workout?.id;
  useEffect(() => {
    if (!workoutId || inWorkout) return;
    return listen(workoutId, (result) => {
      if (result.target.kind !== 'swap-workout') return;
      const rows = (plan?.workouts.find((w) => w.id === workoutId)?.exercises ?? []).map(({ id: _id, ...e }) => e);
      const to = result.ids[0];
      // Saved, then this page becomes the new exercise's, as a swap from the sheet does. The
      // library has gone back by then.
      store
        .saveWorkoutExercises(workoutId, applyPick(rows, result, profile, content))
        .then(() => {
          if (to) router.replace(`/workouts/exercise/${to}`);
        })
        .catch(() => {});
    });
  }, [listen, workoutId, inWorkout, plan, profile, content, store]);

  if (!exercise) return null;

  const swapTo = async (to: Exercise) => {
    if (!workout || index < 0) return;
    setSwapping(false);
    const rows = workout.exercises.map(({ id: _id, ...e }) => e);
    const next = applyPick(rows, { target: { kind: 'swap-workout', workoutId: workout.id, index }, ids: [to.id] }, profile, content);
    await store.saveWorkoutExercises(workout.id, next).catch(() => {});
    router.replace(`/workouts/exercise/${to.id}`);
  };

  const pickAny = () => {
    if (!workout || index < 0) return;
    setSwapping(false);
    store.pick.begin({ kind: 'swap-workout', workoutId: workout.id, index });
    router.push('/workouts/exercises?pick=1');
  };

  const chips = [exercise.primary[0].charAt(0).toUpperCase() + exercise.primary[0].slice(1), kitPhrase(exercise)];
  const drawingSize = Math.min(width - 40 - 30, 420);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <BackIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
            {inWorkout ? 'Workout' : 'Exercises'}
          </Text>
        </Pressable>

        <View style={styles.figure}>
          <Drawing exerciseId={exercise.id} size={drawingSize} frame="both" />
          {exercise.drawing ? (
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.credit}>
              {DRAWING_CREDIT}
            </Text>
          ) : null}
        </View>

        <View style={styles.heading}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
            {exercise.name}
          </Text>
          <View style={styles.chips}>
            {chips.map((chip) => (
              <Text key={chip} maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.chip}>
                {chip}
              </Text>
            ))}
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.chip, exercise.level === 1 && styles.firstMove]}>
              {LEVEL[exercise.level as 1 | 2 | 3] ?? LEVEL[2]}
            </Text>
          </View>
        </View>

        {workout && row && !inWorkout ? (
          <View style={styles.planCard}>
            <View style={styles.planTexts}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.planKicker}>
                In your plan
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.planLine}>
                {`${workout.name} · ${row.sets} × ${range(row.repsMin, row.repsMax)} · ${restLabel(row.restSeconds)}`}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Swap ${exercise.name}`}
              onPress={() => setSwapping(true)}
              style={({ pressed }) => [styles.swap, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.swapText}>
                Swap
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sectionTitle}>
            How to do it
          </Text>
          {exercise.steps.map((step, i) => (
            <View key={step} style={styles.step}>
              <View style={styles.stepNumber}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.stepNumberText}>
                  {String(i + 1)}
                </Text>
              </View>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.stepText}>
                {step}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.feel}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.feelLabel}>
            You should feel it in
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.feelText}>
            {exercise.feel}
          </Text>
        </View>

        {exercise.formCheck && !inWorkout ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Axel can talk you through it, open in Form check"
            // Form check's own list goes underneath, so its Back stays in Form check
            // instead of falling through to Today.
            onPress={() => router.push(`/form-check/${exercise.id}`, { withAnchor: true })}
            style={({ pressed }) => [styles.formCheck, pressed && styles.pressed]}>
            <View style={styles.formCheckIcon}>
              <CameraIcon />
            </View>
            <View style={styles.planTexts}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.formCheckTitle}>
                Axel can talk you through it
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.formCheckLink}>
                Open in Form check
              </Text>
            </View>
            <Chevron />
          </Pressable>
        ) : null}
      </ScrollView>

      <SwapSheet visible={swapping} exercise={exercise} onSwap={swapTo} onPickAny={pickAny} onClose={() => setSwapping(false)} />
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
    paddingBottom: 40,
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
  figure: {
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  credit: {
    fontFamily: fonts.body,
    fontSize: 12,
    textAlign: 'center',
    color: colors.textMuted,
  },
  heading: {
    gap: 10,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    lineHeight: 34,
    color: colors.text,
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
  firstMove: {
    borderColor: coachColors.sage.wash,
    backgroundColor: coachColors.sage.wash,
    color: coachColors.sage.text,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: coachColors.rex.wash,
  },
  planTexts: {
    flex: 1,
    gap: 2,
  },
  planKicker: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: coachColors.rex.text,
  },
  planLine: {
    fontFamily: fonts.bodyBold,
    fontSize: 15.5,
    color: colors.text,
  },
  swap: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 13,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  swapText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: coachColors.rex.text,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 21,
    color: colors.text,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
  stepNumberText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  stepText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
  },
  feel: {
    gap: 8,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  feelLabel: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: colors.textSoft,
  },
  feelText: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
  },
  formCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: coachColors.axel.wash,
  },
  formCheckIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: coachColors.axel.ink,
  },
  formCheckTitle: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15.5,
    color: colors.text,
  },
  formCheckLink: {
    fontFamily: fonts.bodyBold,
    fontSize: 13.5,
    color: coachColors.axel.text,
  },
  pressed: {
    opacity: 0.7,
  },
});
