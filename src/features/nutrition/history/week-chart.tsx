import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { colors, fonts } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { nutrientColors, TEXT_GROWTH } from '../styles';

import { barShare, type Week } from './week';

const HEIGHT = 150;
const round = Math.round;

/** "2,180" for calories, "120 g" for protein. */
function amount(value: number, week: Week) {
  return week.metric === 'calories' ? withCommas(round(value)) : `${round(value)} g`;
}

/** What the chart says to VoiceOver: each day against the goal. */
export function chartLabel(week: Week) {
  const name = week.metric === 'calories' ? 'Calories' : 'Protein';
  const goal =
    week.target === null
      ? ''
      : ` against the ${week.metric === 'calories' ? `${withCommas(week.target)} kcal` : `${week.target} g`} goal`;
  const days = week.days.map((d) => {
    const label = d.isToday ? 'today' : d.label;
    if (d.value === null) return `${label} no foods logged`;
    return `${label} ${amount(d.value, week)}${d.isToday ? ' so far' : ''}`;
  });
  const hit = week.days.filter((d) => d.hit).map((d) => d.label);
  const hits = hit.length
    ? ` Protein hit on ${hit.length === 1 ? hit[0] : `${hit.slice(0, -1).join(', ')} and ${hit.at(-1)}`}.`
    : '';
  return `${name} each day${goal}: ${days.join(', ')}.${hits}`;
}

/** The last 7 days as bars against the daily target, with a protein dot under each day that hit it. */
export function WeekChart({ week }: { week: Week }) {
  const color = nutrientColors[week.metric];
  const line = week.target === null ? null : barShare(week.target, week) * HEIGHT;
  return (
    <View style={styles.wrap}>
      <View accessible accessibilityRole="image" accessibilityLabel={chartLabel(week)} style={styles.chart}>
        {line === null ? null : (
          <Svg width="100%" height={2} style={[styles.line, { bottom: line }]}>
            <Line x1="0" y1="1" x2="100%" y2="1" stroke={colors.disabledEdge} strokeWidth={2} strokeDasharray="6 5" />
          </Svg>
        )}
        <View style={styles.bars}>
          {week.days.map((d) => (
            <View key={d.day} style={styles.slot}>
              {d.value === null ? null : (
                <View
                  style={[
                    styles.bar,
                    { height: barShare(d.value, week) * HEIGHT, backgroundColor: color },
                    d.isToday && styles.today,
                  ]}
                />
              )}
            </View>
          ))}
        </View>
        {/* The target's figure goes over the bars, so a tall day can't hide it. */}
        {line === null ? null : (
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.target, { bottom: line + 4 }]}>
            {amount(week.target!, week)}
          </Text>
        )}
      </View>
      <View style={styles.labels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {week.days.map((d) => (
          <View key={d.day} style={styles.label}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={[styles.day, d.isToday && styles.dayToday]}>
              {d.label}
            </Text>
            <View style={[styles.dot, d.hit && styles.dotHit]} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  chart: {
    height: HEIGHT,
  },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  target: {
    position: 'absolute',
    right: 0,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: colors.surface,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.textMuted,
  },
  bars: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  slot: {
    flex: 1,
    alignItems: 'center',
  },
  bar: {
    width: 24,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  today: {
    opacity: 0.45,
  },
  labels: {
    flexDirection: 'row',
  },
  label: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  day: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  dayToday: {
    fontFamily: fonts.bodyBold,
    color: colors.text,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotHit: {
    backgroundColor: nutrientColors.protein,
  },
});
