import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import type { Slot } from '../log/types';
import { useShowCalories } from '../settings-store';
import { food, plateColors, TEXT_GROWTH } from '../styles';

import { PlateArt } from './plate-art';
import type { ReadyRecipe } from './recipe';

/** The protein figure's text colour on white, as on the canvas. */
export const PROTEIN_TEXT = '#A9460A';

/** "25 min · 570 kcal", or in Just meals "25 min · 1 veg" (just "25 min" with none). */
export function recipeMeta(recipe: ReadyRecipe, showCalories: boolean) {
  const time = `${recipe.minutes} min`;
  if (showCalories) return `${time} · ${withCommas(Math.round(recipe.totals.calories))} kcal`;
  return recipe.vegServings ? `${time} · ${recipe.vegServings} veg` : time;
}

/** One idea on Food: its plate, name, time and numbers. Opens the recipe for `slot`. */
export function IdeaCard({ recipe, slot }: { recipe: ReadyRecipe; slot: Slot }) {
  const meta = recipeMeta(recipe, useShowCalories());
  const protein = `${Math.round(recipe.totals.protein)} g protein`;
  return (
    <Pressable
      testID="idea-card"
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, ${meta}, ${protein}`}
      onPress={() => router.push({ pathname: '/food/recipe/[id]', params: { id: recipe.id, slot } })}
      style={({ pressed }) => [food.card, styles.card, pressed && styles.pressed]}>
      <View style={styles.plate}>
        <PlateArt art={recipe.art} size={92} />
      </View>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name}>
          {recipe.name}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>
          {meta}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.protein}>
          {protein}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.85,
  },
  plate: {
    height: 112,
    backgroundColor: plateColors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    gap: 4,
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  name: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  protein: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: PROTEIN_TEXT,
  },
});
