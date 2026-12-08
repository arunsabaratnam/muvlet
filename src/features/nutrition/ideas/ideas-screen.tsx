import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { BackButton } from '../add/back-button';
import { PlusIcon } from '../add/plus-icon';
import { Chip } from '../goal/chip';
import { entryOf, whenNow } from '../log/copy';
import { SLOT_LABELS, useToday } from '../log/dates';
import { useDayLog, useFoodLog } from '../log/store';
import { dayTotals } from '../log/totals';
import type { Slot } from '../log/types';
import { useNutritionSettings, useShowCalories } from '../settings-store';
import { food, plateColors, TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { PROTEIN_TEXT, recipeMeta } from './idea-card';
import { fitsPrefs, ideasLine, rankIdeas } from './pick';
import { PlateArt } from './plate-art';
import type { ReadyRecipe } from './recipe';
import { useIdeaSlot } from './use-idea-slot';
import { useRecipes } from './use-recipes';

/** "High protein" means at least this much in the recipe. */
const HIGH_PROTEIN = 30;
const QUICK_MINUTES = 20;
const SLOTS = Object.keys(SLOT_LABELS) as Slot[];
const isSlot = (value: string | undefined): value is Slot => SLOTS.includes(value as Slot);

function IdeaRow({ recipe, slot }: { recipe: ReadyRecipe; slot: Slot }) {
  const meta = recipeMeta(recipe, useShowCalories());
  // With the meal filter off, a recipe for another meal logs for a meal it suits.
  const forSlot = recipe.slots.includes(slot) ? slot : recipe.slots[0];
  const protein = `${Math.round(recipe.totals.protein)} g protein`;
  return (
    <Pressable
      testID="idea-row"
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, ${meta}, ${protein}`}
      onPress={() => router.push({ pathname: '/food/recipe/[id]', params: { id: recipe.id, slot: forSlot } })}
      style={({ pressed }) => [food.card, styles.row, pressed && styles.pressed]}>
      <View style={styles.plate}>
        <PlateArt art={recipe.art} size={72} />
      </View>
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.rowName}>
          {recipe.name}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
          {meta}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.protein}>
          {protein}
        </Text>
      </View>
    </Pressable>
  );
}

/** Ideas: recipes for a meal that suit the person, with filters, and quick protein to add now. */
export default function IdeasScreen() {
  const params = useLocalSearchParams<{ slot?: string }>();
  const nextMeal = useIdeaSlot();
  const slot = isSlot(params.slot) ? params.slot : nextMeal;
  const { settings, prefs } = useNutritionSettings();
  const showCalories = useShowCalories();
  const today = useToday();
  const eaten = dayTotals(useDayLog(today).entries);
  const log = useFoodLog();
  const { recipes, quick, status } = useRecipes();
  const { busy, run } = useBusy();

  const [bySlot, setBySlot] = useState(true);
  const [highProtein, setHighProtein] = useState(false);
  const [fast, setFast] = useState(false);
  const [vegetarian, setVegetarian] = useState(false);
  // Someone already vegetarian or vegan gets that from their diet; the chip would do nothing.
  const veggieDiet = prefs.diet.includes('Vegetarian') || prefs.diet.includes('Vegan');

  const shown = rankIdeas(
    recipes.filter(
      (r) =>
        fitsPrefs(r, prefs) &&
        (!bySlot || r.slots.includes(slot)) &&
        (!highProtein || r.totals.protein >= HIGH_PROTEIN) &&
        (!fast || r.minutes < QUICK_MINUTES) &&
        (!vegetarian || r.kind === 'vegetarian' || r.kind === 'vegan'),
    ),
    settings,
    eaten,
  );
  const protein = quick
    .filter((q) => fitsPrefs(q, prefs))
    .sort((a, b) => b.totals.protein - a.totals.protein)
    .slice(0, 3);
  const line = ideasLine(settings, eaten);

  // Quick protein is eaten now, so it's logged for the meal the clock says, as Search does.
  const add = (item: ReadyRecipe) =>
    run(async () => {
      try {
        await log.add(entryOf(whenNow(), item.items[0]));
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      router.dismissTo('/food');
    });

  return (
    <SafeAreaView edges={['top']} style={food.screen}>
      <ScrollView contentContainerStyle={food.content}>
        <View style={styles.header}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.title}>
            Ideas
          </Text>
          {line ? (
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.line}>
              {line}
            </Text>
          ) : null}
        </View>

        {status === 'unavailable' ? (
          <View style={[food.card, styles.message]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.messageText}>
              Ideas need the food database, which didn&apos;t open.
            </Text>
          </View>
        ) : status === 'loading' ? null : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              style={styles.chipStrip}>
              <Chip label={SLOT_LABELS[slot]} selected={bySlot} onPress={() => setBySlot(!bySlot)} />
              <Chip label="High protein" selected={highProtein} onPress={() => setHighProtein(!highProtein)} />
              <Chip label={`Under ${QUICK_MINUTES} min`} selected={fast} onPress={() => setFast(!fast)} />
              {veggieDiet ? null : (
                <Chip label="Vegetarian" selected={vegetarian} onPress={() => setVegetarian(!vegetarian)} />
              )}
            </ScrollView>

            <View style={styles.list}>
              {shown.length ? (
                shown.map((recipe) => <IdeaRow key={recipe.id} recipe={recipe} slot={slot} />)
              ) : (
                <View style={[food.card, styles.message]}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.messageText}>
                    No ideas match these filters
                  </Text>
                </View>
              )}
            </View>

            {protein.length ? (
              <View style={styles.section}>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={food.heading}>
                  Quick protein
                </Text>
                <View style={[food.card, styles.quick]}>
                  {protein.map((item, i) => {
                    const grams = `${Math.round(item.totals.protein)} g protein`;
                    return (
                      <View key={item.id} style={[styles.quickRow, i < protein.length - 1 && styles.divider]}>
                        <View style={styles.rowText}>
                          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.quickName}>
                            {`${item.name}, ${item.ingredients[0].label}`}
                          </Text>
                          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
                            {showCalories
                              ? `${withCommas(Math.round(item.totals.calories))} kcal · ${grams}`
                              : grams}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Add ${item.name}`}
                          accessibilityState={{ disabled: busy }}
                          disabled={busy}
                          onPress={() => add(item)}
                          style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                          <PlusIcon />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}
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
  line: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textSoft,
  },
  chipStrip: {
    marginHorizontal: -16,
    flexGrow: 0,
  },
  chips: {
    gap: 8,
    paddingHorizontal: 16,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
  },
  pressed: {
    opacity: 0.85,
  },
  plate: {
    width: 84,
    height: 84,
    borderRadius: 16,
    backgroundColor: plateColors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  rowName: {
    fontFamily: fonts.bodyBold,
    fontSize: 17,
    color: colors.text,
  },
  protein: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: PROTEIN_TEXT,
  },
  section: {
    gap: 10,
  },
  quick: {
    overflow: 'hidden',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 18,
    paddingRight: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  quickName: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  add: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    alignItems: 'center',
    paddingVertical: 26,
    paddingHorizontal: 20,
  },
  messageText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
