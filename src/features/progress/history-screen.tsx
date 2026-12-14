import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, prColors, workoutColors } from '@/constants/theme';
import { noonOf, useToday } from '@/features/nutrition/log/dates';
import { useOptionalWorkouts } from '@/features/workouts/data/store';

import { BackLink } from './back-link';
import { card, page } from './card-style';
import { shortDay } from './history';
import { NO_PRS, PRRow } from './pr-row';
import { mockWorkouts, prsFrom, weeksOf, workoutsFrom, type Workout } from './workouts';

/** Every PR and every workout, week by week. Opened from the PRs card on Progress. */
export default function HistoryScreen() {
  const store = useOptionalWorkouts();
  const day = useToday();
  const now = useMemo(() => noonOf(day), [day]);
  // The workouts saved on the phone; the sample only where there's no workouts store (tests).
  const sessions = store?.sessions;
  const content = store?.content;
  const unit = store?.profile.units ?? 'lb';
  const workouts = useMemo(
    () => (sessions && content ? workoutsFrom(sessions, content, unit) : mockWorkouts(now)),
    [sessions, content, unit, now],
  );

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={[page.content, styles.content]}>
        <BackLink label="Progress" />
        <Text accessibilityRole="header" style={[page.title, styles.title]}>
          Workouts and PRs
        </Text>
        <WorkoutHistory workouts={workouts} now={now} />
      </ScrollView>
    </SafeAreaView>
  );
}

type WorkoutHistoryProps = {
  /** Newest first. */
  workouts: Workout[];
  now: Date;
};

/** The page below its title: all your PRs, then your workouts grouped by week. */
export function WorkoutHistory({ workouts, now }: WorkoutHistoryProps) {
  const prs = prsFrom(workouts);
  const weeks = weeksOf(workouts, now);

  return (
    <>
      <View style={[card.panel, styles.prPanel]}>
        <Text accessibilityRole="header" style={[card.heading, styles.prHeading]}>
          PRs
        </Text>
        {prs.length ? (
          prs.map((pr, index) => (
            <PRRow key={pr.id} pr={pr} first={index === 0} withDay />
          ))
        ) : (
          <Text style={[page.empty, styles.prEmpty]}>{NO_PRS}</Text>
        )}
      </View>

      <Text accessibilityRole="header" style={[card.heading, styles.historyHeading]}>
        History
      </Text>
      {weeks.length ? (
        weeks.map((week) => (
          <View key={week.label} style={styles.week}>
            <Text accessibilityRole="header" style={styles.weekLabel}>
              {week.label}
            </Text>
            <View style={[card.panel, styles.weekPanel]}>
              {week.workouts.map((workout, index) => (
                <WorkoutRow key={workout.id ?? workout.day} workout={workout} first={index === 0} />
              ))}
            </View>
          </View>
        ))
      ) : (
        <Text style={[page.empty, styles.historyEmpty]}>Your workouts will show up here.</Text>
      )}
    </>
  );
}

function WorkoutRow({ workout, first }: { workout: Workout; first: boolean }) {
  const day = shortDay(workout.day);
  const meta = `${workout.exercises} exercises · ${workout.minutes} min`;
  const pr = workout.pr ? `${workout.pr.short} ${workout.pr.value}` : null;

  return (
    <View
      accessible
      accessibilityLabel={`${workout.title}, ${day}, ${meta}${pr ? `, PR: ${pr}` : ''}`}
      style={[styles.row, !first && styles.rule]}>
      <View style={[styles.swatch, { backgroundColor: workoutColors[workout.kind] }]} />
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.workoutTitle}>{workout.title}</Text>
          <Text style={styles.day}>{day}</Text>
        </View>
        <Text style={styles.meta}>{meta}</Text>
        {pr ? <Text style={styles.prChip}>{`PR · ${pr}`}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 16,
    paddingTop: 4,
  },
  title: {
    marginTop: -8,
  },
  prPanel: {
    gap: 0,
    paddingBottom: 4,
  },
  prHeading: {
    marginBottom: 4,
  },
  prEmpty: {
    paddingTop: 8,
    paddingBottom: 10,
  },
  historyHeading: {
    marginTop: 8,
    marginBottom: -4,
    marginHorizontal: 4,
  },
  historyEmpty: {
    marginHorizontal: 4,
  },
  week: {
    gap: 8,
  },
  weekLabel: {
    marginHorizontal: 4,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  weekPanel: {
    gap: 0,
    paddingVertical: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
  },
  rule: {
    borderTopWidth: 2,
    borderTopColor: colors.surfaceMuted,
  },
  swatch: {
    width: 12,
    height: 36,
    marginTop: 2,
    borderRadius: 4,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  workoutTitle: {
    flexShrink: 1,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15.5,
    color: colors.text,
  },
  day: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  meta: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  prChip: {
    alignSelf: 'flex-start',
    marginTop: 4,
    overflow: 'hidden',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 99,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12.5,
    color: prColors.ink,
    backgroundColor: prColors.wash,
  },
});
