import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { coachColors, colors, fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import type { Place } from '../content/types';
import { useWorkouts } from '../data/store';
import { fitFacts } from '../domain/fit';
import { recommend } from '../domain/recommend';
import { daysLabel, factChip, minutesLabel, placeLabel } from './plan-facts';

const FILTERS: { label: string; places: Place[] }[] = [
  { label: 'All', places: ['gym', 'home-dumbbells', 'home-none'] },
  { label: 'Gym', places: ['gym'] },
  { label: 'Home', places: ['home-dumbbells', 'home-none'] },
  { label: 'No equipment', places: ['home-none'] },
];

const FIT_GREEN = '#1C7A4A';

function BackIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primaryPressed} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 6l-6 6 6 6" />
    </Svg>
  );
}

function Tick() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={FIT_GREEN} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

/** Every plan (board 5), filtered by where it's done, with the person's own and best fit marked. */
export function PlansScreen() {
  const { content, profile, plan } = useWorkouts();
  const [filter, setFilter] = useState(FILTERS[0]);
  const best = recommend(profile, content).program.id;
  const programs = content.programs.filter((p) => filter.places.includes(p.fit.place));

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Workouts" onPress={() => router.back()} style={styles.back}>
          <BackIcon />
          <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.backText}>
            Workouts
          </Text>
        </Pressable>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>
          All plans
        </Text>

        <View style={styles.filters}>
          {FILTERS.map((f) => {
            const on = f.label === filter.label;
            return (
              <Pressable
                key={f.label}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f)}
                style={[styles.filter, on && styles.filterOn]}>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={[styles.filterText, on && styles.filterTextOn]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.list}>
          {programs.map((program) => {
            const facts = fitFacts(program, profile, content);
            const meta = `${placeLabel(program.fit.place)} · ${daysLabel(program.fit.days)} · ${minutesLabel(facts.minutes)}`;
            const mine = plan?.programId === program.id;
            const fits = best === program.id;
            const fact = factChip(program, facts);
            const label = [program.name, meta, mine && 'Your plan', fits && 'Best fit for you', fact].filter(Boolean).join(', ');
            return (
              <Pressable
                key={program.id}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => router.push(`/workouts/plan/${program.id}`)}
                style={({ pressed }) => [styles.card, mine && styles.mine, pressed && styles.pressed]}>
                <View style={styles.cardTop}>
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.name}>
                    {program.name}
                  </Text>
                  {mine ? (
                    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.badge}>
                      Your plan
                    </Text>
                  ) : null}
                </View>
                <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.meta}>
                  {meta}
                </Text>
                {fits ? (
                  <View style={styles.fitRow}>
                    <Tick />
                    <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.fitText}>
                      Best fit for you
                    </Text>
                  </View>
                ) : null}
                {fact ? (
                  <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.fact}>
                    {fact}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: -6,
  },
  backText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 32,
    letterSpacing: -0.5,
    color: colors.text,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filter: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  filterOn: {
    borderColor: colors.text,
    backgroundColor: colors.text,
  },
  filterText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14.5,
    color: colors.text,
  },
  filterTextOn: {
    color: colors.onPrimary,
  },
  list: {
    gap: 10,
  },
  card: {
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  mine: {
    borderWidth: 2,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderColor: coachColors.rex.ink,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 17,
    color: colors.text,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: coachColors.rex.ink,
    fontFamily: fonts.bodyExtraBold,
    fontSize: 12,
    color: colors.onPrimary,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  fitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fitText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: FIT_GREEN,
  },
  fact: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.textSoft,
  },
  pressed: {
    opacity: 0.7,
  },
});
