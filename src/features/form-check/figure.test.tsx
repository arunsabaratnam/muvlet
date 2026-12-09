import { render, type RenderResult } from '@testing-library/react-native';

import { DemoFigure, Figure, jointsAt, lerpJoints, poseFromFrame, propSegments } from './figure';
import { moveById } from './moves/profiles';
import type { Pose } from './moves/types';
import type { PoseFrame } from './tracking';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

type Node = NonNullable<ReturnType<RenderResult['toJSON']>> extends infer T ? (T extends unknown[] ? T[number] : T) : never;
/** react-native-svg renders to RNSVG* host nodes; collect them by type from the rendered tree. */
const all = (node: Node | Node[] | null, type: string): Node[] => {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((n) => all(n, type));
  const kids = (node.children ?? []).filter((c): c is Node => typeof c !== 'string');
  return [...(node.type === type ? [node] : []), ...kids.flatMap((c) => all(c, type))];
};
const lines = (r: RenderResult) => all(r.toJSON(), 'RNSVGLine');
const circles = (r: RenderResult) => all(r.toJSON(), 'RNSVGCircle');

const pt = (x: number, y: number, confidence = 0.9) => ({ x, y, confidence });
/** A square frame by default; the phone's portrait buffer is 480 × 640, an aspect ratio of 0.75. */
const frame = (joints: PoseFrame['joints'], aspectRatio = 1): PoseFrame => ({ timestamp: 0, aspectRatio, people: 1, joints });

const stick: Pose = {
  joints: { head: [0.5, 0.1], neck: [0.5, 0.2], shoulderL: [0.4, 0.22], shoulderR: [0.6, 0.22], hipL: [0.45, 0.5], hipR: [0.55, 0.5] },
};

describe('poseFromFrame', () => {
  it('mirrors x', () => {
    const pose = poseFromFrame(frame({ leftShoulder: pt(0.3, 0.3), rightShoulder: pt(0.7, 0.3) }), 'front');
    expect(pose.joints.shoulderL![0]).toBeCloseTo(0.7);
    expect(pose.joints.shoulderR![0]).toBeCloseTo(0.3);
  });

  it('maps the curl joints and puts the head above the shoulders', () => {
    const pose = poseFromFrame(
      frame({ leftShoulder: pt(0.4, 0.3), rightShoulder: pt(0.6, 0.3), leftElbow: pt(0.4, 0.45), leftWrist: pt(0.4, 0.6), leftHip: pt(0.42, 0.6, 0.2) }),
      'side',
    );
    expect(pose.joints.elbowL).toBeDefined();
    expect(pose.joints.wristL).toBeDefined();
    expect(pose.joints.hipL).toBeUndefined();
    expect(pose.joints.toeL).toBeUndefined();
    expect(pose.joints.neck![0]).toBeCloseTo(0.5);
    expect(pose.joints.neck![1]).toBeCloseTo(0.3);
    expect(pose.joints.head![1]).toBeCloseTo(0.3 - 0.6 * 0.2);
  });

  it('uses a fixed head offset with one shoulder', () => {
    const pose = poseFromFrame(frame({ leftShoulder: pt(0.4, 0.3) }), 'side');
    expect(pose.joints.head![1]).toBeCloseTo(0.3 - 0.08);
  });

  it('narrows x to the frame\'s aspect ratio, about the middle, so the outline keeps its shape', () => {
    const pose = poseFromFrame(frame({ leftShoulder: pt(0.3, 0.3), rightShoulder: pt(0.7, 0.3), leftWrist: pt(0.9, 0.6) }, 0.75), 'front');
    // Mirrored, then a quarter closer to the middle: 0.5 ± 0.2 × 0.75.
    expect(pose.joints.shoulderL![0]).toBeCloseTo(0.65);
    expect(pose.joints.shoulderR![0]).toBeCloseTo(0.35);
    expect(pose.joints.wristL![0]).toBeCloseTo(0.5 - 0.4 * 0.75);
    expect(pose.joints.wristL![1]).toBeCloseTo(0.6);
    // The head sits above the narrowed shoulders: 0.6 of their width.
    expect(pose.joints.neck![0]).toBeCloseTo(0.5);
    expect(pose.joints.head![1]).toBeCloseTo(0.3 - 0.6 * 0.3);
  });
});

describe('Figure', () => {
  it('draws one head and a line per bone it has joints for', async () => {
    const r = await render(<Figure pose={stick} size={100} color="#000" />);
    expect(circles(r)).toHaveLength(1);
    // neck-shoulder x2, neck-midHip
    expect(lines(r)).toHaveLength(3);
  });

  it('ghost and highlight render', async () => {
    const r = await render(
      <Figure pose={stick} size={100} color="#000" ghost highlight={{ joint: 'shoulderL', color: '#f90' }} />,
    );
    expect(circles(r)).toHaveLength(2);
    expect(circles(r)[1].props.r).toBeCloseTo(Math.max(2, 100 * 0.045) * 2.2);
    expect(lines(r)[0].props.strokeDasharray).toBeDefined();
    expect(lines(r)[0].props.opacity).toBe(0.6);
  });

  it('draws a dumbbell at each wrist', async () => {
    const pose: Pose = { joints: { wristL: [0.3, 0.5], wristR: [0.7, 0.5] }, load: 'dumbbell' };
    const r = await render(<Figure pose={pose} size={100} color="#000" />);
    expect(lines(r)).toHaveLength(6);
  });
});

describe('DemoFigure', () => {
  it('shows the first pose when reduced motion is on', async () => {
    const m = moveById('bicep-curl')!;
    const still = await render(<Figure pose={m.keyPoses[0]} size={120} color="#000" />);
    const demo = await render(
      <DemoFigure poses={[...m.keyPoses]} tempo={m.tempo} size={120} color="#000" playing accessibilityLabel="Demo" />,
    );
    const coords = (r: typeof still) => lines(r).map((l) => [l.props.x1, l.props.y1, l.props.x2, l.props.y2]);
    expect(coords(demo)).toEqual(coords(still));
  });
});

describe('animation geometry', () => {
  it('keeps a joint that is missing at one end of a segment', () => {
    const from = { neck: [0.5, 0.2] as [number, number] };
    const to = { neck: [0.5, 0.4] as [number, number], wristL: [0.2, 0.6] as [number, number] };
    const mid = lerpJoints(from, to, 0.5);
    expect(mid.wristL).toEqual([0.2, 0.6]);
    expect(mid.neck![1]).toBeCloseTo(0.3);
    expect(lerpJoints(to, from, 0.5).wristL).toEqual([0.2, 0.6]);
  });

  it('moves the cable prop with the interpolated wrist', () => {
    const poses: Pose[] = [
      { joints: { wristR: [0.4, 0.2] }, prop: 'cable' },
      { joints: { wristR: [0.6, 0.6] }, prop: 'cable' },
    ];
    const joints = jointsAt(poses, [0, 2, 4], 1);
    expect(propSegments('cable', joints, 100)).toEqual([[100, 0, 50, 40]]);
  });

  it('follows the hips for a bench and draws nothing without an anchor', () => {
    expect(propSegments('bench', { hipL: [0.4, 0.5], hipR: [0.6, 0.5] }, 100)[0][1]).toBeCloseTo(55);
    expect(propSegments('bench', { wristL: [0.4, 0.5] }, 100)).toEqual([]);
    expect(propSegments('cable', { hipL: [0.4, 0.5] }, 100)).toEqual([]);
    expect(propSegments('floor', {}, 100)).toEqual([]);
  });
});
