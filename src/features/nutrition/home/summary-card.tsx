import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { addDays } from '../log/dates';
import { useAverageCalories } from '../log/store';
import { dayTotals, left } from '../log/totals';
import type { LogEntry, Nutrients } from '../log/types';
import type { Targets } from '../settings';
import { useNutritionSettings } from '../settings-store';
import { food, nutrientColors, TEXT_GROWTH } from '../styles';

import { Ring } from './ring';

type Totals = ReturnType<typeof dayTotals>;
const round = Math.round;

/** "52 g left" or "48 g over". */
function gramsLeft(value: number) {
  return value < 0 ? `${round(-value)} g over` : `${round(value)} g left`;
}

function kcalLeft(value: number) {
  return value < 0 ? `${withCommas(round(-value))} over` : `${withCommas(round(value))} left`;
}

type Column = { label: string; value: string; share: number | null; color: string };

/** Three small figures under the big one, each with a bar of how much of its target is eaten. */
function Columns({ columns }: { columns: Column[] }) {
  return (
    <View style={styles.columns}>
      {columns.map((column) => (
        <View key={column.label} style={styles.column}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.columnLabel}>
            {column.label}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.columnValue}>
            {column.value}
          </Text>
          {column.share === null ? null : (
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { width: `${Math.min(column.share, 1) * 100}%`, backgroundColor: column.color },
                ]}
              />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function share(eaten: number, target: number | null) {
  return target ? eaten / target : null;
}

function Big({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={styles.bigRow}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.big}>
        {value}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.unit}>
        {unit}
      </Text>
    </View>
  );
}

function ProteinCard({ targets, totals }: { targets: Targets; totals: Totals }) {
  const remaining = left(targets, totals);
  const target = targets.protein ?? 0;
  const over = (remaining.protein ?? 0) < 0;
  return (
    <View style={[food.card, styles.card]}>
      <View style={styles.top}>
        <View style={styles.topText}>
          <Big
            value={`${round(Math.abs(remaining.protein ?? 0))} g`}
            unit={over ? 'protein over' : 'protein left'}
          />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>{`${round(totals.protein)} eaten of ${target} g`}</Text>
        </View>
        <Ring
          share={target ? totals.protein / target : 0}
          color={nutrientColors.protein}
          label={`${round((totals.protein / (target || 1)) * 100)}% of today's protein eaten`}
        />
      </View>
      <View style={styles.rule} />
      <Columns
        columns={[
          {
            label: 'Calories',
            value: remaining.calories === null ? '–' : kcalLeft(remaining.calories),
            share: share(totals.calories, targets.calories),
            color: nutrientColors.calories,
          },
          macroColumn('Carbs', remaining.carbs, totals.carbs, targets.carbs, nutrientColors.carbs),
          macroColumn('Fat', remaining.fat, totals.fat, targets.fat, nutrientColors.fat),
        ]}
      />
    </View>
  );
}

function macroColumn(
  label: string,
  remaining: number | null,
  eaten: number,
  target: number | null,
  color: string,
): Column {
  return {
    label,
    value: remaining === null ? `${round(eaten)} g` : gramsLeft(remaining),
    share: share(eaten, target),
    color,
  };
}

function CaloriesCard({ day, targets, totals }: { day: string; targets: Targets; totals: Totals }) {
  const remaining = left(targets, totals);
  const target = targets.calories ?? 0;
  const over = (remaining.calories ?? 0) < 0;
  const weekAverage = useAverageCalories(addDays(day, -6), day);
  return (
    <View style={[food.card, styles.card]}>
      <View style={styles.top}>
        <View style={styles.topText}>
          <Big
            value={withCommas(round(Math.abs(remaining.calories ?? 0)))}
            unit={over ? 'kcal over' : 'kcal left'}
          />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={food.muted}>
            {`${withCommas(round(totals.calories))} eaten of ${withCommas(target)}`}
          </Text>
        </View>
        <Ring
          share={target ? totals.calories / target : 0}
          color={nutrientColors.calories}
          label={`${round((totals.calories / (target || 1)) * 100)}% of today's calories eaten`}
        />
      </View>
      <View style={styles.rule} />
      <Columns
        columns={[
          macroColumn('Protein', remaining.protein, totals.protein, targets.protein, nutrientColors.protein),
          macroColumn('Carbs', remaining.carbs, totals.carbs, targets.carbs, nutrientColors.carbs),
          macroColumn('Fat', remaining.fat, totals.fat, targets.fat, nutrientColors.fat),
        ]}
      />
      {over && weekAverage !== null ? (
        <>
          <View style={styles.rule} />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.week}>
            {`This week: ${withCommas(round(weekAverage))} a day, ${
              weekAverage <= target ? 'under' : 'over'
            } your ${withCommas(target)}`}
          </Text>
        </>
      ) : null}
    </View>
  );
}

function MealsCard({
  day,
  today,
  count,
  totals,
  canSeeCalories,
}: {
  day: string;
  today: string;
  count: number;
  totals: Totals;
  canSeeCalories: boolean;
}) {
  const [showCalories, setShowCalories] = useState(false);
  const servings = Math.min(totals.fruitVegServings, 5);
  const when = day === today ? ' today' : '';
  return (
    <View style={[food.card, styles.card]}>
      <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.mealsTitle}>{`${count} ${count === 1 ? 'meal' : 'meals'}${when}`}</Text>
      <View style={styles.tiles}>
        <View style={[styles.tile, styles.proteinTile]}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.tileBig}>{`${round(totals.protein)} g`}</Text>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.tileLabel, styles.proteinLabel]}>protein</Text>
        </View>
        <View style={[styles.tile, styles.vegTile]}>
          <View
            style={styles.dots}
            accessible
            accessibilityLabel={`${totals.fruitVegServings} of 5 fruit and veg`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[styles.dot, i < servings && styles.dotOn]} />
            ))}
          </View>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.tileLabel, styles.vegLabel]}>
            {`${totals.fruitVegServings} of 5 fruit & veg`}
          </Text>
        </View>
      </View>
      {canSeeCalories ? (
        showCalories ? (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.week}>{`${withCommas(round(totals.calories))} kcal${when}`}</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowCalories(true)}
            hitSlop={8}
            style={styles.link}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.linkText}>See calories</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}

function EatenCard({ totals }: { totals: Nutrients }) {
  return (
    <View style={[food.card, styles.card]}>
      <Big value={withCommas(round(totals.calories))} unit="kcal eaten" />
      <View style={styles.rule} />
      <Columns
        columns={[
          { label: 'Protein', value: `${round(totals.protein)} g`, share: null, color: nutrientColors.protein },
          { label: 'Carbs', value: `${round(totals.carbs)} g`, share: null, color: nutrientColors.carbs },
          { label: 'Fat', value: `${round(totals.fat)} g`, share: null, color: nutrientColors.fat },
        ]}
      />
    </View>
  );
}

/** The top of Food: what matters for this person's goal, worked out from the day's meals. */
export function SummaryCard({ day, today, entries }: { day: string; today: string; entries: LogEntry[] }) {
  const { settings } = useNutritionSettings();
  const totals = dayTotals(entries);
  if (settings.mode === 'meals') {
    return (
      <MealsCard
        day={day}
        today={today}
        count={entries.length}
        totals={totals}
        canSeeCalories={!settings.isMinor}
      />
    );
  }
  if (!settings.targets) return <EatenCard totals={totals} />;
  if (settings.mode === 'calories') {
    return <CaloriesCard day={day} targets={settings.targets} totals={totals} />;
  }
  return <ProteinCard targets={settings.targets} totals={totals} />;
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 18,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topText: {
    gap: 6,
    flexShrink: 1,
  },
  bigRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  big: {
    fontFamily: fonts.headingHeavy,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1,
    color: colors.text,
  },
  unit: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.textMuted,
  },
  rule: {
    height: 1,
    backgroundColor: colors.surfaceMuted,
  },
  columns: {
    flexDirection: 'row',
    gap: 16,
  },
  column: {
    flex: 1,
    gap: 6,
  },
  columnLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  columnValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  week: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.text,
  },
  mealsTitle: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: colors.text,
  },
  tiles: {
    flexDirection: 'row',
    gap: 12,
  },
  tile: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  proteinTile: {
    backgroundColor: '#FFF4EC',
  },
  vegTile: {
    backgroundColor: '#E8F6F0',
    justifyContent: 'space-between',
  },
  tileBig: {
    fontFamily: fonts.headingHeavy,
    fontSize: 28,
    lineHeight: 32,
    color: colors.text,
  },
  tileLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  proteinLabel: {
    color: '#8A3B08',
  },
  vegLabel: {
    color: '#0B6B56',
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 6,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#9FD9C5',
  },
  dotOn: {
    backgroundColor: nutrientColors.carbs,
    borderColor: nutrientColors.carbs,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginVertical: -8,
  },
  linkText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.primaryPressed,
  },
});
