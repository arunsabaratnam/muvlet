import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '../add/back-button';
import { DayMeals } from '../home/day-meals';
import { SummaryCard } from '../home/summary-card';
import { UndoToast } from '../home/undo-toast';
import { pastDayLabel, useToday } from '../log/dates';
import { useDayLog } from '../log/store';
import { food, TEXT_GROWTH } from '../styles';

/** A real calendar date as YYYY-MM-DD: not 2026-13-45, which Date would roll into 2027. */
function isDay(day: string | undefined): day is string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** One earlier day from Past meals: how it stood against the goal, and its meals. */
export default function DayScreen() {
  const params = useLocalSearchParams<{ day: string }>();
  const today = useToday();
  const day = isDay(params.day) ? params.day : null;
  const dayLog = useDayLog(day ?? '');

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <View style={styles.header}>
          <BackButton />
          {day ? (
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
              {pastDayLabel(day, today)}
            </Text>
          ) : null}
        </View>
        {day ? <SummaryCard day={day} today={today} entries={dayLog.entries} /> : null}
        <DayMeals log={dayLog} heading="Meals" empty="No meals this day" />
      </ScrollView>
      <UndoToast />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 10,
    alignItems: 'flex-start',
  },
});
