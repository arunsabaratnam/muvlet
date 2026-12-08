import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import type { Settings } from '../settings';
import { useNutritionSettings } from '../settings-store';
import { food, TEXT_GROWTH } from '../styles';

/** "2,300 kcal · 140 g protein a day" and "265 g carbs · 75 g fat"; protein only in Just meals. */
function targetLines({ targets, showCalories }: Settings): string[] {
  if (!targets) return [];
  const protein = targets.protein === null ? null : `${targets.protein} g protein`;
  if (!showCalories || targets.calories === null) return protein ? [`${protein} a day`] : [];
  const first = [`${withCommas(targets.calories)} kcal`, protein].filter(Boolean).join(' · ');
  const macros =
    targets.carbs === null || targets.fat === null ? [] : [`${targets.carbs} g carbs · ${targets.fat} g fat`];
  return [`${first} a day`, ...macros];
}

/** Past meals' "Your goal": the goal and what it aims at each day, with Edit. */
export function GoalCard() {
  const { settings } = useNutritionSettings();
  const [first, ...rest] = targetLines(settings);
  return (
    <View style={[food.card, styles.card]}>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.label}>
          Your goal
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.goal}>
          {settings.goal ?? 'No goal picked'}
        </Text>
        {/* Without targets, Past meals shows the way to add details under this card. */}
        {first ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.targets}>
            {first}
          </Text>
        ) : null}
        {rest.map((line) => (
          <Text key={line} maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
            {line}
          </Text>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Edit goal"
        onPress={() => router.push('/food/goal')}
        style={styles.edit}>
        <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.editText}>
          Edit
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 18,
    paddingLeft: 20,
    paddingRight: 12,
  },
  text: {
    flexShrink: 1,
    gap: 4,
  },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  goal: {
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
  },
  targets: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.text,
  },
  edit: {
    minHeight: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  editText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
});
