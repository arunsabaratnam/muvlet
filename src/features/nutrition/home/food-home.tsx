import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { addDays, useToday } from '../log/dates';
import { useDayLog } from '../log/store';
import { PhotoSourceSheet } from '../photos/photo-source-sheet';
import { food, TEXT_GROWTH } from '../styles';

import { DaySwitcher } from './day-switcher';
import { MealRow } from './meal-row';
import { SummaryCard } from './summary-card';
import { UndoToast } from './undo-toast';

function CameraIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"
        fill="none"
        stroke={colors.surface}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={13} r={3.5} fill="none" stroke={colors.surface} strokeWidth={2} />
    </Svg>
  );
}

function SearchIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Circle cx={11} cy={11} r={7} fill="none" stroke={colors.text} strokeWidth={2.2} />
      <Path d="M20 20l-4-4" stroke={colors.text} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

function ClockIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill="none" stroke={colors.text} strokeWidth={2} />
      <Path d="M12 7v5l3 2" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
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
  const [snapping, setSnapping] = useState(false);
  const day = addDays(today, -back);
  const { entries, loading, error, retry } = useDayLog(day);

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <View style={styles.header}>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Past meals"
            onPress={() => router.push('/food/history')}
            style={({ pressed }) => [styles.past, pressed && styles.pastPressed]}>
            <ClockIcon />
          </Pressable>
        </View>

        <SummaryCard day={day} today={today} entries={entries} />

        <View style={styles.actions}>
          <View style={styles.snap}>
            <Button title="Snap a meal" icon={<CameraIcon />} onPress={() => setSnapping(true)} />
          </View>
          <Button
            title="Search"
            variant="secondary"
            icon={<SearchIcon />}
            // Logging while looking at another day logs to that day.
            onPress={() =>
              router.push({ pathname: '/log/search', params: back ? { day } : {} })
            }
          />
        </View>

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
      <PhotoSourceSheet
        visible={snapping}
        title="Snap a meal"
        onClose={() => setSnapping(false)}
        onPicked={(photo) => {
          setSnapping(false);
          router.push({ pathname: '/log/photo-meal', params: back ? { photo, day } : { photo } });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  past: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  snap: {
    flex: 1,
  },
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
