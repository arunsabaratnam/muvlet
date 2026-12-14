import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fonts, workoutChipColors, workoutColors } from '@/constants/theme';
import { noonOf, useToday } from '@/features/nutrition/log/dates';
import { MOCK_POINTS } from '@/features/today/day';
import { useOptionalWorkouts } from '@/features/workouts/data/store';

import { BADGES } from './badges';
import { BadgesCard } from './badges-card';
import { card, page } from './card-style';
import { weeksGrid } from './heatmap';
import { historyFrom, KINDS, mockHistory } from './history';
import { LevelPanel } from './level-panel';
import { PRsCard } from './prs-card';
import { WeeksGrid } from './weeks-grid';
import { mockWorkouts, prsFrom, workoutsFrom } from './workouts';

const KIND_NAMES = { push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', full: 'Full', stretch: 'Stretch' } as const;

/** Sample data: nothing counts kept weeks until weeks are saved on the phone. */
const KEPT_WEEKS = 0;

/**
 * Your level and barbell, the last 16 weeks coloured by what you trained, your PRs and your
 * badges (still samples). Reads the workouts saved on the phone; rendered on its own, with no
 * workouts store, it draws the sample.
 */
export default function ProgressScreen() {
  const store = useOptionalWorkouts();
  // Today's date, which moves at midnight and on coming back to the app.
  const day = useToday();
  const now = useMemo(() => noonOf(day), [day]);
  // Worked out again only when the workouts, the day or the unit change.
  const sessions = store?.sessions;
  const content = store?.content;
  const unit = store?.profile.units ?? 'lb';
  const { grid, prs } = useMemo(() => {
    if (!sessions || !content) return { grid: weeksGrid(mockHistory(now), now), prs: prsFrom(mockWorkouts(now)) };
    return { grid: weeksGrid(historyFrom(sessions, content), now), prs: prsFrom(workoutsFrom(sessions, content, unit)) };
  }, [sessions, content, unit, now]);
  const points = store ? store.points : MOCK_POINTS;

  return (
    <SafeAreaView edges={['top']} style={page.screen}>
      <ScrollView contentContainerStyle={page.content}>
        <Text accessibilityRole="header" style={page.title}>
          Progress
        </Text>
        <LevelPanel points={points} keptWeeks={KEPT_WEEKS} />

        <View style={card.panel}>
          <Text accessibilityRole="header" style={card.heading}>
            Last 16 weeks
          </Text>
          <WeeksGrid grid={grid} />
          <View style={styles.chips}>
            {KINDS.map((kind) => (
              <View
                key={kind}
                style={[styles.chip, { backgroundColor: workoutChipColors[kind].wash }]}>
                <View style={[styles.swatch, { backgroundColor: workoutColors[kind] }]} />
                <Text style={[styles.chipText, { color: workoutChipColors[kind].ink }]}>
                  {KIND_NAMES[kind]}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <PRsCard prs={prs} onOpen={() => router.push('/progress/history')} />

        <BadgesCard badges={BADGES} now={now} onOpen={() => router.push('/progress/badges')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 99,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  chipText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 13.5,
  },
});
