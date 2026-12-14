import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { LoadType } from '../content/types';
import type { LiveSet } from '../data/types';
import { formatClock } from './use-elapsed';

export type SetField = 'weight' | 'reps' | 'duration';

/** What's typed in a row, as numbers; null for a blank cell. */
export type RowValues = Partial<Record<SetField, number | null>>;

type SetRowProps = {
  set: LiveSet;
  /** "Set 1", or "Warm-up set". */
  label: string;
  /** What the first column shows: the set's number, or W, D or F for its kind. */
  marker: string;
  loadType: LoadType;
  unit: 'lb' | 'kg';
  /** The set's value as the person typed it, in their unit (for the weight cell). */
  weight: number | null;
  /** Last time's set at this place, e.g. "120 × 12", or "—". */
  previous: string;
  weightPlaceholder: string;
  repsPlaceholder: string;
  /** Ticked with no weight to go on: the weight cell asks to be filled. */
  needsWeight: boolean;
  onCycleKind: () => void;
  /** Typing, saved after a pause. */
  onValues: (values: RowValues) => void;
  /** Ticked: with whatever is typed, saved at once. */
  onTick: (values: RowValues) => void;
  onUntick: () => void;
  onDelete: () => void;
};

const QUIET_MS = 300;

const text = (value: number | null) => (value === null ? '' : String(value));
const parse = (value: string, whole: boolean): number | null => {
  const n = whole ? parseInt(value, 10) : parseFloat(value.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const KIND_COLOR: Record<LiveSet['kind'], string> = {
  normal: colors.text,
  warmup: logColors.warmup,
  drop: logColors.drop,
  failure: logColors.failure,
};
const KIND_NAME: Record<LiveSet['kind'], string> = { normal: 'normal', warmup: 'warm-up', drop: 'drop set', failure: 'to failure' };

function Tick() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.onPrimary} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

/**
 * One set: its kind, last time's set, the cells to type in, and the done tick. What's typed stays
 * here until a pause or a tick, so typing never waits on the database.
 */
export const SetRow = memo(function SetRow(props: SetRowProps) {
  const { set, label, marker, loadType, unit, previous, needsWeight } = props;
  const done = set.doneAt !== null;
  const timed = loadType === 'duration';
  const weighted = loadType === 'weight-reps';

  const [weight, setWeight] = useState(() => text(props.weight));
  const [reps, setReps] = useState(() => text(set.reps));
  const [seconds, setSeconds] = useState(() => text(set.durationSeconds));
  // A tick or untick fills the cells from what was saved (a blank tick takes the placeholders).
  // The row itself stays, so a screen reader keeps its place on it.
  const [seenDone, setSeenDone] = useState(set.doneAt);
  if (seenDone !== set.doneAt) {
    setSeenDone(set.doneAt);
    setWeight(text(props.weight));
    setReps(text(set.reps));
    setSeconds(text(set.durationSeconds));
  }
  const pending = useRef<RowValues>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(props);
  const weightInput = useRef<TextInput>(null);
  useEffect(() => {
    latest.current = props;
  });

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const values = pending.current;
    pending.current = {};
    if (Object.keys(values).length) latest.current.onValues(values);
  };

  // Ticked with nothing to go on: the weight is what's missing.
  useEffect(() => {
    if (needsWeight) weightInput.current?.focus();
  }, [needsWeight]);

  // Anything still waiting is saved when the row goes away.
  useEffect(
    () => () => {
      const waiting = timer;
      if (waiting.current) clearTimeout(waiting.current);
      const values = pending.current;
      if (Object.keys(values).length) latest.current.onValues(values);
    },
    [],
  );

  const type = (field: SetField, value: string, update: (value: string) => void) => {
    update(value);
    pending.current = { ...pending.current, [field]: parse(value, field !== 'weight') };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, QUIET_MS);
  };

  const tick = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = {};
    if (done) return props.onUntick();
    props.onTick({
      ...(weighted ? { weight: parse(weight, false) } : {}),
      ...(timed ? { duration: parse(seconds, true) } : { reps: parse(reps, true) }),
    });
  };

  const cell = (value: number | null, shown: string, width: object) => (
    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.doneValue, width]}>
      {value === null ? '—' : shown}
    </Text>
  );

  const unitName = unit === 'lb' ? 'pounds' : 'kilograms';
  // Swiping is the only way to Delete by sight; screen readers get it as an action.
  const deleteAction = {
    accessibilityActions: [{ name: 'delete', label: `Delete ${label.toLowerCase()}` }],
    onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => {
      if (event.nativeEvent.actionName === 'delete') props.onDelete();
    },
  };
  const row = (
    <View style={[styles.row, done && styles.doneRow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${KIND_NAME[set.kind]}`}
        accessibilityHint="Changes the kind of set"
        {...deleteAction}
        onPress={props.onCycleKind}
        hitSlop={4}
        style={styles.marker}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.markerText, { color: KIND_COLOR[set.kind] }]}>
          {marker}
        </Text>
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={1} style={styles.previous}>
        {previous}
      </Text>
      {weighted ? (
        done ? (
          cell(props.weight, text(props.weight), styles.weight)
        ) : (
          <TextInput
            ref={weightInput}
            accessibilityLabel={`${label} weight in ${unitName}`}
            value={weight}
            onChangeText={(value) => type('weight', value, setWeight)}
            placeholder={props.weightPlaceholder}
            placeholderTextColor={colors.textFaint}
            keyboardType="decimal-pad"
            selectTextOnFocus
            autoFocus={needsWeight}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={[styles.input, styles.weight, needsWeight && styles.inputAsking]}
          />
        )
      ) : null}
      {done ? (
        timed ? cell(set.durationSeconds, formatClock(set.durationSeconds ?? 0), styles.time) : cell(set.reps, text(set.reps), styles.reps)
      ) : (
        <TextInput
          accessibilityLabel={timed ? `${label} seconds` : `${label} reps`}
          value={timed ? seconds : reps}
          onChangeText={(value) => (timed ? type('duration', value, setSeconds) : type('reps', value, setReps))}
          placeholder={props.repsPlaceholder}
          placeholderTextColor={colors.textFaint}
          keyboardType="number-pad"
          selectTextOnFocus
          maxFontSizeMultiplier={MAX_TEXT_GROWTH}
          style={[styles.input, timed ? styles.time : styles.reps]}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={done ? `${label} done` : `Mark ${label.toLowerCase()} done`}
        accessibilityState={{ checked: done }}
        {...deleteAction}
        onPress={tick}
        hitSlop={4}
        style={[styles.tick, done && styles.ticked]}>
        {done ? <Tick /> : null}
      </Pressable>
    </View>
  );

  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={40}
      renderRightActions={() => (
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${label.toLowerCase()}`} onPress={props.onDelete} style={styles.delete}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.deleteText}>
            Delete
          </Text>
        </Pressable>
      )}>
      {row}
    </ReanimatedSwipeable>
  );
});

/** The set table's column titles, which follow the exercise's kind of load. */
export function SetHeader({ loadType, unit }: { loadType: LoadType; unit: 'lb' | 'kg' }) {
  const titles: [string, object?][] = [
    ['SET', styles.markerColumn],
    ['PREVIOUS', styles.previous],
    ...(loadType === 'weight-reps' ? ([[unit.toUpperCase(), styles.weight]] as [string, object][]) : []),
    loadType === 'duration' ? ['TIME', styles.time] : ['REPS', styles.reps],
    ['DONE', styles.tickColumn],
  ];
  return (
    <View style={[styles.row, styles.header]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {titles.map(([title, style]) => (
        <Text key={title} maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.headerText, style, title !== 'SET' && title !== 'PREVIOUS' && styles.centered]}>
          {title}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  doneRow: {
    backgroundColor: logColors.doneRow,
  },
  header: {
    paddingVertical: 0,
  },
  headerText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 11.5,
    letterSpacing: 0.4,
    color: colors.textMuted,
  },
  centered: {
    textAlign: 'center',
  },
  // The set column's title: the same width as the numbers, without the button's height.
  markerColumn: {
    width: 34,
    textAlign: 'center',
  },
  marker: {
    width: 34,
    minHeight: 36,
    justifyContent: 'center',
  },
  markerText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    textAlign: 'center',
  },
  previous: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textSoft,
  },
  weight: {
    width: 72,
  },
  reps: {
    width: 60,
  },
  time: {
    width: 72,
  },
  tickColumn: {
    width: 44,
  },
  input: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    textAlign: 'center',
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
    paddingVertical: 0,
  },
  inputAsking: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  doneValue: {
    textAlign: 'center',
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
  },
  tick: {
    width: 40,
    height: 36,
    marginHorizontal: 2,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.disabledEdge,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticked: {
    borderWidth: 0,
    backgroundColor: colors.success,
  },
  delete: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginLeft: 6,
    borderRadius: 12,
    backgroundColor: colors.danger,
  },
  deleteText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14.5,
    color: colors.onPrimary,
  },
});
