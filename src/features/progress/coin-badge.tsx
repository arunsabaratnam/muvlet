import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type EasingFunction,
  type EasingFunctionFactory,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { badgeColors, coachColors, colors, levelColors } from '@/constants/theme';

import type { Badge } from './badges';
import { coinFrame, timingSteps } from './coin';
import { PlateBadge } from './plate-badge';

/*
 * The coin pop: the grey plate crouches, hops, spins two and a half turns so you see its edge,
 * comes round in its metal, and lands with a squash and a little bounce. A sparkle pings at the
 * top of the hop and stars burst out as it lands. Every timing lives in HOP below.
 */

type Ease = EasingFunction | EasingFunctionFactory;

const bezier = Easing.bezier;
const CROUCH = bezier(0.4, 0, 0.6, 1);
const UP = bezier(0.2, 0.75, 0.35, 1);
const DOWN = bezier(0.6, 0, 0.85, 0.4);
const SQUASH = bezier(0.2, 0.7, 0.4, 1);
const SETTLE = Easing.inOut(Easing.quad);

/** Everything starts this long after the screen opens. */
const START = 300;

const HOP = {
  // Keyframes in ms after START, and the value at each.
  times: [0, 104, 520, 936, 1014, 1118, 1209, 1300],
  rise: [0, 5, -120, 0, 3, -14, 0, 0],
  scaleX: [1, 1.08, 0.97, 1, 1.1, 0.98, 1.03, 1],
  scaleY: [1, 0.9, 1.03, 1, 0.88, 1.02, 0.97, 1],
  // How each step between keyframes moves: crouch, up, down, land, squash, bounce, settle.
  easings: [
    CROUCH,
    UP,
    DOWN,
    bezier(0.3, 0, 0.6, 1),
    SQUASH,
    bezier(0.6, 0, 0.8, 0.5),
    SETTLE,
  ] as Ease[],
  // The shadow shrinks as the coin rises and spreads as it lands, on the same curves.
  shadow: {
    times: [0, 104, 520, 936, 1118, 1300],
    scale: [1, 1, 0.45, 1.12, 0.85, 1],
    opacity: [1, 1, 0.35, 1, 1, 1],
    easings: [CROUCH, UP, DOWN, SQUASH, SETTLE] as Ease[],
  },
  // Two and a half turns, so it lands showing its earned back.
  spin: { from: 104, to: 936, turns: 900, easing: bezier(0.25, 0.6, 0.45, 1) },
  pingAt: 740 - START,
  landAt: 1236 - START,
};

/** One value stepping through its keyframes, after START. */
function track(values: number[], times: number[], easings?: Ease[]) {
  const steps = timingSteps(values, times, easings).map(({ value, config }) =>
    withTiming(value, config),
  );
  return withDelay(START, withSequence(...steps));
}

// Stars fly out from the centre on landing. They end over the halo, which is gold for a gold
// badge, so none of them are gold.
const BURST = [
  { dx: -92, dy: -70, color: levelColors.fill },
  { dx: -30, dy: -112, color: colors.primary },
  { dx: 48, dy: -104, color: coachColors.sage.ink },
  { dx: 100, dy: -46, color: levelColors.fill },
  { dx: 96, dy: 40, color: colors.primary },
  { dx: -100, dy: 30, color: coachColors.sage.ink },
];

const BURST_EASE = bezier(0.22, 1, 0.36, 1);

type SparkProps = {
  /** When it starts, in ms after the screen opens. */
  delay: number;
  duration: number;
  /** Opacity, scale, rotation and offset over the spark's life, at `at`. */
  at: number[];
  opacity: number[];
  scale: number[];
  rotate: number[];
  dx?: number[];
  dy?: number[];
  size: number;
  color: string;
  style: { left: number; top: number };
  testID: string;
};

/**
 * A star that pops in and fades away. It runs on a shared value rather than an entering
 * animation, so it stays hidden once it's done instead of jumping back into view.
 */
function Spark({
  delay,
  duration,
  at,
  opacity,
  scale,
  rotate,
  dx,
  dy,
  size,
  color,
  style,
  testID,
}: SparkProps) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withDelay(delay, withTiming(1, { duration, easing: BURST_EASE })));
  }, [progress, delay, duration]);

  const sparkStyle = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: interpolate(t, at, opacity),
      transform: [
        { translateX: dx ? interpolate(t, at, dx) : 0 },
        { translateY: dy ? interpolate(t, at, dy) : 0 },
        { scale: interpolate(t, at, scale) },
        { rotate: `${interpolate(t, at, rotate)}deg` },
      ],
    };
  });

  return (
    <Animated.View testID={testID} style={[styles.star, style, sparkStyle]}>
      <Star size={size} color={color} />
    </Animated.View>
  );
}

function Star({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0L14.6 9.4 24 12 14.6 14.6 12 24 9.4 14.6 0 12 9.4 9.4Z" fill={color} />
    </Svg>
  );
}

type CoinBadgeProps = {
  badge: Badge;
  /** The plate's box; the plate itself is 76/84 of it. */
  size?: number;
};

/** The badge as a thick coin that hops, spins from grey to its metal, and lands. */
export function CoinBadge({ badge, size = 168 }: CoinBadgeProps) {
  const reduceMotion = useReducedMotion();
  const diameter = (size * 76) / 84;
  const plateTop = (size * 3.5) / 84;
  // 12 thick at the full 168 size.
  const thickness = (12 * size) / 168;
  const edge = badgeColors[badge.metal].shade;

  const rise = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const angle = useSharedValue(reduceMotion ? HOP.spin.turns : 0);
  const shadowScale = useSharedValue(1);
  const shadowOpacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    rise.set(track(HOP.rise, HOP.times, HOP.easings));
    scaleX.set(track(HOP.scaleX, HOP.times, HOP.easings));
    scaleY.set(track(HOP.scaleY, HOP.times, HOP.easings));
    shadowScale.set(track(HOP.shadow.scale, HOP.shadow.times, HOP.shadow.easings));
    shadowOpacity.set(track(HOP.shadow.opacity, HOP.shadow.times, HOP.shadow.easings));
    angle.set(
      withDelay(
        START + HOP.spin.from,
        withTiming(HOP.spin.turns, {
          duration: HOP.spin.to - HOP.spin.from,
          easing: HOP.spin.easing,
        }),
      ),
    );
  }, [reduceMotion, rise, scaleX, scaleY, shadowScale, shadowOpacity, angle]);

  const hopStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: rise.value }, { scaleX: scaleX.value }, { scaleY: scaleY.value }],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: shadowOpacity.value,
    transform: [{ scale: shadowScale.value }],
  }));
  // The far side of the coin and the band between the two faces make its edge.
  const backDiscStyle = useAnimatedStyle(() => {
    const frame = coinFrame(angle.value, thickness);
    return {
      transform: [
        { translateX: (frame.side * frame.depth) / 2 },
        { scaleX: Math.max(frame.faceScale, 0.001) },
      ],
    };
  });
  const bandStyle = useAnimatedStyle(() => {
    const frame = coinFrame(angle.value, thickness);
    return { transform: [{ scaleX: Math.max(frame.depth / thickness, 0.001) }] };
  });
  const lockedStyle = useAnimatedStyle(() => {
    const frame = coinFrame(angle.value, thickness);
    return {
      opacity: frame.back ? 0 : 1,
      transform: [
        { translateX: (-frame.side * frame.depth) / 2 },
        { scaleX: Math.max(frame.faceScale, 0.001) },
      ],
    };
  });
  const earnedStyle = useAnimatedStyle(() => {
    const frame = coinFrame(angle.value, thickness);
    return {
      opacity: frame.back ? 1 : 0,
      transform: [
        { translateX: (-frame.side * frame.depth) / 2 },
        { scaleX: Math.max(frame.faceScale, 0.001) },
      ],
    };
  });

  const disc = {
    left: (size - diameter) / 2,
    top: plateTop,
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
  };

  return (
    <View style={{ width: size, height: size + 24 }}>
      <Animated.View style={[styles.shadow, { left: size / 2 - 50, top: size + 4 }, shadowStyle]} />
      <Animated.View style={[styles.box, { width: size, height: size }, hopStyle]}>
        <Animated.View style={[styles.layer, disc, { backgroundColor: edge }, backDiscStyle]} />
        <Animated.View
          style={[
            styles.layer,
            {
              left: size / 2 - thickness / 2,
              top: plateTop,
              width: thickness,
              height: diameter,
              backgroundColor: edge,
            },
            bandStyle,
          ]}
        />
        <Animated.View style={[styles.layer, lockedStyle]}>
          <PlateBadge {...plateOf(badge)} earned={false} size={size} ledge={false} />
        </Animated.View>
        <Animated.View style={[styles.layer, earnedStyle]}>
          <PlateBadge {...plateOf(badge)} earned size={size} ledge={false} />
        </Animated.View>
      </Animated.View>
      {reduceMotion ? null : (
        <>
          <Spark
            testID="coin-ping"
            delay={START + HOP.pingAt}
            duration={380}
            at={[0, 0.4, 1]}
            opacity={[0, 1, 0]}
            scale={[0, 1.2, 0]}
            rotate={[0, 45, 90]}
            size={22}
            color={badgeColors.gold.face}
            style={{ left: size - 20, top: -112 }}
          />
          {BURST.map((star, index) => (
            <Spark
              key={index}
              testID="coin-star"
              delay={START + HOP.landAt + index * 18}
              duration={640}
              at={[0, 0.15, 0.7, 1]}
              opacity={[0, 1, 1, 0]}
              scale={[0.2, 0.5, 1, 0.6]}
              rotate={[0, 15, 80, 120]}
              dx={[0, star.dx * 0.2, star.dx, star.dx]}
              dy={[0, star.dy * 0.2, star.dy, star.dy + 10]}
              size={16}
              color={star.color}
              style={{ left: size / 2 - 8, top: size / 2 - 8 }}
            />
          ))}
        </>
      )}
    </View>
  );
}

function plateOf(badge: Badge) {
  return { mark: badge.mark, unit: badge.unit, metal: badge.metal };
}

const styles = StyleSheet.create({
  shadow: {
    position: 'absolute',
    width: 100,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(30, 42, 58, 0.14)',
  },
  box: {
    position: 'absolute',
    left: 0,
    top: 0,
    // Squash and stretch from where the coin meets the floor.
    transformOrigin: '50% 95%',
  },
  layer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  star: {
    position: 'absolute',
  },
});
