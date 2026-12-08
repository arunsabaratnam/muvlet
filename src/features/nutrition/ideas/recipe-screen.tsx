import { router, useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { BackButton } from '../add/back-button';
import { leavesLine } from '../foods/portions';
import { whenNow } from '../log/copy';
import { SLOT_LABELS, useToday } from '../log/dates';
import { useDayLog, useFoodLog } from '../log/store';
import { dayTotals } from '../log/totals';
import type { Slot } from '../log/types';
import { MealTotals } from '../meal/meal-totals';
import { useNutritionSettings } from '../settings-store';
import { food, plateColors, TEXT_GROWTH } from '../styles';
import { useBusy } from '../use-busy';

import { PlateArt } from './plate-art';
import type { ReadyRecipe } from './recipe';
import { useIdeaSlot } from './use-idea-slot';
import { useRecipes } from './use-recipes';

const SLOTS = Object.keys(SLOT_LABELS) as Slot[];
const isSlot = (value: string | undefined): value is Slot => SLOTS.includes(value as Slot);

/** "Log for dinner", or "Log as a snack". */
function logTitle(slot: Slot) {
  return slot === 'snack' ? 'Log as a snack' : `Log for ${slot}`;
}

/** Why there's no recipe to show, with a way back. */
function Missing({ text }: { text: string }) {
  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <View style={[food.content, styles.missing]}>
        <BackButton />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.missingText}>
          {text}
        </Text>
      </View>
    </SafeAreaView>
  );
}

/** Space above and below the footer's button. */
const FOOTER_PAD = 12;

function RecipeBody({ recipe, slot }: { recipe: ReadyRecipe; slot: Slot }) {
  const insets = useSafeAreaInsets();
  const { settings } = useNutritionSettings();
  const today = useToday();
  const { entries } = useDayLog(today);
  const log = useFoodLog();
  const { busy, run } = useBusy();
  const line = leavesLine(settings, dayTotals(entries), recipe.totals, true);

  const logIt = () =>
    run(async () => {
      try {
        await log.add({
          ...whenNow(),
          slot,
          name: recipe.name,
          photoUri: null,
          savedMealId: null,
          servings: null,
          portion: 1,
          items: recipe.items,
        });
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      router.dismissTo('/food');
    });

  return (
    <View style={food.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* The picture runs up under the status bar; Back sits below it. */}
        <View style={[styles.hero, { paddingTop: insets.top + 24 }]}>
          <PlateArt art={recipe.art} size={240} />
        </View>
        <View style={[styles.back, { top: insets.top + 8 }]}>
          <BackButton />
        </View>

        <View style={styles.sheet}>
          <View style={styles.titles}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.title}>
              {recipe.name}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>
              {`${recipe.minutes} min · Serves 1`}
            </Text>
          </View>

          <MealTotals totals={recipe.totals} label="Per serving" />

          <View>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
              Ingredients
            </Text>
            {recipe.ingredients.map((ingredient, i) => (
              <View
                key={`${ingredient.foodId}-${i}`}
                accessible
                accessibilityLabel={`${ingredient.name}, ${ingredient.label}`}
                style={[styles.ingredient, i < recipe.ingredients.length - 1 && styles.divider]}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.ingredientName}>
                  {ingredient.name}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.ingredientAmount}>
                  {ingredient.label}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.steps}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
              Steps
            </Text>
            {recipe.steps.map((step, i) => (
              <View key={i} style={styles.step} accessible accessibilityLabel={`Step ${i + 1}: ${step}`}>
                <View style={styles.number}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.numberText}>
                    {i + 1}
                  </Text>
                </View>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.stepText}>
                  {step}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Sits just above the tab bar, so no bottom safe area here. */}
      {/* The tab bar steps aside here, so the footer clears the home indicator itself. */}
      <View style={[styles.footer, { paddingBottom: FOOTER_PAD + insets.bottom }]}>
        {line ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.line}>
            {line}
          </Text>
        ) : null}
        <Button title={logTitle(slot)} disabled={busy} onPress={logIt} />
      </View>
    </View>
  );
}

/** A recipe: how it's made, its numbers per serving, and Log for the meal it was picked for. */
export default function RecipeScreen() {
  const params = useLocalSearchParams<{ id: string; slot?: string }>();
  const nextMeal = useIdeaSlot();
  const slot = isSlot(params.slot) ? params.slot : nextMeal;
  const { recipes, status } = useRecipes();

  if (status === 'loading') return <SafeAreaView edges={['top']} style={food.screen} />;
  if (status === 'unavailable') return <Missing text="Recipes need the food database, which didn't open." />;
  const recipe = recipes.find((r) => r.id === params.id);
  if (!recipe) return <Missing text="This recipe isn't here any more" />;
  return <RecipeBody recipe={recipe} slot={slot} />;
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: 32,
  },
  hero: {
    alignItems: 'center',
    paddingBottom: 48,
    backgroundColor: plateColors.backdrop,
  },
  back: {
    position: 'absolute',
    left: 16,
  },
  sheet: {
    marginTop: -26,
    gap: 20,
    paddingTop: 24,
    paddingHorizontal: 16,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: colors.background,
  },
  titles: {
    gap: 6,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.4,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 26,
    color: colors.text,
    marginBottom: 6,
  },
  ingredient: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  ingredientName: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  ingredientAmount: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textMuted,
  },
  steps: {
    gap: 12,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  number: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 14,
    color: colors.text,
  },
  stepText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  footer: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: FOOTER_PAD,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  line: {
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  missing: {
    alignItems: 'flex-start',
    gap: 16,
  },
  missingText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 17,
    color: colors.text,
  },
});
