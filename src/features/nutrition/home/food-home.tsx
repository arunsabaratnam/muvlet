import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { addDays, useToday } from '../log/dates';
import { useDayLog } from '../log/store';
import { food, TEXT_GROWTH } from '../styles';

import { DaySwitcher } from './day-switcher';
import { MealRow } from './meal-row';
import { SummaryCard } from './summary-card';
import { UndoToast } from './undo-toast';

function SearchIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Circle cx={11} cy={11} r={7} fill="none" stroke={colors.text} strokeWidth={2.2} />
      <Path d="M20 20l-4-4" stroke={colors.text} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

function EmptyPlate() {
  return (
    <Svg width={72} height={72} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={48} fill="#F4EFE6" />
      <Circle cx={50} cy={50} r={34} fill={colors.surface} stroke="#E3DACB" strokeWidth={2} />
      <Circle cx={50} cy={50} r={24} fill="none" stroke="#EEE7DA" strokeWidth={2} />
    </Svg>
  );
}

/** The Food tab: how the day stands, ways to log, and the day's meals. */
export default function FoodHome() {
  const today = useToday();
  // Days back from today, so the tab follows the clock past midnight.
  const [back, setBack] = useState(0);
  const day = addDays(today, -back);
  const { entries, loading, error, retry } = useDayLog(day);

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <View>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
            Food
          </Text>
          <DaySwitcher
            day={day}
            today={today}
            onPrevious={() => setBack(back + 1)}
            onNext={() => setBack(Math.max(0, back - 1))}
          />
        </View>

        <SummaryCard day={day} today={today} entries={entries} />

        <Button
          title="Search"
          variant="secondary"
          icon={<SearchIcon />}
          // Logging while looking at another day logs to that day.
          onPress={() =>
            router.push({ pathname: '/log/search', params: back ? { day } : {} })
          }
        />

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.heading}>
            {back === 0 ? 'Today' : 'Meals'}
          </Text>
          {error ? (
            <View style={[food.card, styles.empty]}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.emptyText}>Couldn&apos;t load your meals</Text>
              <Button title="Try again" variant="secondary" onPress={retry} />
            </View>
          ) : loading && !entries.length ? null : entries.length ? (
            <View style={[food.card, styles.list]}>
              {entries.map((entry, i) => (
                <MealRow
                  key={entry.id}
                  entry={entry}
                  last={i === entries.length - 1}
                  onPress={() => router.push(`/food/meal/${entry.id}`)}
                />
              ))}
            </View>
          ) : (
            <View style={[food.card, styles.empty]}>
              <EmptyPlate />
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.emptyText}>
                {back === 0 ? 'No meals yet today' : 'No meals this day'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
      <UndoToast />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  list: {
    overflow: 'hidden',
  },
  empty: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 26,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.textMuted,
  },
});
