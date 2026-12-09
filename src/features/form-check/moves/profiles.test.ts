import { MOVES, moveById, todaysMoves } from './profiles';
import type { FigureJoint, Pose } from './types';

const JOINTS: FigureJoint[] = [
  'head', 'neck', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR',
];
const AREAS = ['Knees', 'Lower back', 'Shoulders', 'Wrists', 'Neck', 'Hips', 'Elbows', 'Ankles'];

const posesOf = (move: (typeof MOVES)[number]): Pose[] => [
  ...move.keyPoses,
  move.placement.dont.pose,
  move.placement.do.pose,
];

describe('move profiles', () => {
  it('every move has a unique id and resolves through moveById', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    expect(MOVES).toHaveLength(8);
    for (const move of MOVES) expect(moveById(move.id)).toBe(move);
    expect(moveById('nope')).toBeUndefined();
  });

  it('tracked moves have a tracker and no guide; guide moves have guide content and no tracker', () => {
    for (const move of MOVES) {
      if (move.support === 'guide') {
        expect(move.tracker).toBeUndefined();
        expect(move.guide?.why).toBeTruthy();
        expect(move.guide?.setUp.length).toBeGreaterThan(0);
        expect(move.guide?.feel).toBeTruthy();
        expect(move.guide?.check.length).toBeGreaterThan(0);
      } else {
        expect(move.tracker).toBeDefined();
        expect(move.guide).toBeUndefined();
      }
    }
  });

  it('every key pose and placement pose uses only known joints, all inside 0–1', () => {
    for (const move of MOVES) {
      for (const pose of posesOf(move)) {
        for (const [joint, [x, y]] of Object.entries(pose.joints)) {
          expect(JOINTS).toContain(joint);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(1);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("every move's area is one of the onboarding body areas", () => {
    for (const move of MOVES) if (move.area) expect(AREAS).toContain(move.area);
  });

  it('todaysMoves() returns the five Push Day A moves in plan order with their detail', () => {
    const today = todaysMoves();
    expect(today).toHaveLength(5);
    expect(today[0]).toEqual({ move: moveById('dumbbell-bench-press'), detail: '3 × 8 · 35 lb' });
    expect(today.map((t) => t.move.id)).toEqual([
      'dumbbell-bench-press',
      'seated-shoulder-press',
      'incline-push-up',
      'lateral-raise',
      'triceps-rope-pushdown',
    ]);
  });
});
