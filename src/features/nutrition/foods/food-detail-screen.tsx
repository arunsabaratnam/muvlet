import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';

import { BackButton } from '../add/back-button';
import { Kcal } from '../kcal';
import { entryOf, whenNow } from '../log/copy';
import { dayLabel, SLOT_LABELS, useToday } from '../log/dates';
import { useDayLog, useEntry, useFoodLog } from '../log/store';
import { dayTotals, itemNutrients } from '../log/totals';
import { AmountSheet } from '../meal/amount-sheet';
import { WhenSheet, type When } from '../meal/when-sheet';
import { useOptionalMealDraft } from '../photos/meal-draft';
import { useNutritionSettings } from '../settings-store';
import { food as foodStyles, nutrientColors, TEXT_GROWTH } from '../styles';
import { useBusy } from '@/lib/use-busy';

import { useFoodsDb } from './context';
import { useFood } from './hooks';
import { PlateFigure } from './plate-figure';
import { foodItem, handGuide, leavesLine, portionTiles } from './portions';
import { PortionTiles } from './portion-tiles';
import type { Food, Portion } from './types';

type Params = { id: string; day?: string; addTo?: string; grams?: string };

/** "0.9 g" under 10 g, "29 g" from there. */
function gramsText(n: number) {
  return n < 10 ? `${Math.round(n * 10) / 10} g` : `${Math.round(n)} g`;
}

/** The amount to open on: one passed in (its tile if it matches one), else the usual amount. */
function startingAmount(food: Food, tiles: Portion[], grams?: string): Portion {
  const given = Number(grams);
  if (!grams || !(given > 0)) return tiles[1];
  return tiles.find((tile) => Math.abs(tile.grams - given) < 0.5) ?? { label: `${given} g`, grams: given };
}

/** A food from the database: pick how much, see its nutrition, and log it. */
export default function FoodDetailScreen() {
  const { id } = useLocalSearchParams<Params>();
  const food = useFood(id);
  const foodsDb = useFoodsDb();

  if (food === undefined) return <SafeAreaView style={[foodStyles.screen, styles.screen]} />;
  if (food === null) {
    return (
      <SafeAreaView edges={['top']} style={[foodStyles.screen, styles.screen]}>
        <View style={foodStyles.content}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.muted}>
            {foodsDb === null ? "This food can't be looked up right now" : "This food isn't in the database"}
          </Text>
        </View>
      </SafeAreaView>
    );
  }
  return <FoodDetail food={food} />;
}

function FoodDetail({ food }: { food: Food }) {
  const { day, addTo, grams } = useLocalSearchParams<Params>();
  const log = useFoodLog();
  const { settings } = useNutritionSettings();
  const current = useToday();
  const { busy, run } = useBusy();
  const draft = useOptionalMealDraft();
  // 'draft' is the photo meal being put together; any other `addTo` is a logged meal.
  const toDraft = addTo === 'draft';
  const { entry: meal } = useEntry(addTo && !toDraft ? addTo : '');
  const tiles = portionTiles(food);

  const [amount, setAmount] = useState(() => startingAmount(food, tiles, grams));
  const [when, setWhen] = useState<When>(() => whenNow(day));
  const [choosingWhen, setChoosingWhen] = useState(false);
  const [choosingOther, setChoosingOther] = useState(false);

  const selected = tiles.findIndex((tile) => tile.label === amount.label && tile.grams === amount.grams);
  const nutrients = itemNutrients(food.per100g, amount.grams);
  const usual = food.portions[food.defaultPortion];
  const guide = handGuide(amount.label);

  // What's left is counted against the day it's going on.
  const targetDay = addTo ? (meal?.day ?? when.day) : when.day;
  const { entries } = useDayLog(targetDay);
  const line = leavesLine(settings, dayTotals(entries), nutrients, targetDay === current);

  const add = () =>
    run(async () => {
      const item = foodItem(food, amount.grams, amount.label);
      try {
        if (toDraft) draft?.add(item);
        else if (addTo) await log.addItem(addTo, item);
        else await log.add(entryOf(when, item));
      } catch {
        Alert.alert("Couldn't save that", 'Nothing was logged. Check your phone has space, then try again.');
        return;
      }
      // Back past Search to the photo meal; or to the logged meal; or close logging.
      if (toDraft) router.dismiss(2);
      else if (addTo) router.dismissTo({ pathname: '/food/meal/[id]', params: { id: addTo } });
      else router.dismissTo('/food');
    });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[foodStyles.screen, styles.screen]}>
      <ScrollView contentContainerStyle={foodStyles.content}>
        <BackButton />
        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
            {food.name}
          </Text>
          {addTo ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Change the day, meal or time"
              onPress={() => setChoosingWhen(true)}
              style={styles.pill}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.pillText}>
                {`${dayLabel(when.day, current).split(',')[0]} · ${SLOT_LABELS[when.slot]}`}
              </Text>
            </Pressable>
          )}
        </View>

        <PlateFigure
          caption={guide ? `${amount.label} · ${guide}` : amount.label}
          scale={amount.grams / usual.grams}
        />

        <View style={styles.section}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.sectionLabel}>
            Amount
          </Text>
          <PortionTiles
            tiles={tiles.map((tile) => ({
              label: tile.label,
              size: tile.grams,
              detail: `${Math.round(tile.grams)} g`,
              accessibilityLabel: `${tile.label}, ${Math.round(tile.grams)} grams`,
            }))}
            selected={selected}
            onSelect={(i) => setAmount(tiles[i])}
          />
          <Pressable accessibilityRole="button" onPress={() => setChoosingOther(true)} style={styles.other}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.otherText}>
              Other amount
            </Text>
          </Pressable>
        </View>

        <View style={[foodStyles.card, styles.nutrition]}>
          <Kcal value={nutrients.calories} style={styles.kcal} />
          <View style={styles.macros}>
            {(['protein', 'carbs', 'fat'] as const).map((key) => (
              <View key={key} style={styles.macro}>
                <View style={styles.macroLabelRow}>
                  <View style={[styles.dot, { backgroundColor: nutrientColors[key] }]} />
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.macroLabel}>
                    {key[0].toUpperCase() + key.slice(1)}
                  </Text>
                </View>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.macroValue}>
                  {gramsText(nutrients[key])}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {line ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.leaves}>
            {line}
          </Text>
        ) : null}
        <Button
          title={
            toDraft
              ? 'Add to meal'
              : addTo
                ? `Add to ${meal?.name ?? 'meal'}`
                : `Add to ${SLOT_LABELS[when.slot].toLowerCase()}`
          }
          disabled={busy || (!!addTo && !toDraft && !meal)}
          onPress={add}
        />
      </View>

      <WhenSheet
        visible={choosingWhen}
        value={when}
        today={current}
        onClose={() => setChoosingWhen(false)}
        onDone={(chosen) => {
          setWhen(chosen);
          setChoosingWhen(false);
        }}
      />
      <AmountSheet
        visible={choosingOther}
        name={food.name}
        grams={Math.round(amount.grams)}
        onClose={() => setChoosingOther(false)}
        onDone={(chosen) => {
          setAmount({ label: `${Math.round(chosen * 10) / 10} g`, grams: chosen });
          setChoosingOther(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.surface,
  },
  titleBlock: {
    gap: 10,
  },
  title: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.4,
    color: colors.text,
  },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  pillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.text,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    color: colors.textMuted,
  },
  other: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  otherText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
  nutrition: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  kcal: {
    fontFamily: fonts.headingHeavy,
    fontSize: 30,
    color: colors.text,
  },
  macros: {
    flexDirection: 'row',
    gap: 16,
  },
  macro: {
    gap: 3,
  },
  macroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  macroLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  macroValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  footer: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
  leaves: {
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
});
