import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors } from '@/constants/theme';

import { AddDetailsCard } from '../goal/add-details-card';
import { HomeIdeas } from '../ideas/home-ideas';
import { addDays, useToday } from '../log/dates';
import { useDayLog } from '../log/store';
import { PhotoSourceSheet } from '../photos/photo-source-sheet';
import { useNutritionSettings } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { DayMeals } from './day-meals';
import { DaySwitcher } from './day-switcher';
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

function SlidersIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={15} cy={7} r={2.2} fill="none" stroke={colors.text} strokeWidth={2} />
      <Circle cx={9} cy={17} r={2.2} fill="none" stroke={colors.text} strokeWidth={2} />
    </Svg>
  );
}

/** The Food tab: how the day stands, ways to log, and the day's meals. */
export default function FoodHome() {
  const today = useToday();
  const { settings } = useNutritionSettings();
  // The past day being looked at, kept as a date so it stays put at midnight; null is today,
  // which follows the clock.
  const [viewing, setViewing] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const day = viewing !== null && viewing < today ? viewing : today;
  const isToday = day === today;
  const dayLog = useDayLog(day);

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
              onPrevious={() => setViewing(addDays(day, -1))}
              onNext={() => {
                const next = addDays(day, 1);
                setViewing(next < today ? next : null);
              }}
            />
          </View>
          <View style={styles.headerButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Goal & diet"
              onPress={() => router.push('/food/goal')}
              style={({ pressed }) => [styles.past, pressed && styles.pastPressed]}>
              <SlidersIcon />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Past meals"
              onPress={() => router.push('/food/history')}
              style={({ pressed }) => [styles.past, pressed && styles.pastPressed]}>
              <ClockIcon />
            </Pressable>
          </View>
        </View>

        <SummaryCard day={day} today={today} entries={dayLog.entries} />
        {settings.hasDetails ? null : <AddDetailsCard />}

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
              router.push({ pathname: '/log/search', params: isToday ? {} : { day } })
            }
          />
        </View>

        <DayMeals
          log={dayLog}
          heading={isToday ? 'Today' : 'Meals'}
          empty={isToday ? 'No meals yet today' : 'No meals this day'}
        />
        {/* Ideas are for what's next today, not for days gone by. */}
        {isToday ? <HomeIdeas entries={dayLog.entries} /> : null}
      </ScrollView>
      <UndoToast />
      <PhotoSourceSheet
        visible={snapping}
        title="Snap a meal"
        onClose={() => setSnapping(false)}
        onPicked={(photo) => {
          setSnapping(false);
          router.push({ pathname: '/log/photo-meal', params: isToday ? { photo } : { photo, day } });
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
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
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
});
