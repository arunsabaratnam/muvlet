import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { content } from '../content';
import type { LiveExercise } from '../data/types';
import { displayWeight, type LoggedSet } from '../domain/history';
import { Drawing } from '../exercises/drawing';
import { SetHeader, SetRow, type RowValues } from './set-row';
import { formatClock } from './use-elapsed';

export type BlockActions = {
  openExercise: (exerciseId: string) => void;
  openMenu: (exIndex: number) => void;
  addSet: (exIndex: number) => void;
  cycleKind: (exIndex: number, setIndex: number) => void;
  setValues: (exIndex: number, setIndex: number, values: RowValues) => void;
  tick: (exIndex: number, setIndex: number, values: RowValues) => void;
  untick: (exIndex: number, setIndex: number) => void;
  deleteSet: (exIndex: number, setIndex: number) => void;
};

type ExerciseBlockProps = {
  exercise: LiveExercise;
  exIndex: number;
  /** The exercise that's up: outlined. */
  current: boolean;
  unit: 'lb' | 'kg';
  /** Last time's working sets, in order. */
  previous: LoggedSet[];
  /** The area this exercise loads that the person asked to go easy on, if any. */
  goEasy: string | null;
  /** The set that was ticked with no weight to go on. */
  askWeightAt: number | null;
  actions: BlockActions;
};

const MARKER = { warmup: 'W', drop: 'D', failure: 'F' } as const;

function ClockIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2.2} strokeLinecap="round">
      <Circle cx={12} cy={13} r={8} />
      <Path d="M12 9v4" />
    </Svg>
  );
}

function DotsIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {[5, 12, 19].map((x) => (
        <Circle key={x} cx={x} cy={12} r={2} fill={colors.textSoft} />
      ))}
    </Svg>
  );
}

const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);

/** One exercise in the workout: its picture and name, its sets, and "+ Add set". */
export const ExerciseBlock = memo(function ExerciseBlock({
  exercise,
  exIndex,
  current,
  unit,
  previous,
  goEasy,
  askWeightAt,
  actions,
}: ExerciseBlockProps) {
  const info = content.exercise(exercise.exerciseId);
  const name = info?.name ?? exercise.exerciseId;
  const loadType = info?.loadType ?? 'weight-reps';
  const timed = loadType === 'duration';

  let working = 0;
  const rows = exercise.sets.map((set, setIndex) => {
    const warmup = set.kind === 'warmup';
    const ordinal = warmup ? -1 : working++;
    const before = warmup ? undefined : previous[ordinal];
    const number = ordinal + 1;
    const label = warmup ? 'Warm-up set' : `Set ${number}`;
    const marker = set.kind === 'normal' ? String(number) : MARKER[set.kind];
    const beforeWeight = before?.weightKg != null ? displayWeight(before.weightKg, unit, before.enteredUnit) : null;
    const previousText = !before
      ? '—'
      : timed
        ? formatClock(before.durationSeconds ?? 0)
        : beforeWeight !== null
          ? `${beforeWeight} × ${before.reps ?? 0}`
          : `${before.reps ?? 0} reps`;
    return (
      <SetRow
        // A tick or untick starts the row afresh from what's saved.
        key={`${set.id}:${set.doneAt ? 'done' : 'open'}`}
        set={set}
        label={label}
        marker={marker}
        loadType={loadType}
        unit={unit}
        weight={set.weightKg !== null ? displayWeight(set.weightKg, unit, set.enteredUnit) : null}
        previous={previousText}
        weightPlaceholder={beforeWeight !== null ? String(beforeWeight) : ''}
        repsPlaceholder={timed ? `${range(exercise.repsMin, exercise.repsMax)}s` : range(exercise.repsMin, exercise.repsMax)}
        needsWeight={askWeightAt === setIndex}
        onCycleKind={() => actions.cycleKind(exIndex, setIndex)}
        onValues={(values) => actions.setValues(exIndex, setIndex, values)}
        onTick={(values) => actions.tick(exIndex, setIndex, values)}
        onUntick={() => actions.untick(exIndex, setIndex)}
        onDelete={() => actions.deleteSet(exIndex, setIndex)}
      />
    );
  });

  return (
    <View accessibilityLabel={name} style={[styles.block, current && styles.current]}>
      <View style={styles.top}>
        <View style={styles.thumb}>
          <Drawing exerciseId={exercise.exerciseId} size={38} />
        </View>
        <Pressable
          accessibilityRole="link"
          onPress={() => actions.openExercise(exercise.exerciseId)}
          style={({ pressed }) => [styles.nameWrap, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.name}>
            {name}
          </Text>
        </Pressable>
        <View accessibilityLabel={`Rest ${formatClock(exercise.restSeconds)}`} style={styles.rest}>
          <ClockIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.restText}>
            {formatClock(exercise.restSeconds)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} options`}
          onPress={() => actions.openMenu(exIndex)}
          hitSlop={4}
          style={({ pressed }) => [styles.menu, pressed && styles.pressed]}>
          <DotsIcon />
        </Pressable>
      </View>
      {goEasy ? (
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.goEasy}>
          {`Go easy: ${goEasy.toLowerCase()}`}
        </Text>
      ) : null}
      <View accessibilityLabel={`${name} sets`} style={styles.table}>
        <SetHeader loadType={loadType} unit={unit} />
        {rows}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add set to ${name}`}
        onPress={() => actions.addSet(exIndex)}
        style={({ pressed }) => [styles.addSet, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.addSetText}>
          + Add set
        </Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  block: {
    gap: 10,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  current: {
    // One pixel more border, less padding, so the content doesn't shift.
    borderWidth: 2,
    padding: 11,
    borderColor: colors.primary,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  nameWrap: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  name: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.primaryPressed,
  },
  rest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  restText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textSoft,
  },
  menu: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goEasy: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12,
    color: colors.textSoft,
  },
  table: {
    gap: 4,
  },
  addSet: {
    minHeight: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  addSetText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    color: colors.text,
  },
  pressed: {
    opacity: 0.7,
  },
});
