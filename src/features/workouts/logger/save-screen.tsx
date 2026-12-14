import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';
import { clockWithHalf, pastDayLabel, timeOf, today } from '@/features/nutrition/log/dates';
import { KG_PER_LB } from '@/features/onboarding/answers';

import { useWorkouts } from '../data/store';
import { bests, displayWeight } from '../domain/history';
import { asLogged, differsFrom, totals } from './model';

const grouped = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** "Today, 6:58 PM", "Yesterday, 7:02 AM", or "Sat, Dec 5, 6:30 PM". */
function whenLabel(start: Date, now: Date) {
  const day = today(start);
  const current = today(now);
  return `${day === current ? 'Today' : pastDayLabel(day, current)}, ${clockWithHalf(timeOf(start))}`;
}

/** "46 min", or "1 h 5 min". */
function lengthLabel(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function MedalIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={BEST.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={9} r={6} />
      <Path d="M8.5 14l-1.5 7 5-3 5 3-1.5-7" />
    </Svg>
  );
}

const BEST = { wash: '#FFF1D6', ink: '#B7791F' };

/** A row that turns something on or off: the whole row is the switch, named by its title. */
function SwitchRow({ title, detail, on, onChange }: { title: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={styles.switchRow}>
      <View style={styles.switchTexts}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.switchTitle}>
          {title}
        </Text>
        {detail ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.switchDetail}>
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </View>
    </Pressable>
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

/** Finishing a workout (board 13): its totals and new bests, keeping changes in the plan, notes, Save. */
export function SaveScreen() {
  const insets = useSafeAreaInsets();
  const store = useWorkouts();
  const { live, plan, sessions, content, profile } = store;
  const unit = profile.units;

  const [now] = useState(() => new Date());
  const [notes, setNotes] = useState('');
  const [name, setName] = useState(live?.name ?? 'Workout');
  // On, unless the workout was edited in the plan after this one started: keep that edit.
  const [update, setUpdate] = useState(() => {
    const workout = store.plan?.workouts.find((w) => w.id === live?.userWorkoutId);
    return !(workout && live && workout.updatedAt > live.startedAt);
  });
  const [saveAs, setSaveAs] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Once it's saved or thrown away, the workout's layout closes the modal (CloseWhenEnded).
  if (!live) return null;

  const finishedAt = now.toISOString();
  const { volumeKg, setsDone } = totals(live);
  const newBests = bests(asLogged(live, finishedAt), sessions);
  const workout = plan?.workouts.find((w) => w.id === live.userWorkoutId);
  // A first workout ever was capped at fewer sets; that isn't a change to keep.
  const cap = sessions.length === 0 ? content.config.firstSessionMaxSets : undefined;
  const changed = workout ? differsFrom(live, { exercises: workout.exercises }, content, cap) : null;
  const empty = live.userWorkoutId === null && live.programId === null;
  const canSaveAs = empty && plan !== null && live.exercises.length > 0;

  // A workout with nothing ticked isn't a workout: no points, no streak, nothing moves on.
  const nothingDone = !live.exercises.some((e) => e.sets.some((set) => set.doneAt !== null));

  const save = async () => {
    if (busy || nothingDone) return;
    setBusy(true);
    setFailed(false);
    try {
      const title = name.trim() || 'Workout';
      if (empty && title !== live.name) await store.updateLive((was) => ({ ...was, name: title }));
      await store.finishSession({
        notes: notes.trim(),
        updateWorkout: changed !== null && update,
        saveAsWorkout: canSaveAs && saveAs ? title : undefined,
      });
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
            <BackIcon />
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
              Back
            </Text>
          </Pressable>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.when}>
            {whenLabel(new Date(live.startedAt), now)}
          </Text>
        </View>

        {empty ? (
          <TextInput
            accessibilityLabel="Workout name"
            value={name}
            onChangeText={setName}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={[styles.title, styles.titleField]}
          />
        ) : (
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
            {live.name}
          </Text>
        )}

        <View style={styles.stats}>
          <Stat label="Time" value={lengthLabel(now.getTime() - new Date(live.startedAt).getTime())} />
          <Stat label="Volume" value={`${grouped(unit === 'lb' ? volumeKg / KG_PER_LB : volumeKg)} ${unit}`} />
          <Stat label="Sets" value={String(setsDone)} />
        </View>

        {newBests.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sectionTitle}>
              New bests
            </Text>
            <View style={styles.card}>
              {newBests.map((best, i) => (
                <View key={best.exerciseId} style={[styles.bestRow, i < newBests.length - 1 && styles.divider]}>
                  <View style={styles.medal}>
                    <MedalIcon />
                  </View>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bestName}>
                    {content.exercise(best.exerciseId)?.name ?? best.exerciseId}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.bestValue}>
                    {`${displayWeight(best.weightKg, unit, unit)} ${unit} × ${best.reps}`}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {workout && changed ? <SwitchRow title={`Update ${workout.name}`} detail={changed} on={update} onChange={setUpdate} /> : null}
        {canSaveAs ? <SwitchRow title="Save as a workout" detail="Adds it to your plan" on={saveAs} onChange={setSaveAs} /> : null}

        <View style={styles.notes}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.notesLabel}>
            Notes
          </Text>
          <TextInput
            accessibilityLabel="Notes"
            value={notes}
            onChangeText={setNotes}
            placeholder="How did it go?"
            placeholderTextColor={colors.textFaint}
            multiline
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            style={styles.notesField}
          />
        </View>

        {failed ? (
          <Text accessibilityRole="alert" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.error}>
            Your workout didn&apos;t save. Try again.
          </Text>
        ) : null}
        {nothingDone ? (
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.nothing}>
            Tick a set to save this workout, or discard it.
          </Text>
        ) : null}
        <Button title="Save workout" onPress={save} disabled={busy || nothingDone} />
        <Pressable accessibilityRole="button" onPress={() => setConfirmDiscard(true)} style={styles.discardLink}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.discardLinkText}>
            Discard workout
          </Text>
        </Pressable>
      </ScrollView>

      <Sheet
        visible={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetTitle}>
            Discard this workout?
          </Text>
        }>
        <View style={styles.sheetBody}>
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.sheetText}>
            Nothing from it will be saved.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              setConfirmDiscard(false);
              await store.discardSession().catch(() => {});
            }}
            style={styles.discard}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.discardText}>
              Discard
            </Text>
          </Pressable>
          <Button title="Keep it" variant="secondary" onPress={() => setConfirmDiscard(false)} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 18,
    paddingHorizontal: 20,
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
  when: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    letterSpacing: -0.5,
    color: colors.text,
  },
  titleField: {
    paddingVertical: 4,
    borderBottomWidth: 2,
    borderColor: colors.border,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
  },
  stat: {
    flex: 1,
    gap: 4,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 12.5,
    color: colors.textMuted,
  },
  statValue: {
    fontFamily: fonts.headingHeavy,
    fontSize: 19,
    color: colors.text,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.text,
  },
  card: {
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  medal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BEST.wash,
  },
  bestName: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  bestValue: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: colors.text,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  switchTexts: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  switchDetail: {
    fontFamily: fonts.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    padding: 3,
    backgroundColor: colors.disabledEdge,
  },
  trackOn: {
    backgroundColor: colors.success,
  },
  knob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surface,
  },
  knobOn: {
    alignSelf: 'flex-end',
  },
  notes: {
    gap: 8,
  },
  notesLabel: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  notesField: {
    minHeight: 88,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  nothing: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    textAlign: 'center',
    color: colors.textSoft,
  },
  error: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: logColors.failure,
  },
  discardLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardLinkText: {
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
});
