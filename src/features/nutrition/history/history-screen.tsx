import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { BackButton } from '../add/back-button';
import { AddDetailsCard } from '../goal/add-details-card';
import { MealThumb } from '../home/meal-row';
import { addDays, pastDayLabel, useToday } from '../log/dates';
import type { PastDay } from '../log/repo';
import { useDayNutrients, usePastDays } from '../log/store';
import { useNutritionSettings } from '../settings-store';
import { food, nutrientColors, TEXT_GROWTH } from '../styles';

import { GoalCard } from './goal-card';
import { lastWeek, type Week } from './week';
import { WeekChart } from './week-chart';

/** Earlier days load this many at a time. */
const PAGE = 30;
const round = Math.round;

function averageLabel(week: Week, average: number) {
  return week.metric === 'calories'
    ? `Avg ${withCommas(round(average))} kcal`
    : `Avg ${round(average)} g protein`;
}

function Chevron() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M9 6l6 6-6 6"
        fill="none"
        stroke={colors.textMuted}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PastDayRow({ day, today, last }: { day: PastDay; today: string; last: boolean }) {
  const { settings } = useNutritionSettings();
  const label = pastDayLabel(day.day, today);
  const protein = `${round(day.protein)} g protein`;
  // Photos with no foods added say nothing about amounts, so the day reads by its meals instead.
  const totals = !day.foods
    ? `${day.meals} ${day.meals === 1 ? 'meal' : 'meals'}, no foods added`
    : settings.showCalories
      ? `${withCommas(round(day.calories))} kcal · ${protein}`
      : protein;
  return (
    <Pressable
      testID="past-day"
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${totals}`}
      onPress={() => router.push(`/food/day/${day.day}`)}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.rowDay}>
          {label}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
          {totals}
        </Text>
      </View>
      <View style={styles.thumbs}>
        {day.photos.map((uri, i) => (
          <View key={i} style={i > 0 && styles.overlap}>
            <MealThumb uri={uri} size={34} round />
          </View>
        ))}
      </View>
      <Chevron />
    </Pressable>
  );
}

/** Past meals: the goal, the last 7 days against it, and every earlier day with meals. */
export default function HistoryScreen() {
  const today = useToday();
  const { settings } = useNutritionSettings();
  const [limit, setLimit] = useState(PAGE);
  const recent = useDayNutrients(addDays(today, -6), today);
  const earlier = usePastDays(today, limit);
  const week = lastWeek(recent.days, today, settings);
  const failed = recent.error || earlier.error;

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <View style={styles.header}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
            Past meals
          </Text>
        </View>

        <GoalCard />
        {settings.hasDetails ? null : <AddDetailsCard />}

        {failed ? (
          <View style={[food.card, styles.message]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.messageText}>
              Couldn&apos;t load your past meals
            </Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => {
                recent.retry();
                earlier.retry();
              }}
            />
          </View>
        ) : (
          <>
            <View style={[food.card, styles.week]}>
              <View style={styles.weekTop}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.weekTitle}>
                  Last 7 days
                </Text>
                {week.average === null ? null : (
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
                    {averageLabel(week, week.average)}
                  </Text>
                )}
              </View>
              <WeekChart week={week} />
              {settings.targets?.protein != null && week.logged > 0 ? (
                <View style={styles.hits}>
                  <View style={styles.hitDot} />
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.hitText}>
                    {`Hit protein on ${week.hits} of ${week.logged} ${week.logged === 1 ? 'day' : 'days'}`}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.section}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.heading}>
                Earlier
              </Text>
              {earlier.loading && !earlier.days.length ? null : earlier.days.length ? (
                <>
                  <View style={[food.card, styles.list]}>
                    {earlier.days.map((day, i) => (
                      <PastDayRow key={day.day} day={day} today={today} last={i === earlier.days.length - 1} />
                    ))}
                  </View>
                  {earlier.days.length >= limit ? (
                    <Button title="Show more" variant="secondary" onPress={() => setLimit(limit + PAGE)} />
                  ) : null}
                </>
              ) : (
                <View style={[food.card, styles.message]}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.messageText}>
                    No earlier meals yet
                  </Text>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 10,
    alignItems: 'flex-start',
  },
  week: {
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 14,
  },
  weekTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  weekTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  hits: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hitDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: nutrientColors.protein,
  },
  hitText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.text,
  },
  section: {
    gap: 10,
  },
  list: {
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 18,
    paddingRight: 14,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  rowDay: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  thumbs: {
    flexDirection: 'row',
  },
  overlap: {
    marginLeft: -10,
  },
  message: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 26,
    paddingHorizontal: 20,
  },
  messageText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.textMuted,
  },
});
