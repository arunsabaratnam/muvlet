import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { dayTotals } from '../log/totals';
import type { LogEntry } from '../log/types';
import { useNutritionSettings } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { IdeaCard } from './idea-card';
import { homeIdeas, ideaSlot } from './pick';
import { useRecipes } from './use-recipes';

/** Two ideas for the next meal under today's meals, with See all. Nothing when none fit. */
export function HomeIdeas({ entries }: { entries: LogEntry[] }) {
  const { settings, prefs } = useNutritionSettings();
  const { recipes, status } = useRecipes();
  const slot = ideaSlot(new Date());
  const ideas =
    status === 'ready' ? homeIdeas(recipes, { slot, settings, prefs, eaten: dayTotals(entries) }) : null;
  if (!ideas) return null;

  return (
    <View style={styles.section}>
      <View style={styles.top}>
        <View style={styles.titles}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.heading}>
            {ideas.title}
          </Text>
          {ideas.subtitle ? (
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.subtitle}>
              {ideas.subtitle}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/food/ideas', params: { slot } })}
          style={styles.all}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.allText}>
            See all
          </Text>
        </Pressable>
      </View>
      <View style={styles.cards}>
        {ideas.recipes.map((recipe) => (
          <IdeaCard key={recipe.id} recipe={recipe} slot={slot} />
        ))}
        {/* One idea keeps a card's width. */}
        {ideas.recipes.length === 1 ? <View style={styles.spacer} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  titles: {
    flexShrink: 1,
    gap: 2,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textSoft,
  },
  all: {
    minHeight: 44,
    justifyContent: 'center',
  },
  allText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
  cards: {
    flexDirection: 'row',
    gap: 12,
  },
  spacer: {
    flex: 1,
  },
});
