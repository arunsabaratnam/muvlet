import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { colors, fonts } from '@/constants/theme';

import { Field } from '../add/field';
import { MAX_GRAMS, MAX_KCAL, parseNumber, within } from '../add/parse';
import type { Nutrients } from '../log/types';
import { useShowCalories } from '../settings-store';
import { TEXT_GROWTH } from '../styles';

type AmountSheetProps = {
  visible: boolean;
  name: string;
  /** Null for an item without a weight: then it can only be removed, or its numbers changed. */
  grams: number | null;
  onDone: (grams: number) => void;
  /** A quick add's numbers: given with `onNumbers`, the sheet changes them. */
  nutrients?: Nutrients;
  onNumbers?: (nutrients: Nutrients) => void;
  /** When given, the sheet offers "Remove from meal". */
  onRemove?: () => void;
  onClose: () => void;
};

/** Change how many grams of one food were eaten (or a quick add's numbers), or take it out of the meal. */
export function AmountSheet({
  visible,
  name,
  grams,
  onDone,
  nutrients,
  onNumbers,
  onRemove,
  onClose,
}: AmountSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.title}>
          {name}
        </Text>
      }>
      {/* Remounts with each opening, so it starts from the item's current amount. */}
      {visible && grams !== null ? <AmountForm grams={grams} onDone={onDone} /> : null}
      {visible && grams === null && nutrients && onNumbers ? (
        <NumbersForm nutrients={nutrients} onDone={onNumbers} />
      ) : null}
      {visible && onRemove ? (
        <Pressable accessibilityRole="button" onPress={onRemove} style={styles.remove}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.removeText}>
            Remove from meal
          </Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

function AmountForm({ grams, onDone }: { grams: number; onDone: (grams: number) => void }) {
  const [text, setText] = useState(String(grams));
  const value = parseNumber(text);
  const valid = value !== null && value > 0 && value <= 5000;
  return (
    <View style={styles.body}>
      <View style={styles.box}>
        <TextInput maxFontSizeMultiplier={TEXT_GROWTH}
          accessibilityLabel="Grams"
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          style={styles.input}
        />
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>g</Text>
      </View>
      <Button title="Done" disabled={!valid} onPress={() => valid && onDone(value)} />
    </View>
  );
}

const shown = (value: number) => String(Math.round(value * 10) / 10);

/** A quick add's calories (unless Just meals), protein, carbs and fat. Empty counts as 0. */
function NumbersForm({ nutrients, onDone }: { nutrients: Nutrients; onDone: (nutrients: Nutrients) => void }) {
  const showCalories = useShowCalories();
  const [text, setText] = useState({
    calories: shown(nutrients.calories),
    protein: shown(nutrients.protein),
    carbs: shown(nutrients.carbs),
    fat: shown(nutrients.fat),
  });
  // A box left as it was keeps its stored value exactly (12.34 stays 12.34, not 12.3).
  const read = (key: keyof Nutrients, max: number) => {
    const typed = text[key];
    if (typed === shown(nutrients[key])) return nutrients[key];
    return typed.trim() === '' ? 0 : within(parseNumber(typed), max);
  };
  const typed = {
    calories: read('calories', MAX_KCAL),
    protein: read('protein', MAX_GRAMS),
    carbs: read('carbs', MAX_GRAMS),
    fat: read('fat', MAX_GRAMS),
  };
  const valid = Object.values(typed).every((value) => value !== null);
  const field = (key: keyof Nutrients, label: string, unit: string, big = false) => (
    <Field
      label={label}
      value={text[key]}
      onChangeText={(value) => setText((was) => ({ ...was, [key]: value }))}
      unit={unit}
      numeric
      big={big}
      style={big ? undefined : styles.macro}
    />
  );
  return (
    <View style={styles.body}>
      {showCalories ? field('calories', 'Calories', 'kcal', true) : null}
      <View style={styles.macros}>
        {field('protein', 'Protein', 'g')}
        {showCalories ? (
          <>
            {field('carbs', 'Carbs', 'g')}
            {field('fat', 'Fat', 'g')}
          </>
        ) : null}
      </View>
      <Button
        title="Done"
        disabled={!valid}
        onPress={() =>
          valid &&
          // Just meals leaves the numbers it doesn't show as they were.
          onDone({
            calories: showCalories ? typed.calories! : nutrients.calories,
            protein: typed.protein!,
            carbs: showCalories ? typed.carbs! : nutrients.carbs,
            fat: showCalories ? typed.fat! : nutrients.fat,
          })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  body: {
    gap: 16,
    paddingTop: 8,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  input: {
    flex: 1,
    padding: 0,
    fontFamily: fonts.headingHeavy,
    fontSize: 36,
    color: colors.text,
  },
  macros: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  macro: {
    flexGrow: 1,
    flexBasis: 90,
  },
  remove: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  removeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.textMuted,
  },
  unit: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 18,
    color: colors.textMuted,
  },
});
