import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { PlusIcon } from '../add/plus-icon';
import { itemNutrients } from '../log/totals';
import type { LogItem } from '../log/types';
import { useShowCalories } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

import { AmountSheet } from './amount-sheet';

type MealItemsProps = {
  items: LogItem[];
  /** The items after an amount change or a removal. */
  onChange: (items: LogItem[]) => void;
  onAddItem: () => void;
  /** "In this meal" unless given ("Ingredients", "Added this time"). */
  heading?: string;
  /** "Add item" unless given ("Add ingredient"). */
  addLabel?: string;
  /** Takes a removal instead of `onChange`, e.g. to offer Undo. */
  onRemove?: (item: LogItem) => void;
  /** Rows swipe left to show Remove. Needs a gesture root around the screen. */
  swipeToRemove?: boolean;
};

function Chevron() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      <Path
        d="M9 6l6 6-6 6"
        fill="none"
        stroke={colors.textFaint}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** What a food's row says: its amount (if it has one), its protein and its calories. */
function rowText(item: LogItem, showCalories: boolean) {
  const amount =
    item.grams !== null && item.per100g !== null ? `${Math.round(item.grams)} g` : item.amountLabel;
  const protein = `${Math.round(item.nutrients.protein)} g protein`;
  const kcal = `${withCommas(Math.round(item.nutrients.calories))} kcal`;
  return {
    // Calories on the right; in Just meals, protein takes their place.
    meta: [amount, showCalories ? protein : null].filter(Boolean).join(' · '),
    value: showCalories ? kcal : protein,
    label: [item.name, amount, protein, showCalories ? kcal : null].filter(Boolean).join(', '),
  };
}

/** "In this meal": a card of the foods (tap one to change or remove it), and "Add item". */
export function MealItems({
  items,
  onChange,
  onAddItem,
  heading = 'In this meal',
  addLabel = 'Add item',
  onRemove,
  swipeToRemove = false,
}: MealItemsProps) {
  const [editing, setEditing] = useState<LogItem | null>(null);
  const showCalories = useShowCalories();
  const remove = (item: LogItem) =>
    onRemove ? onRemove(item) : onChange(items.filter((i) => i.id !== item.id));

  // The same amount changes nothing, and mustn't re-work its numbers.
  const setGrams = (item: LogItem, grams: number) =>
    grams !== item.grams &&
    onChange(
      items.map((i) =>
        i.id === item.id && i.per100g ? { ...i, grams, nutrients: itemNutrients(i.per100g, grams) } : i,
      ),
    );

  return (
    <View style={styles.items}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} accessibilityRole="header" style={styles.heading}>
        {heading}
      </Text>
      {items.length ? (
        <View style={[food.card, styles.card]}>
          {items.map((item, i) => {
            const { meta, value, label } = rowText(item, showCalories);
            const row = (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint="Change the amount, or remove it"
                // VoiceOver's actions rotor offers Remove too.
                accessibilityActions={[{ name: 'remove', label: 'Remove' }]}
                onAccessibilityAction={(event) => event.nativeEvent.actionName === 'remove' && remove(item)}
                onPress={() => setEditing(item)}
                style={({ pressed }) => [
                  styles.row,
                  i < items.length - 1 && styles.divider,
                  pressed && styles.pressed,
                ]}>
                <View style={styles.middle}>
                  <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {meta ? (
                    <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>
                      {meta}
                    </Text>
                  ) : null}
                </View>
                <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.value}>
                  {value}
                </Text>
                <Chevron />
              </Pressable>
            );
            if (!swipeToRemove) return row;
            return (
              <ReanimatedSwipeable
                key={item.id}
                friction={2}
                rightThreshold={40}
                renderRightActions={() => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.name}`}
                    onPress={() => remove(item)}
                    style={styles.swipeRemove}>
                    <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.swipeRemoveText}>
                      Remove
                    </Text>
                  </Pressable>
                )}>
                {row}
              </ReanimatedSwipeable>
            );
          })}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={onAddItem} style={styles.add}>
        <PlusIcon />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.addText}>
          {addLabel}
        </Text>
      </Pressable>

      <AmountSheet
        visible={editing !== null}
        name={editing?.name ?? ''}
        grams={editing && editing.per100g !== null ? editing.grams : null}
        // A quick add (no food behind it, no weight) changes by its numbers.
        nutrients={editing && editing.foodId === null && editing.per100g === null ? editing.nutrients : undefined}
        onNumbers={(nutrients) => {
          if (editing) onChange(items.map((i) => (i.id === editing.id ? { ...i, nutrients } : i)));
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
        onDone={(grams) => {
          if (editing) setGrams(editing, grams);
          setEditing(null);
        }}
        onRemove={() => {
          if (editing) remove(editing);
          setEditing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  items: {
    gap: 4,
  },
  heading: {
    marginBottom: 4,
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.text,
  },
  // Rows sit on the card's white, which also covers a row's Remove until it slides.
  card: {
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 64,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 12,
    backgroundColor: colors.surface,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  value: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  swipeRemove: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: colors.danger,
  },
  swipeRemoveText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  add: {
    alignSelf: 'flex-start',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.primaryPressed,
  },
});
