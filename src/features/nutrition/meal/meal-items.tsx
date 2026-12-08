import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { colors, fonts } from '@/constants/theme';

import { PlusIcon } from '../add/plus-icon';
import { Kcal } from '../kcal';
import { itemNutrients } from '../log/totals';
import type { LogItem } from '../log/types';
import { TEXT_GROWTH } from '../styles';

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

/** "In this meal": each food with its amount (tap to change or remove), and "Add item". */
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
      {items.map((item) => {
        // Foods with a weight change by grams; anything else can only be removed.
        const weighed = item.grams !== null && item.per100g !== null;
        const row = (
          <View key={item.id} style={[styles.item, swipeToRemove && styles.swipeRow]}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name}>
              {item.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={weighed ? `${item.name} amount, ${item.grams} grams` : `Edit ${item.name}`}
              // VoiceOver's actions rotor offers Remove too.
              accessibilityActions={[{ name: 'remove', label: 'Remove' }]}
              onAccessibilityAction={(event) => event.nativeEvent.actionName === 'remove' && remove(item)}
              onPress={() => setEditing(item)}
              style={styles.amount}>
              <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.amountText}>
                {weighed ? `${Math.round(item.grams!)} g` : 'Edit'}
              </Text>
            </Pressable>
            <Kcal value={item.nutrients.calories} style={styles.kcal} />
          </View>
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
  // A swiping row covers its Remove until it slides.
  swipeRow: {
    backgroundColor: colors.background,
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
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  name: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  amount: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  amountText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.text,
  },
  kcal: {
    width: 72,
    textAlign: 'right',
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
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
