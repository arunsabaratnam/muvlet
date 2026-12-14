import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { PlanExercise } from '../domain/build-plan';
import { formatClock } from '../logger/use-elapsed';

export type Targets = Omit<PlanExercise, 'exerciseId'>;

type Stepper = {
  label: string;
  value: string;
  /** "sets", "reps, lowest", "rest": names the buttons, e.g. "More sets". */
  noun: string;
  fewer: string;
  more: string;
  onLess: (() => void) | null;
  onMore: (() => void) | null;
};

function Sign({ minus }: { minus?: boolean }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2.4} strokeLinecap="round">
      <Path d={minus ? 'M5 12h14' : 'M12 5v14M5 12h14'} />
    </Svg>
  );
}

function StepperRow({ label, value, noun, fewer, more, onLess, onMore }: Stepper) {
  return (
    <View style={styles.row}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.label}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${fewer} ${noun}`}
        accessibilityState={{ disabled: !onLess }}
        disabled={!onLess}
        onPress={onLess ?? undefined}
        style={[styles.step, !onLess && styles.stepOff]}>
        <Sign minus />
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.value}>
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${more} ${noun}`}
        accessibilityState={{ disabled: !onMore }}
        disabled={!onMore}
        onPress={onMore ?? undefined}
        style={[styles.step, !onMore && styles.stepOff]}>
        <Sign />
      </Pressable>
    </View>
  );
}

type TargetsSheetProps = {
  visible: boolean;
  name: string;
  timed: boolean;
  targets: Targets | null;
  onDone: (targets: Targets) => void;
  onClose: () => void;
};

/** Sets, reps (or seconds) and rest for one exercise in a workout, on steppers. */
export function TargetsSheet({ visible, name, timed, targets, onDone, onClose }: TargetsSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={2} style={styles.title}>
          {name}
        </Text>
      }>
      {targets ? <Steppers key={name} timed={timed} start={targets} onDone={onDone} /> : null}
    </Sheet>
  );
}

const SETS = [1, 10] as const;
const REPS = [1, 50] as const;
const SECONDS = [5, 300] as const;
const REST = [0, 600] as const;

function Steppers({ timed, start, onDone }: { timed: boolean; start: Targets; onDone: (targets: Targets) => void }) {
  const [t, setT] = useState(start);
  const step = timed ? 5 : 1;
  const [low, high] = timed ? SECONDS : REPS;
  const unit = timed ? 'seconds' : 'reps';
  const change = (patch: Partial<Targets>) => setT((was) => ({ ...was, ...patch }));
  const can = (next: number, min: number, max: number) => next >= min && next <= max;

  const rows: Stepper[] = [
    {
      label: 'Sets',
      value: String(t.sets),
      noun: 'sets',
      fewer: 'Fewer',
      more: 'More',
      onLess: can(t.sets - 1, ...SETS) ? () => change({ sets: t.sets - 1 }) : null,
      onMore: can(t.sets + 1, ...SETS) ? () => change({ sets: t.sets + 1 }) : null,
    },
    {
      label: timed ? 'Seconds from' : 'Reps from',
      value: String(t.repsMin),
      noun: `${unit}, lowest`,
      fewer: timed ? 'Fewer' : 'Fewer',
      more: 'More',
      onLess: can(t.repsMin - step, low, high) ? () => change({ repsMin: t.repsMin - step }) : null,
      // The bottom of the range never passes the top.
      onMore: t.repsMin + step <= t.repsMax ? () => change({ repsMin: t.repsMin + step }) : null,
    },
    {
      label: 'to',
      value: String(t.repsMax),
      noun: `${unit}, highest`,
      fewer: 'Fewer',
      more: 'More',
      onLess: t.repsMax - step >= t.repsMin ? () => change({ repsMax: t.repsMax - step }) : null,
      onMore: can(t.repsMax + step, low, high) ? () => change({ repsMax: t.repsMax + step }) : null,
    },
    {
      label: 'Rest',
      value: formatClock(t.restSeconds),
      noun: 'rest',
      fewer: 'Less',
      more: 'More',
      onLess: can(t.restSeconds - 15, ...REST) ? () => change({ restSeconds: t.restSeconds - 15 }) : null,
      onMore: can(t.restSeconds + 15, ...REST) ? () => change({ restSeconds: t.restSeconds + 15 }) : null,
    },
  ];

  return (
    <View style={styles.body}>
      {rows.map((row) => (
        <StepperRow key={row.noun} {...row} />
      ))}
      <Button title="Done" onPress={() => onDone(t)} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  step: {
    width: 48,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stepOff: {
    opacity: 0.35,
  },
  value: {
    minWidth: 56,
    textAlign: 'center',
    fontFamily: fonts.headingHeavy,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
});
