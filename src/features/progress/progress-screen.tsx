import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fonts, workoutChipColors, workoutColors } from '@/constants/theme';
import { MOCK_POINTS } from '@/features/today/day';

import { BADGES } from './badges';
import { BadgesCard } from './badges-card';
import { card, page } from './card-style';
import { weeksGrid } from './heatmap';
import { KINDS, mockHistory } from './history';
import { LevelPanel } from './level-panel';
import { PRsCard } from './prs-card';
import { WeeksGrid } from './weeks-grid';
import { mockWorkouts, prsFrom } from './workouts';

const KIND_NAMES = { push: 'Push', pull: 'Pull', legs: 'Legs', stretch: 'Stretch' } as const;

/** Sample data: nothing counts kept weeks until weeks are saved on the phone. */
const KEPT_WEEKS = 0;

/**
 * Your level and barbell, the last 16 weeks coloured by what you trained, your PRs and your
 * badges. Reads sample data until history is saved on the phone.
 */
export default function ProgressScreen() {
  const points = MOCK_POINTS;
  const { now, grid, prs } = useMemo(() => {
    const now = new Date();
    return { now, grid: weeksGrid(mockHistory(now), now), prs: prsFrom(mockWorkouts(now)) };
  }, []);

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
