import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';

import { dayTotals } from '../log/totals';
import type { LogEntry } from '../log/types';
import { useNutritionSettings } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { IdeaCard } from './idea-card';
import { fitsPrefs, homeIdeas } from './pick';
import { useIdeaSlot } from './use-idea-slot';
import { useRecipes } from './use-recipes';

/**
 * Two ideas for the next meal under today's meals, with See all. When none fit (over for the
 * day, or the person's diet leaves nothing), one quiet row still leads to Ideas and Quick protein.
 */
export function HomeIdeas({ entries }: { entries: LogEntry[] }) {
  const { settings, prefs } = useNutritionSettings();
  const { recipes, quick, status } = useRecipes();
  const slot = useIdeaSlot();
  if (status !== 'ready') return null;
  const ideas = homeIdeas(recipes, { slot, settings, prefs, eaten: dayTotals(entries) });
  const openIdeas = () => router.push({ pathname: '/food/ideas', params: { slot } });

  if (!ideas) {
    // Only when Ideas has something for this person: an empty page is no help.
    if (!recipes.some((r) => fitsPrefs(r, prefs)) && !quick.some((q) => fitsPrefs(q, prefs))) return null;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={openIdeas}
        style={({ pressed }) => [food.card, styles.more, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.moreText}>
          Ideas and quick protein
        </Text>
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
      </Pressable>
    );
  }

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
          onPress={openIdeas}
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
  more: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  moreText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
});
