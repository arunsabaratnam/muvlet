import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { coachColors, colors, fonts, logColors, MAX_TEXT_GROWTH } from '@/constants/theme';
import { addDays, today, weekdayOf } from '@/features/nutrition/log/dates';

import type { ActiveWorkout } from '../data/plan-repo';
import { useWorkouts } from '../data/store';
import { Drawing } from '../exercises/drawing';
import { useStartWorkout } from '../logger/start-workout';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TINT = coachColors.rex;

/** "Last done Today", "Last done Mon" within the week, or "Last done Dec 5". */
export function lastDoneLabel(finishedAt: string | undefined, now: Date): string {
  if (!finishedAt) return 'Not done yet';
  const day = today(new Date(finishedAt));
  const current = today(now);
  if (day === current) return 'Last done Today';
  if (day > addDays(current, -7)) return `Last done ${weekdayOf(day)}`;
  const date = new Date(finishedAt);
  return `Last done ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

function SearchIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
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

function CalendarIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={TINT.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={4} y={5} width={16} height={15} rx={3} />
      <Path d="M8 3v4M16 3v4M4 10h16" />
    </Svg>
  );
}

function DumbbellIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={coachColors.axel.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" />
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

/** About how long a workout takes: its sets at `setMinutes` each, plus the warm-up, to the 5. */
function minutesFor(workout: ActiveWorkout, setMinutes: number, warmupMinutes: number) {
  const sets = workout.exercises.reduce((sum, e) => sum + e.sets, 0);
  return Math.max(5, Math.round((sets * setMinutes + warmupMinutes) / 5) * 5);
}

/** Six pictures across the card, sized to fit it. */
function Thumbnails({ ids }: { ids: string[] }) {
  const [width, setWidth] = useState(0);
  const size = width ? (width - 5 * 6) / 6 : 0;
  return (
    <View style={styles.thumbs} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {size
        ? ids.slice(0, 6).map((id, i) => (
            <View key={`${id}:${i}`} style={[styles.thumb, { width: size, height: size }]}>
              <Drawing exerciseId={id} size={size - 8} />
            </View>
          ))
        : null}
    </View>
  );
}

type Menu = { workout: ActiveWorkout; view: 'actions' | 'rename' | 'delete' };

/** The Workouts tab (board 1): what's next, the plan's workouts, and ways into everything else. */
export function WorkoutsScreen() {
  const store = useWorkouts();
  const { plan, schedule, profile, content } = store;
  const { start, prompt } = useStartWorkout();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [name, setName] = useState('');
  const [now] = useState(() => new Date());
  const { setMinutes, warmupMinutes } = content.config;
  const next = plan?.workouts.find((w) => w.id === schedule.next?.id) ?? plan?.workouts[0];

  const closeMenu = () => setMenu(null);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
            Workouts
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exercises"
            onPress={() => router.push('/workouts/exercises')}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <SearchIcon />
          </Pressable>
        </View>

        {plan && next ? (
          <View accessibilityLabel="Next up" style={styles.nextCard}>
            <View style={styles.nextTexts}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.kicker}>
                Next up
              </Text>
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.nextName}>
                {next.name}
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.muted}>
                {`${next.exercises.length} exercise${next.exercises.length === 1 ? '' : 's'} · about ${minutesFor(next, setMinutes, warmupMinutes)} min`}
              </Text>
            </View>
            {next.exercises.length ? <Thumbnails ids={next.exercises.map((e) => e.exerciseId)} /> : null}
            <Button title="Start workout" onPress={() => start({ workoutId: next.id })} />
          </View>
        ) : (
          <View style={styles.nextCard}>
            <Button title="Pick a plan" onPress={() => router.push('/workouts/plans')} />
          </View>
        )}

        <View style={styles.pair}>
          <Pressable accessibilityRole="button" onPress={() => start('empty')} style={({ pressed }) => [styles.half, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.halfText}>
              + Empty workout
            </Text>
          </Pressable>
          {plan ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/edit')} style={({ pressed }) => [styles.half, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.halfText}>
                Edit plan
              </Text>
            </Pressable>
          ) : null}
        </View>

        {plan ? (
          <View style={styles.section}>
            <View style={styles.sectionTop}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.planName}>
                {plan.name}
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.days}>
                {`${profile.days.length} days a week`}
              </Text>
            </View>
            {plan.workouts.map((workout) => (
              <View key={workout.id} style={styles.workoutCard}>
                <View style={styles.workoutTop}>
                  <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.workoutName}>
                    {workout.name}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${workout.name} options`}
                    onPress={() => setMenu({ workout, view: 'actions' })}
                    hitSlop={4}
                    style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}>
                    <DotsIcon />
                  </Pressable>
                </View>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={2} style={styles.exerciseLine}>
                  {workout.exercises.length
                    ? workout.exercises.map((e) => content.exercise(e.exerciseId)?.name ?? e.exerciseId).join(', ')
                    : 'No exercises yet'}
                </Text>
                <View style={styles.workoutBottom}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.lastDone}>
                    {lastDoneLabel(schedule.lastDone[workout.id], now)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${workout.name}`}
                    onPress={() => start({ workoutId: workout.id })}
                    style={({ pressed }) => [styles.start, pressed && styles.pressed]}>
                    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.startText}>
                      Start
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.rows}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/plans')} style={({ pressed }) => [styles.row, styles.rowDivider, pressed && styles.pressed]}>
            <CalendarIcon />
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowText}>
              All plans
            </Text>
            <Chevron />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/workouts/exercises')} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <DumbbellIcon />
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.rowText}>
              Exercises
            </Text>
            <Chevron />
          </Pressable>
        </View>
      </ScrollView>

      {prompt}

      <Sheet
        visible={menu !== null}
        onClose={closeMenu}
        header={
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} numberOfLines={2} style={styles.sheetTitle}>
            {menu?.view === 'rename' ? 'Rename workout' : menu?.view === 'delete' ? `Delete ${menu.workout.name}?` : (menu?.workout.name ?? '')}
          </Text>
        }>
        {menu?.view === 'rename' ? (
          <View style={styles.sheetBody}>
            <TextInput
              accessibilityLabel="Workout name"
              value={name}
              onChangeText={setName}
              autoFocus
              maxFontSizeMultiplier={MAX_TEXT_GROWTH}
              style={styles.field}
            />
            <Button
              title="Save"
              disabled={!name.trim()}
              onPress={async () => {
                const { workout } = menu;
                closeMenu();
                await store.renameWorkout(workout.id, name.trim()).catch(() => {});
              }}
            />
          </View>
        ) : menu?.view === 'delete' ? (
          <View style={styles.sheetBody}>
            <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.muted}>
              Workouts you&apos;ve done stay in your history.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                const { workout } = menu;
                closeMenu();
                await store.deleteWorkout(workout.id).catch(() => {});
              }}
              style={styles.delete}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.deleteText}>
                Delete workout
              </Text>
            </Pressable>
            <Button title="Keep it" variant="secondary" onPress={closeMenu} />
          </View>
        ) : menu ? (
          <View style={styles.sheetBody}>
            <Button
              title="Rename"
              variant="secondary"
              onPress={() => {
                setName(menu.workout.name);
                setMenu({ ...menu, view: 'rename' });
              }}
            />
            <Button
              title="Duplicate"
              variant="secondary"
              onPress={async () => {
                const { workout } = menu;
                closeMenu();
                await store.duplicateWorkout(workout.id).catch(() => {});
              }}
            />
            <Pressable accessibilityRole="button" onPress={() => setMenu({ ...menu, view: 'delete' })} style={styles.deleteLink}>
              <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.deleteLinkText}>
                Delete
              </Text>
            </Pressable>
          </View>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 20,
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 34,
    letterSpacing: -0.5,
    color: colors.text,
  },
  iconButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  nextCard: {
    gap: 14,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  nextTexts: {
    gap: 3,
  },
  kicker: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    color: TINT.text,
  },
  nextName: {
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    color: colors.text,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  thumbs: {
    flexDirection: 'row',
    gap: 6,
  },
  thumb: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pair: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  halfText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  section: {
    gap: 12,
  },
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  planName: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  days: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  workoutCard: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  workoutTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  workoutName: {
    flex: 1,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.text,
  },
  menuButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseLine: {
    fontFamily: fonts.body,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.textSoft,
  },
  workoutBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lastDone: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  start: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
    backgroundColor: TINT.wash,
  },
  startText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: TINT.text,
  },
  rows: {
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderColor: colors.surfaceMuted,
  },
  rowText: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  sheetTitle: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  sheetBody: {
    gap: 10,
  },
  field: {
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  delete: {
    minHeight: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
  deleteText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  deleteLink: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteLinkText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: logColors.failure,
  },
  pressed: {
    opacity: 0.7,
  },
});
