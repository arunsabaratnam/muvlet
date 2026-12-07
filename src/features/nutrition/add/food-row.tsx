import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import type { FoodHit } from '../foods/types';
import { MealThumb } from '../home/meal-row';
import { itemNutrients } from '../log/totals';
import { useShowCalories } from '../settings-store';
import { TEXT_GROWTH } from '../styles';

import { PlusIcon } from './plus-icon';

type FoodRowProps = {
  hit: FoodHit;
  last: boolean;
  busy: boolean;
  onOpen: () => void;
  onAdd: () => void;
};

/** A food in Search: its usual amount and calories (protein in Just meals), and "+" to log it. */
export function FoodRow({ hit, last, busy, onOpen, onAdd }: FoodRowProps) {
  const showCalories = useShowCalories();
  const usual = itemNutrients(hit.per100g, hit.portion.grams);
  const amount = showCalories
    ? `${withCommas(Math.round(usual.calories))} kcal`
    : `${Math.round(usual.protein)} g protein`;

  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <MealThumb uri={null} size={50} />
        <View style={styles.middle}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name} numberOfLines={2}>
            {hit.name}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>
            {`${hit.portion.label} · ${amount}`}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${hit.name}`}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={onAdd}
        style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
        <PlusIcon />
      </Pressable>
    </View>
  );
}

export const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  open: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderRadius: 14,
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
  add: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
});

const styles = rowStyles;
