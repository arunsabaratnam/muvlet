import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';
import { newId } from '@/lib/db/id';

import { applyPick } from '../data/pick';
import { useWorkouts, type WorkoutsStore } from '../data/store';
import type { PlanExercise } from '../domain/build-plan';
import { Drawing } from '../exercises/drawing';
import { formatClock } from '../logger/use-elapsed';
import { moveActions, useReorderDrag } from './reorder';
import { TargetsSheet, type Targets } from './targets-sheet';

/** A row being edited, with a key of its own so it keeps its place while rows move. */
type Row = PlanExercise & { key: string };

const ROW_HEIGHT = 83;
const withKeys = (rows: PlanExercise[]): Row[] => rows.map((row) => ({ ...row, key: newId() }));
const range = (min: number, max: number) => (min === max ? String(min) : `${min}–${max}`);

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

function TrashIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#8B95A6" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Svg>
  );
}

type ExerciseRowProps = {
  row: Row;
  index: number;
  total: number;
  last: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onTargets: () => void;
};

function ExerciseRow({ row, index, total, last, onMove, onRemove, onTargets }: ExerciseRowProps) {
  const { gesture, style } = useReorderDrag(index, total, ROW_HEIGHT, onMove);
  const { content } = useWorkouts();
  const info = content.exercise(row.exerciseId);
  const name = info?.name ?? row.exerciseId;
  const unit = info?.loadType === 'duration' ? 'sec' : 'reps';
  const chips = [`${row.sets} set${row.sets === 1 ? '' : 's'}`, `${range(row.repsMin, row.repsMax)} ${unit}`, `Rest ${formatClock(row.restSeconds)}`];

  return (
    <Animated.View style={[styles.rowWrap, style]}>
      <View
        accessible
        accessibilityLabel={`${name}, ${row.sets} sets of ${range(row.repsMin, row.repsMax)} ${unit}`}
        accessibilityActions={[...moveActions(index, total), { name: 'remove', label: 'Remove' }, { name: 'targets', label: 'Change sets, reps and rest' }]}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'moveUp') onMove(index, index - 1);
          if (action === 'moveDown') onMove(index, index + 1);
          if (action === 'remove') onRemove();
          if (action === 'targets') onTargets();
        }}
        style={[styles.row, !last && styles.divider]}>
        <GestureDetector gesture={gesture}>
          <View style={styles.grip} hitSlop={8}>
            <Grip />
          </View>
        </GestureDetector>
        <View style={styles.thumb}>
          <Drawing exerciseId={row.exerciseId} size={40} />
        </View>
        <View style={styles.rowMain}>
          <View style={styles.rowTop}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowName}>
              {name}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} onPress={onRemove} hitSlop={4} style={styles.remove}>
              <TrashIcon />
            </Pressable>
          </View>
          <View style={styles.chips}>
            {chips.map((chip) => (
              <Pressable key={chip} accessibilityRole="button" onPress={onTargets} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.chipText}>
                  {chip}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

/** Writes a changed draft: its name, if renamed, and its rows. */
async function writeDraft(draft: { name: string; rows: Row[]; workoutId: string; store: WorkoutsStore; loadedName: string }) {
  const trimmed = draft.name.trim();
  if (trimmed && trimmed !== draft.loadedName) await draft.store.renameWorkout(draft.workoutId, trimmed);
  await draft.store.saveWorkoutExercises(
    draft.workoutId,
    draft.rows.map(({ key: _key, ...row }) => row),
  );
}

/** Editing one workout (board 3): its name, exercises, their order and targets. Saved on Save. */
export function EditWorkoutScreen({ workoutId }: { workoutId: string }) {
  const store = useWorkouts();
  const { plan, profile, content } = store;
  const workout = plan?.workouts.find((w) => w.id === workoutId);
  const saved = (workout?.exercises ?? []).map(({ id: _id, ...e }) => e);
  // What was last loaded from the plan; the draft is "changed" when it differs from this.
  const [loaded, setLoaded] = useState({ at: workout?.updatedAt ?? '', name: workout?.name ?? '', rows: saved });
  const [name, setName] = useState(loaded.name);
  const [rows, setRows] = useState<Row[]>(() => withKeys(loaded.rows));
  const changed = name.trim() !== loaded.name || JSON.stringify(rows.map(({ key: _key, ...r }) => r)) !== JSON.stringify(loaded.rows);
  // The workout changed elsewhere (a workout's "Update" on save): an untouched draft follows it.
  if (workout && workout.updatedAt !== loaded.at) {
    setLoaded({ at: workout.updatedAt, name: workout.name, rows: saved });
    if (!changed) {
      setName(workout.name);
      setRows(withKeys(saved));
    }
  }
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  // Exercises picked in the library for this workout join the unsaved rows.
  const { listen } = store.pick;
  useEffect(
    () =>
      listen(workoutId, (result) =>
        setRows((was) => {
          const applied = applyPick(was, result, profile, content);
          return applied.map((row, i) => ({ ...row, key: was[i]?.exerciseId === row.exerciseId ? was[i].key : newId() }));
        }),
      ),
    [listen, workoutId, profile, content],
  );

  // Leaving any way (a swipe, the system back, the tab) keeps the edits, as the back link does.
  const latest = useRef({ changed, name, rows, workoutId, store, loadedName: loaded.name });
  const left = useRef(false);
  useEffect(() => {
    latest.current = { changed, name, rows, workoutId, store, loadedName: loaded.name };
  });
  useEffect(
    () => () => {
      if (left.current || !latest.current.changed) return;
      writeDraft(latest.current).catch(() => {});
    },
    [],
  );

  if (!workout) return null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (changed) await writeDraft({ name, rows, workoutId: workout.id, store, loadedName: loaded.name });
      left.current = true;
      router.back();
    } catch {
      setBusy(false);
    }
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length) return;
    setRows((was) => {
      const next = [...was];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const editingRow = rows.find((row) => row.key === editing) ?? null;
  const editingInfo = editingRow ? content.exercise(editingRow.exerciseId) : undefined;

  return (
    // Its own gesture root, so rows can be dragged into a new order.
    <GestureHandlerRootView style={styles.screen}>
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Edit plan" onPress={save} style={styles.back}>
            <BackIcon />
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
              Edit plan
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={save} style={({ pressed }) => [styles.save, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.saveText}>
              Save
            </Text>
          </Pressable>
        </View>

        <TextInput
          accessibilityLabel="Workout name"
          value={name}
          onChangeText={setName}
          maxFontSizeMultiplier={MAX_TEXT_GROWTH}
          style={styles.name}
        />

        {rows.length ? (
          <View style={styles.card}>
            {rows.map((row, index) => (
              <ExerciseRow
                key={row.key}
                row={row}
                index={index}
                total={rows.length}
                last={index === rows.length - 1}
                onMove={move}
                onRemove={() => setRows((was) => was.filter((r) => r.key !== row.key))}
                onTargets={() => setEditing(row.key)}
              />
            ))}
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            store.pick.begin({ kind: 'workout', workoutId: workout.id });
            router.push('/workouts/exercises?pick=1');
          }}
          style={({ pressed }) => [styles.add, pressed && styles.addPressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.addText}>
            + Add exercises
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={styles.deleteLink}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.deleteLinkText}>
            Delete workout
          </Text>
        </Pressable>
      </ScrollView>

      <TargetsSheet
        visible={editingRow !== null}
        name={editingInfo?.name ?? ''}
        timed={editingInfo?.loadType === 'duration'}
        targets={editingRow}
        onClose={() => setEditing(null)}
        onDone={(targets: Targets) => {
          setRows((was) => was.map((row) => (row.key === editing ? { ...row, ...targets } : row)));
          setEditing(null);
        }}
      />

      <Sheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetTitle}>
            {`Delete ${workout.name}?`}
          </Text>
        }>
        <View style={styles.sheetBody}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetText}>
            Workouts you&apos;ve done stay in your history.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              setConfirmDelete(false);
              left.current = true;
              await store.deleteWorkout(workout.id).catch(() => {});
              router.back();
            }}
            style={styles.danger}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.dangerText}>
              Delete
            </Text>
          </Pressable>
          <Button title="Keep it" variant="secondary" onPress={() => setConfirmDelete(false)} />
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
    gap: 16,
    paddingTop: 8,
    paddingHorizontal: 16,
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
    marginLeft: -2,
  },
  backText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  save: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  saveText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  name: {
    minHeight: 52,
    paddingHorizontal: 4,
    borderBottomWidth: 2,
    borderColor: colors.border,
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    color: colors.text,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowWrap: {
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: ROW_HEIGHT - 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  grip: {
    width: 24,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 15.5,
    color: colors.text,
  },
  remove: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minHeight: 32,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  chipText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.text,
  },
  add: {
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
  addPressed: {
    borderBottomWidth: 1,
    marginTop: 3,
  },
  addText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  deleteLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteLinkText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: logColors.failure,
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
