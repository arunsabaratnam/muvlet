import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import type { useDayLog } from '../log/store';
import { food, TEXT_GROWTH } from '../styles';

import { MealRow } from './meal-row';

function EmptyPlate() {
  return (
    <Svg width={72} height={72} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={48} fill="#F4EFE6" />
      <Circle cx={50} cy={50} r={34} fill={colors.surface} stroke="#E3DACB" strokeWidth={2} />
      <Circle cx={50} cy={50} r={24} fill="none" stroke="#EEE7DA" strokeWidth={2} />
    </Svg>
  );
}

type DayMealsProps = {
  log: ReturnType<typeof useDayLog>;
  heading: string;
  /** What an empty day says. */
  empty: string;
};

/** A day's meals under a heading, each opening its logged meal; or why there are none. */
export function DayMeals({ log: { entries, loading, error, retry }, heading, empty }: DayMealsProps) {
  return (
    <View style={styles.section}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.heading}>
        {heading}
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
            {empty}
          </Text>
        </View>
      )}
    </View>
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
