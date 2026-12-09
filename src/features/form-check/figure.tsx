import { useEffect, useMemo } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';

import { colors } from '@/constants/theme';

import type { FigureJoint, Pose } from './moves/types';
import type { Joint, PoseFrame } from './tracking';

type XY = [number, number];
type Ref = { j: FigureJoint | 'midHip'; dx?: number; dy?: number };
type Seg = { key: string; a: Ref; b: Ref; heavy?: boolean };

const BONES: [FigureJoint, FigureJoint][] = [
  ['neck', 'shoulderL'],
  ['neck', 'shoulderR'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['ankleL', 'toeL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
  ['ankleR', 'toeR'],
];
const HEAD_RADIUS = 0.06;
const BAR = 0.05;
const CAP = 0.035;

/** Resolve a joint (or the hip midpoint) in a joint map. */
function at(joints: Pose['joints'], j: FigureJoint | 'midHip'): XY | undefined {
  'worklet';
  if (j !== 'midHip') return joints[j];
  const l = joints.hipL;
  const r = joints.hipR;
  if (l && r) return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
  return l ?? r;
}

/** Every segment the figure can draw, given the joints present across poses. */
function segmentsFor(poses: Pose[]): Seg[] {
  const has = (j: FigureJoint | 'midHip') => poses.some((p) => at(p.joints, j));
  const segs: Seg[] = [];
  for (const [a, b] of BONES) if (has(a) && has(b)) segs.push({ key: `${a}-${b}`, a: { j: a }, b: { j: b } });
  if (has('neck') && has('midHip')) segs.push({ key: 'spine', a: { j: 'neck' }, b: { j: 'midHip' } });
  if (poses.some((p) => p.load === 'dumbbell')) {
    for (const w of ['wristL', 'wristR'] as const) {
      if (!has(w)) continue;
      segs.push({ key: `${w}-bar`, a: { j: w, dx: -BAR }, b: { j: w, dx: BAR } });
      segs.push({ key: `${w}-capA`, a: { j: w, dx: -BAR, dy: -CAP }, b: { j: w, dx: -BAR, dy: CAP }, heavy: true });
      segs.push({ key: `${w}-capB`, a: { j: w, dx: BAR, dy: -CAP }, b: { j: w, dx: BAR, dy: CAP }, heavy: true });
    }
  }
  return segs;
}

function line(joints: Pose['joints'], seg: Seg, size: number) {
  'worklet';
  const a = at(joints, seg.a.j);
  const b = at(joints, seg.b.j);
  if (!a || !b) return { x1: 0, y1: 0, x2: 0, y2: 0, opacity: 0 };
  return {
    x1: (a[0] + (seg.a.dx ?? 0)) * size,
    y1: (a[1] + (seg.a.dy ?? 0)) * size,
    x2: (b[0] + (seg.b.dx ?? 0)) * size,
    y2: (b[1] + (seg.b.dy ?? 0)) * size,
    opacity: 1,
  };
}

function Prop({ pose, size }: { pose: Pose; size: number }) {
  if (!pose.prop) return null;
  const ys = Object.values(pose.joints).map((p) => p![1]);
  const low = ys.length ? Math.max(...ys) : 0.9;
  const hip = at(pose.joints, 'midHip') ?? [0.5, 0.5];
  const sw = Math.max(2, size * 0.03);
  const p = { stroke: colors.textFaint, strokeWidth: sw, strokeLinecap: 'round' as const };
  const L = (k: string, x1: number, y1: number, x2: number, y2: number) => (
    <Line key={k} x1={x1 * size} y1={y1 * size} x2={x2 * size} y2={y2 * size} {...p} />
  );
  switch (pose.prop) {
    case 'floor':
      return <>{L('f', 0.05, Math.min(0.98, low + 0.03), 0.95, Math.min(0.98, low + 0.03))}</>;
    case 'bench': {
      const y = hip[1] + 0.05;
      return <>{[L('b', 0.15, y, 0.85, y), L('l1', 0.25, y, 0.25, y + 0.12), L('l2', 0.75, y, 0.75, y + 0.12)]}</>;
    }
    case 'cable': {
      const w = pose.joints.wristR ?? pose.joints.wristL ?? [0.5, 0.5];
      return <>{L('c', 1, 0, w[0], w[1])}</>;
    }
    case 'table': {
      const y = Math.min(0.9, low + 0.03);
      return <>{[L('t', 0.1, y, 0.9, y), L('leg', 0.8, y, 0.8, Math.min(0.99, y + 0.09))]}</>;
    }
  }
}

type Look = { color: string; strokeWidth: number; ghost?: boolean };
const dash = (sw: number) => [sw * 1.6, sw * 1.6].join(' ');

export function Figure({
  pose,
  size,
  color,
  strokeWidth,
  highlight,
  ghost,
  accessibilityLabel,
}: {
  pose: Pose;
  size: number;
  color: string;
  strokeWidth?: number;
  highlight?: { joint: FigureJoint; color: string };
  ghost?: boolean;
  accessibilityLabel?: string;
}) {
  const sw = strokeWidth ?? Math.max(2, size * 0.045);
  const segs = segmentsFor([pose]);
  const head = pose.joints.head;
  const hl = highlight ? pose.joints[highlight.joint] : undefined;
  return (
    <Svg
      width={size}
      height={size}
      accessible={!!accessibilityLabel}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
    >
      <Prop pose={pose} size={size} />
      {segs.map((s) => {
        const l = line(pose.joints, s, size);
        return (
          <Line
            key={s.key}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            {...strokeProps({ color, strokeWidth: s.heavy ? sw * 1.4 : sw, ghost })}
          />
        );
      })}
      {head ? (
        <Circle cx={head[0] * size} cy={head[1] * size} r={HEAD_RADIUS * size} fill="none" {...strokeProps({ color, strokeWidth: sw, ghost })} />
      ) : null}
      {hl && highlight ? (
        <Circle cx={hl[0] * size} cy={hl[1] * size} r={sw * 2.2} fill={highlight.color} stroke={color} strokeWidth={sw * 0.5} />
      ) : null}
    </Svg>
  );
}

function strokeProps({ color, strokeWidth, ghost }: Look) {
  return {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...(ghost ? { strokeDasharray: dash(strokeWidth), opacity: 0.6 } : null),
  };
}

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function lerpJoints(from: Pose['joints'], to: Pose['joints'], f: number): Pose['joints'] {
  'worklet';
  const out: Pose['joints'] = {};
  for (const k in from) {
    const a = from[k as FigureJoint]!;
    const b = to[k as FigureJoint] ?? a;
    out[k as FigureJoint] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  return out;
}

function AnimatedSeg({ seg, poses, starts, progress, size, look }: {
  seg: Seg;
  poses: Pose[];
  starts: number[];
  progress: { value: number };
  size: number;
  look: Look;
}) {
  const props = useAnimatedProps(() => {
    const t = progress.value;
    let i = 0;
    while (i < starts.length - 2 && t >= starts[i + 1]) i++;
    const f = Math.min(1, Math.max(0, (t - starts[i]) / (starts[i + 1] - starts[i])));
    const { x1, y1, x2, y2, opacity } = line(lerpJoints(poses[i].joints, poses[(i + 1) % poses.length].joints, f), seg, size);
    return { x1, y1, x2, y2, opacity };
  });
  return <AnimatedLine animatedProps={props} {...strokeProps(look)} />;
}

function AnimatedFigure({ poses, tempo, size, color, accessibilityLabel }: {
  poses: Pose[];
  tempo: { seconds: number }[];
  size: number;
  color: string;
  accessibilityLabel: string;
}) {
  const sw = Math.max(2, size * 0.045);
  const segs = useMemo(() => segmentsFor(poses), [poses]);
  const durations = poses.map((_, i) => Math.max(0.1, tempo[i]?.seconds ?? 1));
  const starts = [0];
  for (const d of durations) starts.push(starts[starts.length - 1] + d);
  const total = starts[starts.length - 1];
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = 0;
    progress.value = withRepeat(withTiming(total, { duration: total * 1000, easing: Easing.linear }), -1, false);
    return () => {
      progress.value = 0;
    };
  }, [progress, total]);
  const headProps = useAnimatedProps(() => {
    const t = progress.value;
    let i = 0;
    while (i < starts.length - 2 && t >= starts[i + 1]) i++;
    const f = Math.min(1, Math.max(0, (t - starts[i]) / (starts[i + 1] - starts[i])));
    const h = lerpJoints(poses[i].joints, poses[(i + 1) % poses.length].joints, f).head;
    return { cx: (h?.[0] ?? 0) * size, cy: (h?.[1] ?? 0) * size };
  });
  return (
    <Svg width={size} height={size} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Prop pose={poses[0]} size={size} />
      {segs.map((s) => (
        <AnimatedSeg
          key={s.key}
          seg={s}
          poses={poses}
          starts={starts}
          progress={progress}
          size={size}
          look={{ color, strokeWidth: s.heavy ? sw * 1.4 : sw }}
        />
      ))}
      {poses[0].joints.head ? (
        <AnimatedCircle animatedProps={headProps} r={HEAD_RADIUS * size} fill="none" {...strokeProps({ color, strokeWidth: sw })} />
      ) : null}
    </Svg>
  );
}

/** Loops through `poses`, each segment lasting the matching tempo entry. Still on poses[0] when paused or reduced motion. */
export function DemoFigure(props: {
  poses: Pose[];
  tempo: { seconds: number }[];
  size: number;
  color: string;
  playing: boolean;
  accessibilityLabel: string;
}) {
  const reduced = useReducedMotion();
  const { poses, playing, ...rest } = props;
  if (!playing || reduced || poses.length < 2) {
    return <Figure pose={poses[0]} size={props.size} color={props.color} accessibilityLabel={props.accessibilityLabel} />;
  }
  return <AnimatedFigure poses={poses} {...rest} />;
}

const FRAME_TO_FIGURE: Record<Joint, FigureJoint> = {
  leftShoulder: 'shoulderL',
  rightShoulder: 'shoulderR',
  leftElbow: 'elbowL',
  rightElbow: 'elbowR',
  leftWrist: 'wristL',
  rightWrist: 'wristR',
  leftHip: 'hipL',
  rightHip: 'hipR',
  leftKnee: 'kneeL',
  rightKnee: 'kneeR',
  leftAnkle: 'ankleL',
  rightAnkle: 'ankleR',
};

/** The live outline: confident joints only, x mirrored so it moves like a mirror. `view` is kept for callers; both views map the same. */
export function poseFromFrame(frame: PoseFrame, _view: 'side' | 'front'): Pose {
  const joints: Pose['joints'] = {};
  for (const [name, p] of Object.entries(frame.joints) as [Joint, { x: number; y: number; confidence: number }][]) {
    if (!p || p.confidence < 0.5) continue;
    joints[FRAME_TO_FIGURE[name]] = [1 - p.x, p.y];
  }
  const l = joints.shoulderL;
  const r = joints.shoulderR;
  if (l && r) {
    const neck: XY = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
    joints.neck = neck;
    joints.head = [neck[0], neck[1] - 0.6 * Math.abs(l[0] - r[0])];
  } else if (l ?? r) {
    const s = (l ?? r)!;
    joints.neck = s;
    joints.head = [s[0], s[1] - 0.08];
  }
  return { joints };
}
