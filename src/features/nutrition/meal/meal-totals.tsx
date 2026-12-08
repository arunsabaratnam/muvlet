import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { Kcal } from '../kcal';
import type { Nutrients } from '../log/types';
import { food, nutrientColors, TEXT_GROWTH } from '../styles';

/** A meal's calories (unless Just meals) and its protein, carbs and fat; `label` says for what. */
export function MealTotals({ totals, label }: { totals: Nutrients; label?: string }) {
  return (
    <View style={[food.card, styles.totals]}>
      <View>
        {label ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>
            {label}
          </Text>
        ) : null}
        <Kcal value={totals.calories} style={styles.totalKcal} />
      </View>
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
              {`${Math.round(totals[key])} g`}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  totals: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  totalKcal: {
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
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
});
