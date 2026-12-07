import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { badgeColors, fonts } from '@/constants/theme';

import type { Metal } from './plates';

type PlateBadgeProps = {
  /** Stamped above the hole, e.g. "25". */
  mark: string;
  /** Stamped below the hole, e.g. "WORKOUTS". */
  unit: string;
  metal: Metal;
  earned: boolean;
  size?: number;
  /** The darker ledge under the plate. Off when the plate is spinning as a coin. */
  ledge?: boolean;
};

// Drawn on an 84 × 84 grid and scaled to `size`.
const GRID = 84;

/**
 * A badge as a weight plate seen face on: a raised rim, two grip slots, a collar round the
 * hole, and the number stamped above the hole with its unit below, like "45 LB". The number is
 * real text over the drawing, since SVG text ignores the app's font weights on Android. The
 * cell around it says what the badge is, so the plate itself is hidden from screen readers.
 */
export function PlateBadge({
  mark,
  unit,
  metal,
  earned,
  size = GRID,
  ledge = true,
}: PlateBadgeProps) {
  const look = earned ? badgeColors[metal] : badgeColors.locked;
  const hole = earned ? badgeColors.hole : badgeColors.locked.hole;
  const holeEdge = earned ? badgeColors.holeEdge : badgeColors.locked.edge;
  const k = size / GRID;
  const markSize = (mark.length > 2 ? 14 : 17) * k;
  // Units of eight letters or more ("WORKOUTS") would touch the rim at full size.
  const longUnit = unit.length >= 8;
  const unitSize = (longUnit ? 6.8 : 7.5) * k;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}>
        {ledge ? <Circle cx={42} cy={44.5} r={38} fill={look.shade} /> : null}
        {earned ? (
          <Circle cx={42} cy={41.5} r={38} fill={look.face} />
        ) : (
          <Circle
            cx={42}
            cy={41.5}
            r={37}
            fill={look.face}
            stroke={badgeColors.locked.edge}
            strokeWidth={2}
          />
        )}
        <Circle cx={42} cy={41.5} r={33.5} fill="none" stroke={look.rim} strokeWidth={3} />
        {earned ? (
          <Path
            d="M15 25 A31 31 0 0 1 69 25"
            fill="none"
            stroke={badgeColors.shine}
            strokeWidth={2}
            strokeLinecap="round"
          />
        ) : null}
        {[11, 66].map((x) => (
          <Rect
            key={x}
            x={x}
            y={33.5}
            width={7}
            height={16}
            rx={3.5}
            fill={hole}
            stroke={holeEdge}
            strokeWidth={1.5}
          />
        ))}
        <Circle cx={42} cy={41.5} r={11} fill="none" stroke={look.rim} strokeWidth={4} />
        <Circle cx={42} cy={41.5} r={6.5} fill={hole} stroke={holeEdge} strokeWidth={1.5} />
      </Svg>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.mark,
          {
            top: 22 * k - markSize * 0.6,
            fontSize: markSize,
            lineHeight: markSize * 1.2,
            color: look.ink,
          },
        ]}>
        {mark}
      </Text>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.unit,
          {
            top: 62 * k - unitSize * 0.6,
            fontSize: unitSize,
            lineHeight: unitSize * 1.2,
            letterSpacing: (longUnit ? 0.5 : 0.8) * k,
            color: look.ink,
          },
        ]}>
        {unit}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.headingHeavy,
  },
  unit: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.bodyExtraBold,
  },
});
