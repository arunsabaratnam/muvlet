import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { MealThumb } from '../home/meal-row';
import type { Nutrients } from '../log/types';
import { useShowCalories } from '../settings-store';
import { TEXT_GROWTH } from '../styles';

import { PlusIcon } from './plus-icon';

type FoodRowProps = {
  name: string;
  /** "1 banana", "1 bar". */
  amountLabel: string;
  /** The nutrients of that amount. */
  nutrients: Nutrients;
  last: boolean;
  busy: boolean;
  /** A saved food's or meal's own photo, shown instead of the plate. */
  photo?: string | null;
  onOpen: () => void;
  onAdd: () => void;
};

/** A food in Search: its usual amount, calories (not in Just meals) and protein, and "+" to log it. */
export function FoodRow({ name, amountLabel, nutrients, last, busy, photo = null, onOpen, onAdd }: FoodRowProps) {
  const showCalories = useShowCalories();
  const protein = `${Math.round(nutrients.protein)} g protein`;
  const amount = showCalories ? `${withCommas(Math.round(nutrients.calories))} kcal · ${protein}` : protein;

  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <MealThumb uri={photo} size={50} />
        <View style={styles.middle}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.meta}>
            {`${amountLabel} · ${amount}`}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${name}`}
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
