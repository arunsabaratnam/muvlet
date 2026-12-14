import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { coachColors, colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { ActiveWorkout } from '../data/plan-repo';
import { useWorkouts } from '../data/store';
import { moveActions, useReorderDrag } from './reorder';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// The same limits as onboarding's days question.
const MIN_DAYS = 2;
const MAX_DAYS = 5;
const ROW_HEIGHT = 65;

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function Grip() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.6} fill={colors.textFaint} />))}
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

function PlusIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

const count = (n: number) => `${n} exercise${n === 1 ? '' : 's'}`;

type RowProps = {
  workout: ActiveWorkout;
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
};

/** A workout in the plan: drag its handle to reorder, or tap to edit it. */
function WorkoutRow({ workout, index, total, onMove }: RowProps) {
  const { gesture: drag, style } = useReorderDrag(index, total, ROW_HEIGHT, onMove);
  const actions = moveActions(index, total);

  return (
    <Animated.View style={[styles.rowWrap, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${workout.name}, ${count(workout.exercises.length)}`}
        accessibilityHint="Opens the workout to edit"
        accessibilityActions={actions}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'moveUp') onMove(index, index - 1);
          if (event.nativeEvent.actionName === 'moveDown') onMove(index, index + 1);
        }}
        onPress={() => router.push(`/workouts/edit/${workout.id}`)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <GestureDetector gesture={drag}>
          <View style={styles.grip} hitSlop={8}>
            <Grip />
          </View>
        </GestureDetector>
        <View style={styles.rowTexts}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowName}>
            {workout.name}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowDetail}>
            {count(workout.exercises.length)}
          </Text>
        </View>
        <Chevron />
      </Pressable>
    </Animated.View>
  );
}

/** Editing the plan (board 2): its name, training days and the order of its workouts. */
export function EditPlanScreen() {
  const store = useWorkouts();
  const { plan, profile } = store;
  const [name, setName] = useState(plan?.name ?? '');
  // The name as last loaded: a typed name differs from it. A rename or reset elsewhere is
  // followed unless something else was typed.
  const [loadedName, setLoadedName] = useState(plan?.name ?? '');
  if (plan && plan.name !== loadedName) {
    if (name.trim() === loadedName || name.trim() === plan.name) setName(plan.name);
    setLoadedName(plan.name);
  }
  // Leaving by a swipe or the system back keeps a typed name, as Done does.
  const latest = useRef({ name, loadedName, renamePlan: store.renamePlan });
  const left = useRef(false);
  useEffect(() => {
    latest.current = { name, loadedName, renamePlan: store.renamePlan };
  });
  useEffect(
    () => () => {
      const { name: typed, loadedName: was, renamePlan } = latest.current;
      if (!left.current && typed.trim() && typed.trim() !== was) renamePlan(typed.trim()).catch(() => {});
    },
    [],
  );
  const [days, setDays] = useState(profile.days);
  const [limit, setLimit] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!plan) return null;

  const finish = async () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== plan.name) await store.renamePlan(trimmed).catch(() => {});
    left.current = true;
    router.back();
  };

  const toggle = async (day: number) => {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
    if (next.length < MIN_DAYS || next.length > MAX_DAYS) {
      setLimit(true);
      return;
    }
    setLimit(false);
    setDays(next);
    await store.setDays(next).catch(() => setDays(days));
  };

  const move = (from: number, to: number) => {
    const workout = plan.workouts[from];
    if (workout && to >= 0 && to < plan.workouts.length) store.moveWorkout(workout.id, to).catch(() => {});
  };

  const addWorkout = async () => {
    const letter = String.fromCharCode(65 + (plan.workouts.length % 26));
    const id = await store.addWorkout(`Workout ${letter}`).catch(() => null);
    if (id) router.push(`/workouts/edit/${id}`);
  };

  return (
    // Its own gesture root, so rows can be dragged into a new order.
    <GestureHandlerRootView style={styles.screen}>
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Workouts" onPress={finish} style={styles.back}>
            <BackIcon />
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
              Workouts
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={finish} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.doneText}>
              Done
            </Text>
          </Pressable>
        </View>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
          Edit plan
        </Text>

        <View style={styles.field}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
            Name
          </Text>
          <TextInput
            accessibilityLabel="Name"
            value={name}
            onChangeText={setName}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
            Days
          </Text>
          <View style={styles.days}>
            {DAYS.map((day, index) => {
              const on = days.includes(index);
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={day}
                  accessibilityState={{ selected: on }}
                  onPress={() => toggle(index)}
                  style={[styles.day, on && styles.dayOn]}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.dayText, on && styles.dayTextOn]}>
                    {day[0]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {limit ? (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.limit}>
              Pick 2 to 5 days
            </Text>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
            Workouts, in order
          </Text>
          <View style={styles.card}>
            {plan.workouts.map((workout, index) => (
              <WorkoutRow key={workout.id} workout={workout} index={index} total={plan.workouts.length} onMove={move} />
            ))}
            <Pressable accessibilityRole="button" onPress={addWorkout} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
              <PlusIcon />
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.addText}>
                Add a workout
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/plans')} style={({ pressed }) => [styles.switch, pressed && styles.switchPressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.switchText}>
            Switch to another plan
          </Text>
        </Pressable>
        {plan.programId ? (
          <Pressable accessibilityRole="button" onPress={() => setConfirmReset(true)} style={styles.reset}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.resetText}>
              Reset to the original plan
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <Sheet
        visible={confirmReset}
        onClose={() => setConfirmReset(false)}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetTitle}>
            Reset your plan?
          </Text>
        }>
        <View style={styles.sheetBody}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetText}>
            Your workouts go back to how the plan was first built. Workouts you&apos;ve done stay in your history.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              setConfirmReset(false);
              await store.resetPlan().catch(() => {});
            }}
            style={styles.danger}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.dangerText}>
              Reset plan
            </Text>
          </Pressable>
          <Button title="Keep my changes" variant="secondary" onPress={() => setConfirmReset(false)} />
        </View>
      </Sheet>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 18,
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: {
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
  done: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  doneText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    letterSpacing: -0.5,
    color: colors.text,
  },
  field: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  days: {
    flexDirection: 'row',
    gap: 6,
  },
  day: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  dayOn: {
    borderColor: coachColors.rex.ink,
    backgroundColor: coachColors.rex.ink,
  },
  dayText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.textSoft,
  },
  dayTextOn: {
    color: colors.onPrimary,
  },
  limit: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: logColors.failure,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowWrap: {
    backgroundColor: colors.surface,
    borderRadius: 20,
  },
  row: {
    minHeight: ROW_HEIGHT - 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  grip: {
    width: 32,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTexts: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  rowDetail: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  add: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
  },
  addText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  switch: {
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
  switchPressed: {
    borderBottomWidth: 1,
    marginTop: 3,
  },
  switchText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  reset: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.textSoft,
  },
  sheetTitle: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  sheetBody: {
    gap: 10,
  },
  sheetText: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textSoft,
  },
  danger: {
    minHeight: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
  dangerText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.7,
  },
});
