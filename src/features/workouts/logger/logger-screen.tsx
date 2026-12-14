import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';
import { KG_PER_LB } from '@/features/onboarding/answers';
import { useDb } from '@/lib/db/context';

import { adjustRest, loadRest, remaining, skipRest, startRest, type Rest } from '../data/rest-timer';
import { useWorkouts } from '../data/store';
import type { LiveSession } from '../data/types';
import { displayWeight, previousSets } from '../domain/history';
import { tagsFor } from '../domain/tags';
import { ExerciseBlock, type BlockActions } from './exercise-block';
import {
  addSet,
  cycleKind,
  deleteSet,
  moveExercise,
  removeExercise,
  setRest as setRestTime,
  setValue,
  tickSet,
  totals,
  untickSet,
} from './model';
import { RestSheet } from './rest-sheet';
import type { RowValues } from './set-row';
import { formatClock, useElapsed } from './use-elapsed';

const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

const grouped = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Typed values applied to a set: weights in the person's unit, kept in kg. */
function withValues(live: LiveSession, exIndex: number, setIndex: number, values: RowValues, unit: 'lb' | 'kg') {
  let next = live;
  for (const field of ['weight', 'reps', 'duration'] as const) {
    if (field in values) next = setValue(next, exIndex, setIndex, field, values[field] ?? null, unit);
  }
  return next;
}

function ChevronDown() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

function TimerIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={13} r={8} />
      <Path d="M12 9v4l2.5 2M9 2h6" />
    </Svg>
  );
}

/** The workout's running time, in a leaf of its own so nothing else redraws every second. */
function Elapsed({ startedAt }: { startedAt: string }) {
  const elapsed = useElapsed(startedAt);
  return (
    <Text accessibilityLabel={`Time ${elapsed}`} maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.elapsed}>
      {elapsed}
    </Text>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.statLabel}>
        {label}
      </Text>
      <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.statValue}>
        {value}
      </Text>
    </View>
  );
}

/** The workout in progress (board 12): every exercise's sets, the timers, and Finish. */
export function LoggerScreen() {
  const db = useDb();
  const store = useWorkouts();
  const { live, profile, content, sessions } = store;
  const insets = useSafeAreaInsets();
  const unit = profile.units;

  const [rest, setRest] = useState<Rest>(null);
  const [restTotal, setRestTotal] = useState(0);
  const [askWeight, setAskWeight] = useState<{ exIndex: number; setIndex: number } | null>(null);
  const [menu, setMenu] = useState<{ exIndex: number; view: 'actions' | 'rest' } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // A rest that was running when the app closed carries on; one that has ended shows nothing.
  useEffect(() => {
    let current = true;
    loadRest(db)
      .catch(() => null)
      .then((saved) => {
        if (!current || !saved || remaining(saved, new Date()) <= 0) return;
        setRest(saved);
        setRestTotal(remaining(saved, new Date()));
      });
    return () => {
      current = false;
    };
  }, [db]);

  if (!live) return null;

  const update = (change: (was: LiveSession) => LiveSession) => store.updateLive(change).catch(() => {});

  const beginRest = async (seconds: number, exerciseId: string) => {
    if (seconds <= 0) return;
    const started = await startRest(db, seconds, exerciseId, new Date()).catch(() => null);
    setRest(started);
    setRestTotal(seconds);
  };

  const actions: BlockActions = {
    openExercise: (exerciseId) => router.push(`/workout/exercise/${exerciseId}`),
    openMenu: (exIndex) => setMenu({ exIndex, view: 'actions' }),
    addSet: (exIndex) => update((was) => addSet(was, exIndex)),
    cycleKind: (exIndex, setIndex) => update((was) => cycleKind(was, exIndex, setIndex)),
    setValues: (exIndex, setIndex, values) => update((was) => withValues(was, exIndex, setIndex, values, unit)),
    tick: async (exIndex, setIndex, values) => {
      let asked = false;
      let exercise: LiveSession['exercises'][number] | undefined;
      await update((was) => {
        const typed = withValues(was, exIndex, setIndex, values, unit);
        const result = tickSet(typed, exIndex, setIndex, { history: sessions, unit, now: new Date(), content });
        asked = result.focus === 'weight';
        exercise = result.live.exercises[exIndex];
        return result.live;
      });
      setAskWeight(asked ? { exIndex, setIndex } : null);
      if (!asked && exercise) await beginRest(exercise.restSeconds, exercise.exerciseId);
    },
    untick: (exIndex, setIndex) => update((was) => untickSet(was, exIndex, setIndex)),
    deleteSet: (exIndex, setIndex) => update((was) => deleteSet(was, exIndex, setIndex)),
  };

  const { volumeKg, setsDone, setsPlanned, exerciseNumber, exerciseCount } = totals(live);
  const volume = unit === 'lb' ? volumeKg / KG_PER_LB : volumeKg;

  // What comes after the rest: the next set not done in that exercise.
  const nextUp = (() => {
    if (!rest) return '';
    const exIndex = live.exercises.findIndex((e) => e.exerciseId === rest.exerciseId && e.sets.some((s) => !s.doneAt));
    const exercise = live.exercises[exIndex];
    if (!exercise) return '';
    const setIndex = exercise.sets.findIndex((s) => !s.doneAt);
    const set = exercise.sets[setIndex];
    const ordinal = exercise.sets.slice(0, setIndex).filter((s) => s.kind !== 'warmup').length;
    const label = set.kind === 'warmup' ? 'warm-up' : `set ${ordinal + 1}`;
    const lastDone = [...exercise.sets].reverse().find((s) => s.doneAt && s.weightKg !== null);
    const before = previousSets(exercise.exerciseId, sessions)[ordinal];
    const weight = set.weightKg !== null ? set : (before?.weightKg != null ? before : lastDone);
    if (!weight || weight.weightKg === null) return `next: ${label}`;
    return `next: ${label}, ${displayWeight(weight.weightKg, unit, weight.enteredUnit)} ${unit}`;
  })();

  const menuExercise = menu ? live.exercises[menu.exIndex] : undefined;
  const menuName = menuExercise ? (content.exercise(menuExercise.exerciseId)?.name ?? menuExercise.exerciseId) : '';
  const closeMenu = () => setMenu(null);
  const menuAction = (run: () => void) => () => {
    closeMenu();
    run();
  };

  return (
    // Its own gesture root, so a set's row can swipe to Delete (as Food's logged meal does).
    <GestureHandlerRootView style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.titleRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minimise workout"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <ChevronDown />
          </Pressable>
          <View style={styles.titles}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={1} style={styles.name}>
              {live.name}
            </Text>
            <Elapsed startedAt={live.startedAt} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rest timer"
            onPress={() => {
              if (rest) return;
              const up = live.exercises[exerciseNumber - 1];
              beginRest(up?.restSeconds || content.config.defaultRestSeconds, up?.exerciseId ?? '');
            }}
            style={({ pressed }) => [styles.iconButton, styles.outlined, pressed && styles.pressed]}>
            <TimerIcon />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/workout/save')}
            style={({ pressed }) => [styles.finish, pressed && styles.finishPressed]}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.finishText}>
              Finish
            </Text>
          </Pressable>
        </View>
        <View style={styles.stats}>
          <Stat label="Volume" value={`${grouped(volume)} ${unit}`} />
          <Stat label="Sets" value={`${setsDone} of ${setsPlanned}`} />
          <Stat label="Exercise" value={`${exerciseNumber} of ${exerciseCount}`} />
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingBottom: (rest ? 200 : 48) + insets.bottom }]}>
        {live.exercises.map((exercise, exIndex) => {
          const info = content.exercise(exercise.exerciseId);
          const goEasy = info && tagsFor(info, profile).includes('go-easy') ? (profile.limits.find((area) => info.avoidFor.includes(area)) ?? null) : null;
          return (
            <ExerciseBlock
              // Two of the same exercise are told apart by place.
              key={`${exercise.exerciseId}:${exIndex}`}
              exercise={exercise}
              exIndex={exIndex}
              current={exIndex === exerciseNumber - 1 && setsDone < setsPlanned}
              unit={unit}
              previous={previousSets(exercise.exerciseId, sessions)}
              goEasy={goEasy}
              askWeightAt={askWeight?.exIndex === exIndex ? askWeight.setIndex : null}
              actions={actions}
            />
          );
        })}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            store.pick.begin({ kind: 'live' });
            router.push('/workout/pick');
          }}
          style={({ pressed }) => [styles.addExercise, pressed && styles.addExercisePressed]}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.addExerciseText}>
            + Add exercise
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setConfirmCancel(true)} style={styles.cancel}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.cancelText}>
            Cancel workout
          </Text>
        </Pressable>
      </ScrollView>

      {rest ? (
        <RestSheet
          rest={rest}
          total={restTotal}
          next={nextUp}
          onAdjust={async (delta) => {
            const next = await adjustRest(db, delta, new Date()).catch(() => rest);
            if (next && delta > 0) setRestTotal((total) => total + delta);
            setRest(next);
          }}
          onSkip={async () => {
            setRest(null);
            await skipRest(db).catch(() => {});
          }}
          onEnd={() => {
            setRest(null);
            skipRest(db).catch(() => {});
          }}
        />
      ) : null}

      <Sheet
        visible={menu !== null}
        onClose={closeMenu}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={2} style={styles.sheetTitle}>
            {menu?.view === 'rest' ? `Rest for ${menuName}` : menuName}
          </Text>
        }>
        {menu?.view === 'rest' ? (
          <View style={styles.restChoices}>
            {REST_CHOICES.map((seconds) => {
              const chosen = menuExercise?.restSeconds === seconds;
              return (
                <Pressable
                  key={seconds}
                  accessibilityRole="button"
                  accessibilityState={{ selected: chosen }}
                  onPress={menuAction(() => update((was) => setRestTime(was, menu.exIndex, seconds)))}
                  style={[styles.restChoice, chosen && styles.restChosen]}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.restChoiceText, chosen && styles.restChosenText]}>
                    {seconds ? formatClock(seconds) : 'Off'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : menu ? (
          <View style={styles.menu}>
            <Button
              title="Replace"
              variant="secondary"
              onPress={menuAction(() => {
                store.pick.begin({ kind: 'swap-live', exIndex: menu.exIndex });
                router.push('/workout/pick');
              })}
            />
            {menu.exIndex > 0 ? (
              <Button title="Move up" variant="secondary" onPress={menuAction(() => update((was) => moveExercise(was, menu.exIndex, menu.exIndex - 1)))} />
            ) : null}
            {menu.exIndex < live.exercises.length - 1 ? (
              <Button title="Move down" variant="secondary" onPress={menuAction(() => update((was) => moveExercise(was, menu.exIndex, menu.exIndex + 1)))} />
            ) : null}
            <Button title="Rest time" variant="secondary" onPress={() => setMenu({ exIndex: menu.exIndex, view: 'rest' })} />
            <Pressable accessibilityRole="button" onPress={menuAction(() => update((was) => removeExercise(was, menu.exIndex)))} style={styles.remove}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.removeText}>
                Remove
              </Text>
            </Pressable>
          </View>
        ) : null}
      </Sheet>

      <Sheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetTitle}>
            Cancel this workout?
          </Text>
        }>
        <View style={styles.menu}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetBody}>
            Nothing from it will be saved.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              setConfirmCancel(false);
              setRest(null);
              // The workout's layout closes the modal once it's gone.
              await store.discardSession().catch(() => {});
            }}
            style={styles.discard}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.discardText}>
              Discard workout
            </Text>
          </Pressable>
          <Button title="Keep going" variant="secondary" onPress={() => setConfirmCancel(false)} />
        </View>
      </Sheet>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlined: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  titles: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
  },
  elapsed: {
    fontFamily: fonts.headingHeavy,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    color: colors.primaryPressed,
  },
  finish: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderBottomWidth: 3,
    borderColor: logColors.doneEdge,
    justifyContent: 'center',
    backgroundColor: colors.success,
  },
  finishPressed: {
    borderBottomWidth: 0,
    marginTop: 3,
  },
  finishText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.onPrimary,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    color: colors.textMuted,
  },
  statValue: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.text,
  },
  content: {
    gap: 14,
    paddingTop: 14,
    paddingHorizontal: 12,
  },
  addExercise: {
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
  addExercisePressed: {
    borderBottomWidth: 1,
    marginTop: 3,
  },
  addExerciseText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  cancel: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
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
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textSoft,
  },
  menu: {
    gap: 10,
  },
  remove: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: logColors.failure,
  },
  discard: {
    minHeight: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
  discardText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  restChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  restChoice: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restChosen: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: '#E4ECFF',
  },
  restChoiceText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  restChosenText: {
    color: colors.primaryPressed,
  },
  pressed: {
    opacity: 0.7,
  },
});
