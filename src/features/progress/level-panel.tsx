import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, levelColors } from '@/constants/theme';
import { withCommas } from '@/features/onboarding/plan';

import { Barbell } from './barbell';
import { card } from './card-style';
import { levelFor } from './levels';

type LevelPanelProps = {
  points: number;
  /** Weeks kept so far, which levels 9 to 12 also wait for. */
  keptWeeks: number;
};

/**
 * Your level, your barbell and your XP on a bar to the next level. It states facts only: how
 * much XP you have, the next level's total, and what a level still waiting on kept weeks needs.
 */
export function LevelPanel({ points, keptWeeks }: LevelPanelProps) {
  const level = levelFor(points, keptWeeks);
  const xp = withCommas(points);
  const goal = level.to !== undefined && points < level.to ? withCommas(level.to) : null;
  const share = level.to ? Math.min(1, (points - level.from) / (level.to - level.from)) : 1;
  // Past the next level's XP, but its kept weeks aren't in yet.
  const waiting =
    level.weeksToGo && level.to !== undefined && points >= level.to
      ? { next: level.number + 1, needs: level.weeksToGo + keptWeeks }
      : null;

  const label =
    `Level ${level.number}, ${level.name}, ${xp} XP${goal ? ` of ${goal}` : ''}.` +
    (waiting
      ? ` Level ${waiting.next} needs ${waiting.needs} kept weeks, ${keptWeeks} so far.`
      : '');

  return (
    <View style={card.panel} accessible accessibilityLabel={label}>
      <View style={styles.levelTop}>
        <View style={styles.badge}>
          <Text style={styles.badgeNumber}>{level.number}</Text>
        </View>
        <Text style={styles.levelName}>{level.name}</Text>
      </View>
      <Barbell level={level.number} />
      <View style={styles.xp}>
        <View style={styles.xpRow}>
          <View style={styles.xpCount}>
            <Text style={styles.xpNumber}>{xp}</Text>
            <Text style={styles.xpUnit}>XP</Text>
          </View>
          {goal ? <Text style={card.muted}>{`of ${goal}`}</Text> : null}
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${share * 100}%`, minWidth: share > 0 ? 14 : 0 }]}>
            <View style={styles.shine} />
          </View>
        </View>
        {waiting ? (
          <Text style={card.muted}>
            {`Level ${waiting.next} needs ${waiting.needs} kept weeks · ${keptWeeks} so far`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  levelTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: levelColors.fill,
  },
  badgeNumber: {
    fontFamily: fonts.headingHeavy,
    fontSize: 21,
    color: colors.onPrimary,
  },
  levelName: {
    flex: 1,
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.text,
  },
  xp: {
    gap: 8,
  },
  xpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  xpCount: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  xpNumber: {
    fontFamily: fonts.headingHeavy,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  xpUnit: {
    fontFamily: fonts.bodyExtraBold,
    fontSize: 15,
    color: levelColors.shade,
  },
  track: {
    height: 14,
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: levelColors.track,
  },
  fill: {
    height: '100%',
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: levelColors.fill,
  },
  // The same shine as the plates, along the top of the fill.
  shine: {
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
});
